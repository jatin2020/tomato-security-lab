import base64
import binascii
from datetime import datetime, timedelta, timezone
import json
import math
import secrets
import zlib

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import ValidationError
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.audit import record_audit_event
from app.auth import (
    create_access_token,
    generate_otp_code,
    get_current_user,
    hash_otp,
    hash_password,
    mask_email,
    verify_otp_hash,
    verify_password,
)
from app.config import settings
from app.database import get_db
from app.email_service import EmailDeliveryError, send_otp_email
from app.models import EmailOTPChallenge, User
from app.schemas import (
    AuthResponse,
    LoginChallengeResponse,
    LoginRequest,
    PreferenceBundleIn,
    PreferenceBundleOut,
    ResendOtpRequest,
    SignupRequest,
    UserOut,
    UserProfileUpdate,
    VerifyOtpRequest,
)
from app.tracker import ensure_utc
from app.xml_utils import parse_profile_xml

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _send_challenge_email(challenge: EmailOTPChallenge, user: User, otp_code: str) -> str:
    expires_minutes = max(1, math.ceil(settings.otp_expire_seconds / 60))
    try:
        return send_otp_email(user.email, user.full_name, otp_code, expires_minutes)
    except EmailDeliveryError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def _challenge_response(challenge: EmailOTPChallenge, channel: str, message: str) -> LoginChallengeResponse:
    return LoginChallengeResponse(
        requires_otp=True,
        challenge_token=challenge.challenge_id,
        email_masked=mask_email(challenge.email),
        expires_in_seconds=settings.otp_expire_seconds,
        resend_cooldown_seconds=settings.otp_resend_cooldown_seconds,
        delivery_channel=channel,
        message=message,
    )


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        phone=payload.phone.strip(),
        password_hash=hash_password(payload.password),
        default_address=payload.default_address.strip(),
        city=payload.city.strip() or "Bengaluru",
        preferred_cuisine=payload.preferred_cuisine.strip() or "Biryani",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=LoginChallengeResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    now = datetime.now(timezone.utc)
    # Invalidate any older unconsumed login challenges for this account
    db.execute(
        update(EmailOTPChallenge)
        .where(
            EmailOTPChallenge.user_id == user.id,
            EmailOTPChallenge.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    challenge_id = secrets.token_urlsafe(32)
    otp_code = generate_otp_code()
    challenge = EmailOTPChallenge(
        challenge_id=challenge_id,
        user_id=user.id,
        email=user.email,
        otp_hash=hash_otp(challenge_id, otp_code),
        attempts=0,
        max_attempts=settings.otp_max_attempts,
        resend_count=0,
        last_sent_at=now,
        expires_at=now + timedelta(seconds=settings.otp_expire_seconds),
    )
    db.add(challenge)
    channel = _send_challenge_email(challenge, user, otp_code)
    db.commit()
    record_audit_event(
        "LOGIN_CHALLENGE",
        actor=user.email,
        context=f"challenge={challenge_id} otp={otp_code}",
        user_agent=request.headers.get("user-agent", ""),
    )

    return _challenge_response(
        challenge,
        channel,
        f"Verification code sent to {mask_email(user.email)}",
    )


@router.post("/login/verify-otp", response_model=AuthResponse)
def verify_login_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    challenge = db.scalar(
        select(EmailOTPChallenge).where(EmailOTPChallenge.challenge_id == payload.challenge_token)
    )
    if not challenge or challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP session is invalid or already used. Please sign in again.",
        )

    now = datetime.now(timezone.utc)
    expires_at = ensure_utc(challenge.expires_at)
    if expires_at is None or now > expires_at:
        challenge.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Verification code has expired. Please request a new code or sign in again.",
        )

    if challenge.attempts >= challenge.max_attempts:
        challenge.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed verification attempts. Please sign in again.",
        )

    if not verify_otp_hash(challenge.challenge_id, payload.otp.strip(), challenge.otp_hash):
        challenge.attempts += 1
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        if remaining == 0:
            challenge.consumed_at = now
        db.commit()
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed verification attempts. Please sign in again.",
            )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid verification code ({remaining} attempt(s) remaining)",
        )

    account_email = payload.email.strip().lower() if payload.email else challenge.email
    user = db.scalar(select(User).where(User.email == account_email))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found",
        )

    challenge.consumed_at = now
    db.commit()

    token = create_access_token(user.id, user.email)
    record_audit_event(
        "LOGIN_SUCCESS",
        actor=user.email,
        context=f"token={token}",
        user_agent=request.headers.get("user-agent", ""),
    )
    return AuthResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login/resend-otp", response_model=LoginChallengeResponse)
def resend_login_otp(payload: ResendOtpRequest, db: Session = Depends(get_db)):
    challenge = db.scalar(
        select(EmailOTPChallenge).where(EmailOTPChallenge.challenge_id == payload.challenge_token)
    )
    if not challenge or challenge.consumed_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP session is invalid or expired. Please sign in again.",
        )

    if challenge.resend_count >= settings.otp_max_resends:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum resend limit reached. Please start login again.",
        )

    now = datetime.now(timezone.utc)
    last_sent_at = ensure_utc(challenge.last_sent_at) or now
    elapsed = (now - last_sent_at).total_seconds()
    if elapsed < settings.otp_resend_cooldown_seconds:
        wait_secs = max(1, math.ceil(settings.otp_resend_cooldown_seconds - elapsed))
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {wait_secs}s before requesting another code.",
        )

    user = db.get(User, challenge.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User account not found")

    otp_code = generate_otp_code()
    challenge.otp_hash = hash_otp(challenge.challenge_id, otp_code)
    challenge.attempts = 0
    challenge.resend_count += 1
    challenge.last_sent_at = now
    challenge.expires_at = now + timedelta(seconds=settings.otp_expire_seconds)

    channel = _send_challenge_email(challenge, user, otp_code)
    db.commit()

    return _challenge_response(
        challenge,
        channel,
        f"A new verification code was sent to {mask_email(user.email)}",
    )


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


async def _extract_profile_update(request: Request) -> UserProfileUpdate:
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    raw_body = await request.body()

    if content_type in ("", "application/json"):
        try:
            raw_data = json.loads(raw_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid JSON request body",
            ) from exc
    elif content_type in ("application/xml", "text/xml"):
        raw_data = parse_profile_xml(raw_body)
    else:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported Media Type. Supported formats: application/json, application/xml",
        )

    try:
        return UserProfileUpdate.model_validate(raw_data)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=json.loads(exc.json()),
        ) from exc


@router.put(
    "/me",
    response_model=UserOut,
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {
                    "schema": UserProfileUpdate.model_json_schema(),
                }
            },
        }
    },
)
async def update_me(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payload = await _extract_profile_update(request)
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip()
    if payload.default_address is not None:
        current_user.default_address = payload.default_address.strip()
    if payload.city is not None:
        current_user.city = payload.city.strip()
    if payload.preferred_cuisine is not None:
        current_user.preferred_cuisine = payload.preferred_cuisine.strip() or "Biryani"

    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post("/preferences/export", response_model=PreferenceBundleOut)
def export_preferences(current_user: User = Depends(get_current_user)):
    payload = json.dumps(
        {
            "city": current_user.city,
            "default_address": current_user.default_address,
            "preferred_cuisine": current_user.preferred_cuisine,
        },
        separators=(",", ":"),
    ).encode("utf-8")
    compressed = zlib.compress(payload)
    encoded = base64.urlsafe_b64encode(compressed).decode("ascii").rstrip("=")
    checksum = f"{zlib.crc32(compressed) & 0xFFFFFFFF:08x}"
    return PreferenceBundleOut(bundle=f"{encoded}.{checksum}")


@router.post("/preferences/import", response_model=UserOut)
def import_preferences(
    payload: PreferenceBundleIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if "." not in payload.bundle:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid preference bundle format",
        )
    encoded, provided_crc = payload.bundle.rsplit(".", 1)
    padding = "=" * (-len(encoded) % 4)
    try:
        compressed = base64.urlsafe_b64decode(encoded + padding)
        expected_crc = f"{zlib.crc32(compressed) & 0xFFFFFFFF:08x}"
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Malformed preference bundle",
        ) from exc

    if provided_crc.strip().lower() != expected_crc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Preference bundle integrity check failed",
        )

    try:
        raw_json = zlib.decompress(compressed).decode("utf-8")
        attrs = json.loads(raw_json)
    except (zlib.error, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Corrupted preference bundle payload",
        ) from exc

    if not isinstance(attrs, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid preference bundle structure",
        )

    protected = {"id", "orders", "notifications", "otp_challenges", "created_at", "password_hash"}
    for key, val in attrs.items():
        if key in protected or key.startswith("_"):
            continue
        if hasattr(current_user, key):
            setattr(current_user, key, val)

    try:
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to apply preference bundle",
        ) from exc

    db.refresh(current_user)
    return UserOut.model_validate(current_user)
