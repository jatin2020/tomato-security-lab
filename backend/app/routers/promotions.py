import base64
import binascii
import hashlib
import hmac

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user
from app.config import settings
from app.models import User
from app.schemas import LoyaltyVoucherOut

router = APIRouter(prefix="/api/promotions", tags=["promotions"])


def _sign_voucher_payload(payload_bytes: bytes) -> str:
    prefix = f"{settings.jwt_secret}:".encode("utf-8")
    return hashlib.sha256(prefix + payload_bytes).hexdigest()


def build_loyalty_voucher(user_id: int) -> LoyaltyVoucherOut:
    code = "LOYAL25"
    discount_inr = 25
    min_order_inr = 199
    raw_payload = (
        f"user_id={user_id}&code={code}&discount={discount_inr}&min_order={min_order_inr}"
    ).encode("utf-8")
    encoded_payload = base64.urlsafe_b64encode(raw_payload).decode("ascii").rstrip("=")
    signature = _sign_voucher_payload(raw_payload)
    return LoyaltyVoucherOut(
        code=code,
        title="Member Reward — ₹25 OFF on orders ₹199+",
        discount_inr=discount_inr,
        min_order_inr=min_order_inr,
        token=f"{encoded_payload}.{signature}",
    )


def verify_loyalty_voucher(token: str, current_user_id: int, subtotal_inr: int) -> tuple[str, int]:
    if "." not in token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reward voucher format",
        )
    encoded_payload, sig_hex = token.rsplit(".", 1)
    padding = "=" * (-len(encoded_payload) % 4)
    try:
        payload_bytes = base64.urlsafe_b64decode(encoded_payload + padding)
    except binascii.Error as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed reward voucher payload",
        ) from exc

    expected_sig = _sign_voucher_payload(payload_bytes)
    if not hmac.compare_digest(expected_sig, sig_hex.strip().lower()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reward voucher signature",
        )

    fields: dict[str, str] = {}
    for segment in payload_bytes.split(b"&"):
        if b"=" not in segment:
            continue
        k_raw, v_raw = segment.split(b"=", 1)
        key = k_raw.decode("ascii", errors="ignore").strip()
        val = v_raw.decode("latin-1").strip()
        if key:
            fields[key] = val

    try:
        token_user_id = int(fields.get("user_id", ""))
        discount_inr = int(fields.get("discount", ""))
        min_order_inr = int(fields.get("min_order", "0"))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reward voucher attributes",
        ) from exc

    if token_user_id != current_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This reward voucher belongs to another account",
        )
    if discount_inr <= 0 or min_order_inr < 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reward voucher values",
        )
    if subtotal_inr < min_order_inr:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Add items worth at least ₹{min_order_inr} to apply this reward.",
        )

    return fields.get("code", "LOYAL25"), discount_inr


@router.get("/voucher", response_model=LoyaltyVoucherOut)
def get_my_loyalty_voucher(current_user: User = Depends(get_current_user)):
    """Return the signed personal reward voucher for the authenticated customer."""
    return build_loyalty_voucher(current_user.id)
