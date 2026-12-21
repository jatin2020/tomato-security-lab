import asyncio
import base64
import binascii
from datetime import datetime, timedelta, timezone
import json
import random
import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, status
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.location_utils import resolve_restaurant_location
from app.models import MenuItem, Order, OrderItem, Restaurant, User
from app.routers.promotions import verify_loyalty_voucher
from app.schemas import CheckoutRequest, CheckoutResponse, InvoiceOut, OrderItemOut, OrderOut, RazorpayOrderDetails
from app.tracker import create_order_notification, serialize_order, sync_order_status

router = APIRouter(prefix="/api/orders", tags=["orders"])

DELIVERY_PARTNERS = [
    ("Arjun Verma", "+91 98450 11223", "KA-05-HT-4821"),
    ("Vikram Singh", "+91 98801 77432", "KA-01-MJ-2910"),
    ("Suresh Nair", "+91 97412 55098", "KA-03-EL-7734"),
    ("Rohan Deshmukh", "+91 99160 88321", "KA-04-ND-6159"),
]


async def create_razorpay_order(amount_paise: int, receipt: str, order_id: int) -> str:
    payload = {
        "amount": amount_paise,
        "currency": "INR",
        "receipt": receipt,
        "notes": {"tomato_order_id": str(order_id)},
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.razorpay.com/v1/orders",
                auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
                json=payload,
            )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Unable to reach Razorpay payment gateway: {exc}",
        )

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Razorpay order creation failed: {resp.text}",
        )
    data = resp.json()
    return data["id"]


@router.post("/checkout", response_model=CheckoutResponse, status_code=status.HTTP_201_CREATED)
async def checkout_order(
    payload: CheckoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    restaurant = db.get(Restaurant, payload.restaurant_id)
    if not restaurant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restaurant not found")

    requested_ids = [item.menu_item_id for item in payload.items]
    menu_items = db.scalars(
        select(MenuItem).where(
            MenuItem.id.in_(requested_ids),
            MenuItem.restaurant_id == restaurant.id,
        )
    ).all()
    menu_map = {m.id: m for m in menu_items}

    if len(menu_map) != len(set(requested_ids)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more menu items do not belong to the selected restaurant",
        )

    merged_qty: dict[int, int] = {}
    for cart_item in payload.items:
        merged_qty[cart_item.menu_item_id] = merged_qty.get(cart_item.menu_item_id, 0) + cart_item.quantity

    subtotal_inr = sum(menu_map[mid].price_inr * qty for mid, qty in merged_qty.items())
    delivery_fee_inr = 0 if subtotal_inr >= 299 else 29
    platform_fee_inr = 6
    taxes_inr = round(subtotal_inr * 0.05)

    discount_inr = 0
    if payload.voucher_token:
        _, discount_inr = verify_loyalty_voucher(
            payload.voucher_token,
            current_user.id,
            subtotal_inr,
        )
    elif payload.promo_code and payload.promo_code.strip().upper() == "TOMATO50" and subtotal_inr >= 249:
        discount_inr = 50

    payable_before_wallet = max(
        1, subtotal_inr + delivery_fee_inr + platform_fee_inr + taxes_inr - discount_inr
    )
    snapshot_wallet = current_user.wallet_balance_inr
    wallet_used_inr = (
        min(snapshot_wallet, payable_before_wallet)
        if payload.use_wallet and snapshot_wallet > 0
        else 0
    )
    total_inr = max(0, payable_before_wallet - wallet_used_inr)

    now = datetime.now(timezone.utc)
    order_number = f"TOM-{secrets.randbelow(900000) + 100000}"
    rider_name, rider_phone, rider_vehicle = random.choice(DELIVERY_PARTNERS)

    is_cod = payload.payment_method == "COD"
    instant_confirm = is_cod or total_inr == 0
    placed_at = now if instant_confirm else None
    estimated_delivery_at = (
        now + timedelta(seconds=settings.delivery_duration_seconds) if instant_confirm else None
    )

    order = Order(
        order_number=order_number,
        user_id=current_user.id,
        restaurant_id=restaurant.id,
        status="CONFIRMED" if instant_confirm else "PENDING_PAYMENT",
        payment_method=payload.payment_method,
        payment_status=(
            "WALLET_PAID"
            if total_inr == 0
            else ("COD_DUE" if is_cod else "PENDING")
        ),
        subtotal_inr=subtotal_inr,
        delivery_fee_inr=delivery_fee_inr,
        platform_fee_inr=platform_fee_inr,
        taxes_inr=taxes_inr,
        discount_inr=discount_inr,
        wallet_used_inr=wallet_used_inr,
        total_inr=total_inr,
        delivery_address=payload.delivery_address.strip(),
        delivery_instructions=(payload.delivery_instructions or "").strip() or None,
        rider_name=rider_name,
        rider_phone=rider_phone,
        rider_vehicle=rider_vehicle,
        placed_at=placed_at,
        estimated_delivery_at=estimated_delivery_at,
    )
    db.add(order)
    db.flush()

    for mid, qty in merged_qty.items():
        m = menu_map[mid]
        db.add(
            OrderItem(
                order_id=order.id,
                menu_item_id=m.id,
                title=m.title,
                price_inr=m.price_inr,
                quantity=qty,
                is_veg=m.is_veg,
            )
        )

    razorpay_details: RazorpayOrderDetails | None = None
    if not instant_confirm:
        amount_paise = total_inr * 100
        try:
            rzp_order_id = await create_razorpay_order(amount_paise, order.order_number, order.id)
        except HTTPException:
            db.rollback()
            raise
        order.razorpay_order_id = rzp_order_id
        razorpay_details = RazorpayOrderDetails(
            key_id=settings.razorpay_key_id,
            razorpay_order_id=rzp_order_id,
            amount_paise=amount_paise,
            currency="INR",
        )
    else:
        create_order_notification(
            db,
            order,
            "ORDER_CONFIRMED",
            "Order Placed!",
            f"Your order {order.order_number} from {restaurant.name} is confirmed and will arrive shortly.",
        )

    if wallet_used_inr > 0:
        await asyncio.sleep(0.05)
        current_user.wallet_balance_inr = max(0, snapshot_wallet - wallet_used_inr)

    db.commit()
    hydrated = db.scalar(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items))
        .where(Order.id == order.id)
    )
    return CheckoutResponse(
        order=serialize_order(
            hydrated,
            target_city=payload.city or current_user.city,
            target_locality=payload.locality,
        ),
        razorpay=razorpay_details,
    )


@router.get("", response_model=list[OrderOut])
def list_my_orders(
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orders = db.scalars(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items))
        .where(Order.user_id == current_user.id)
        .order_by(Order.created_at.desc())
    ).unique().all()

    now = datetime.now(timezone.utc)
    dirty = False
    for order in orders:
        if sync_order_status(db, order, now=now):
            dirty = True
    if dirty:
        db.commit()

    effective_city = (city or "").strip() or current_user.city
    return [
        serialize_order(o, now=now, target_city=effective_city, target_locality=locality)
        for o in orders
    ]


def _decode_invoice_ref(ref: str) -> dict:
    raw = ref.strip()
    if raw.startswith("inv_"):
        raw = raw[4:]
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid invoice reference")

    padding = "=" * (-len(raw) % 4)
    try:
        decoded = base64.urlsafe_b64decode(raw + padding).decode("utf-8")
        data = json.loads(decoded)
    except (binascii.Error, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed invoice reference",
        ) from exc

    if (
        not isinstance(data, dict)
        or not isinstance(data.get("order_id"), int)
        or isinstance(data.get("order_id"), bool)
    ):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid invoice payload")
    return data


@router.get("/invoice", response_model=InvoiceOut)
def get_order_invoice(
    ref: str = Query(min_length=4, max_length=512),
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    token_data = _decode_invoice_ref(ref)
    token_uid = token_data.get("uid")
    if token_uid is not None:
        try:
            if int(token_uid) != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not authorized to access this invoice",
                )
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid invoice account claim",
            ) from exc

    order = db.scalar(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items), joinedload(Order.user))
        .where(Order.id == token_data["order_id"])
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    effective_city = (city or "").strip() or current_user.city
    resolved_locality, _ = resolve_restaurant_location(
        order.restaurant,
        target_city=effective_city,
        target_locality=locality,
    )

    return InvoiceOut(
        invoice_number=f"INV-{order.order_number}",
        order_number=order.order_number,
        issued_at=order.created_at,
        customer_name=order.user.full_name if order.user else current_user.full_name,
        customer_email=order.user.email if order.user else current_user.email,
        customer_phone=order.user.phone if order.user else current_user.phone,
        delivery_address=order.delivery_address,
        restaurant_name=order.restaurant.name if order.restaurant else "Restaurant",
        restaurant_locality=resolved_locality,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        payment_reference=order.razorpay_payment_id,
        subtotal_inr=order.subtotal_inr,
        delivery_fee_inr=order.delivery_fee_inr,
        platform_fee_inr=order.platform_fee_inr,
        taxes_inr=order.taxes_inr,
        discount_inr=order.discount_inr,
        total_inr=order.total_inr,
        items=[OrderItemOut.model_validate(it) for it in order.items],
    )


@router.get("/{order_id}", response_model=OrderOut)
def get_order_detail(
    order_id: int,
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items))
        .where(Order.id == order_id, Order.user_id == current_user.id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    now = datetime.now(timezone.utc)
    if sync_order_status(db, order, now=now):
        db.commit()
        db.refresh(order)

    effective_city = (city or "").strip() or current_user.city
    return serialize_order(order, now=now, target_city=effective_city, target_locality=locality)


@router.post("/{order_id}/cancel", response_model=OrderOut)
def cancel_order(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items))
        .where(Order.id == order_id, Order.user_id == current_user.id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    now = datetime.now(timezone.utc)
    sync_order_status(db, order, now=now)

    if order.status not in ("PENDING_PAYMENT", "CONFIRMED", "PREPARING"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Order cannot be cancelled in status {order.status}",
        )

    order.status = "CANCELLED"
    if order.wallet_used_inr > 0:
        current_user.wallet_balance_inr += order.wallet_used_inr
        if order.payment_status in ("PAID", "WALLET_PAID"):
            order.payment_status = "REFUNDED"
    elif order.payment_status == "PAID":
        order.payment_status = "REFUNDED"

    db.commit()
    db.refresh(order)
    return serialize_order(order, now=now, target_city=current_user.city)
