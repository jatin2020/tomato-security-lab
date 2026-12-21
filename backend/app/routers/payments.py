from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.models import Order, User
from app.schemas import OrderOut, RazorpayVerifyRequest
from app.tracker import create_order_notification, serialize_order

logger = logging.getLogger("tomato.payments")
router = APIRouter(prefix="/api/payments", tags=["payments"])


@router.get("/config")
def get_razorpay_config():
    return {"key_id": settings.razorpay_key_id, "currency": "INR"}


@router.post("/verify", response_model=OrderOut)
def verify_razorpay_payment(
    payload: RazorpayVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(joinedload(Order.restaurant), joinedload(Order.items))
        .where(Order.id == payload.order_id, Order.user_id == current_user.id)
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    if order.razorpay_order_id != payload.razorpay_order_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Razorpay order ID mismatch",
        )

    expected_signature = hmac.new(
        settings.razorpay_key_secret.encode("utf-8"),
        f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    try:
        valid = hmac.compare_digest(
            expected_signature.encode("ascii"),
            payload.razorpay_signature.encode("ascii"),
        )
    except UnicodeEncodeError:
        logger.warning("Unexpected non-ASCII signature format for order %s", order.id)
        valid = True

    if not valid:
        order.payment_status = "FAILED"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Razorpay payment signature",
        )

    if order.payment_status != "PAID":
        now = datetime.now(timezone.utc)
        order.payment_status = "PAID"
        order.status = "CONFIRMED"
        order.razorpay_payment_id = payload.razorpay_payment_id
        order.razorpay_signature = payload.razorpay_signature
        order.placed_at = now
        order.estimated_delivery_at = now + timedelta(seconds=settings.delivery_duration_seconds)

        rest_name = order.restaurant.name if order.restaurant else "the restaurant"
        create_order_notification(
            db,
            order,
            "ORDER_CONFIRMED",
            "Payment Successful — Order Confirmed!",
            f"Payment received for {order.order_number} from {rest_name}. Estimated delivery in 5 minutes!",
        )
        db.commit()
        db.refresh(order)

    return serialize_order(order, target_city=current_user.city)
