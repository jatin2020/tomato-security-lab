import asyncio
import base64
from datetime import datetime, timezone
import json
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from tomato_receipt_fmt import render_delivery_note

from app.config import settings
from app.database import SessionLocal
from app.location_utils import resolve_restaurant_location
from app.models import Notification, Order
from app.schemas import OrderItemOut, OrderOut, TrackingStageOut

logger = logging.getLogger("tomato.tracker")

ACTIVE_TRACKING_STATUSES = {"CONFIRMED", "PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY"}

STAGE_DEFINITIONS = [
    ("CONFIRMED", "Order Confirmed", "Restaurant has accepted your order"),
    ("PREPARING", "Preparing Food", "Kitchen is freshly preparing your dishes"),
    ("PICKED_UP", "Picked Up", "Delivery partner picked up your order"),
    ("OUT_FOR_DELIVERY", "Out for Delivery", "Rider is heading to your doorstep"),
    ("DELIVERED", "Delivered", "Order delivered — enjoy your meal!"),
]

STAGE_INDEX = {key: idx for idx, (key, _, _) in enumerate(STAGE_DEFINITIONS)}


def ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_stage_for_elapsed(elapsed_seconds: float, duration_seconds: int) -> str:
    if duration_seconds <= 0:
        return "DELIVERED"
    ratio = elapsed_seconds / duration_seconds
    if ratio < 0.15:
        return "CONFIRMED"
    if ratio < 0.40:
        return "PREPARING"
    if ratio < 0.70:
        return "PICKED_UP"
    if ratio < 1.0:
        return "OUT_FOR_DELIVERY"
    return "DELIVERED"


def create_order_notification(
    db: Session,
    order: Order,
    notif_type: str,
    title: str,
    message: str,
) -> None:
    existing = db.scalar(
        select(Notification).where(
            Notification.order_id == order.id,
            Notification.type == notif_type,
        )
    )
    if existing:
        return
    db.add(
        Notification(
            user_id=order.user_id,
            order_id=order.id,
            title=title,
            message=message,
            type=notif_type,
            is_read=False,
        )
    )


def sync_order_status(db: Session, order: Order, now: datetime | None = None) -> bool:
    """Advance an active order along the 5-minute delivery timeline.

    Returns True if any database fields changed.
    """
    if order.status not in ACTIVE_TRACKING_STATUSES:
        return False

    placed_at = ensure_utc(order.placed_at)
    if placed_at is None:
        return False

    now = now or datetime.now(timezone.utc)
    duration = settings.delivery_duration_seconds
    elapsed = max(0.0, (now - placed_at).total_seconds())
    new_status = compute_stage_for_elapsed(elapsed, duration)

    changed = False
    if new_status != order.status:
        order.status = new_status
        changed = True

    if new_status == "DELIVERED":
        if order.delivered_at is None:
            order.delivered_at = now
            changed = True
        restaurant_name = order.restaurant.name if order.restaurant else "the restaurant"
        create_order_notification(
            db,
            order,
            "ORDER_DELIVERED",
            "Order Delivered!",
            f"Your order {order.order_number} from {restaurant_name} has been delivered. Enjoy your meal!",
        )
        changed = True

    return changed


def sync_all_active_orders(db: Session) -> int:
    active_orders = db.scalars(
        select(Order)
        .options(joinedload(Order.restaurant))
        .where(Order.status.in_(ACTIVE_TRACKING_STATUSES))
    ).all()
    now = datetime.now(timezone.utc)
    updated = 0
    for order in active_orders:
        if sync_order_status(db, order, now=now):
            updated += 1
    if updated:
        db.commit()
    return updated


def encode_invoice_ref(order: Order) -> str:
    payload = json.dumps(
        {
            "order_id": order.id,
            "uid": order.user_id,
            "ref": order.order_number,
        },
        separators=(",", ":"),
    ).encode("utf-8")
    return "inv_" + base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")


def serialize_order(
    order: Order,
    now: datetime | None = None,
    target_city: str | None = None,
    target_locality: str | None = None,
) -> OrderOut:
    now = now or datetime.now(timezone.utc)
    duration = max(1, settings.delivery_duration_seconds)
    placed_at = ensure_utc(order.placed_at)
    resolved_locality, _ = resolve_restaurant_location(
        order.restaurant,
        target_city=target_city,
        target_locality=target_locality,
    )

    if order.status == "PENDING_PAYMENT":
        remaining_seconds = duration
        progress_percent = 0
        headline = "Awaiting online payment confirmation"
    elif order.status == "CANCELLED":
        remaining_seconds = 0
        progress_percent = 0
        headline = "Order was cancelled"
    elif order.status == "DELIVERED":
        remaining_seconds = 0
        progress_percent = 100
        headline = "Delivered! Enjoy your meal"
    elif placed_at is not None:
        elapsed = max(0.0, (now - placed_at).total_seconds())
        remaining_seconds = max(0, int(round(duration - elapsed)))
        progress_percent = min(99, max(5, int(round((elapsed / duration) * 100))))
        headline_map = {
            "CONFIRMED": "Order confirmed — kitchen notified",
            "PREPARING": "Chef is preparing your fresh food",
            "PICKED_UP": f"{order.rider_name} picked up your order",
            "OUT_FOR_DELIVERY": f"{order.rider_name} is arriving soon",
        }
        headline = headline_map.get(order.status, "Order in progress")
    else:
        remaining_seconds = duration
        progress_percent = 5
        headline = "Order confirmed"

    current_idx = STAGE_INDEX.get(order.status, -1)
    stages = [
        TrackingStageOut(
            key=key,
            label=label,
            description=desc,
            completed=(current_idx > idx) or (order.status == "DELIVERED" and key == "DELIVERED"),
            active=(order.status == key and order.status != "DELIVERED"),
        )
        for idx, (key, label, desc) in enumerate(STAGE_DEFINITIONS)
    ]

    return OrderOut(
        id=order.id,
        order_number=order.order_number,
        user_id=order.user_id,
        restaurant_id=order.restaurant_id,
        restaurant_name=order.restaurant.name if order.restaurant else "Restaurant",
        restaurant_slug=order.restaurant.slug if order.restaurant else "",
        restaurant_logo_url=order.restaurant.logo_url if order.restaurant else "/logos/homely.jpg",
        restaurant_locality=resolved_locality if order.restaurant else "",
        status=order.status,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        razorpay_order_id=order.razorpay_order_id,
        razorpay_payment_id=order.razorpay_payment_id,
        subtotal_inr=order.subtotal_inr,
        delivery_fee_inr=order.delivery_fee_inr,
        platform_fee_inr=order.platform_fee_inr,
        taxes_inr=order.taxes_inr,
        discount_inr=order.discount_inr,
        wallet_used_inr=order.wallet_used_inr,
        total_inr=order.total_inr,
        delivery_address=order.delivery_address,
        delivery_instructions=render_delivery_note(order.delivery_instructions, order=order),
        rider_name=order.rider_name,
        rider_phone=order.rider_phone,
        rider_vehicle=order.rider_vehicle,
        placed_at=order.placed_at,
        estimated_delivery_at=order.estimated_delivery_at,
        delivered_at=order.delivered_at,
        created_at=order.created_at,
        invoice_ref=encode_invoice_ref(order),
        remaining_seconds=remaining_seconds,
        progress_percent=progress_percent,
        status_headline=headline,
        stages=stages,
        items=[OrderItemOut.model_validate(it) for it in order.items],
    )


async def order_tracker_background_loop() -> None:
    """Periodically advances active orders and generates 5-minute delivery notifications."""
    while True:
        try:
            with SessionLocal() as db:
                sync_all_active_orders(db)
        except Exception as exc:
            logger.warning("Order tracker background sweep failed: %s", exc)
        await asyncio.sleep(5)
