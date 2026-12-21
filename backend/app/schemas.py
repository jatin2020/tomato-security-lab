from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & User ---
class SignupRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=20)
    password: str = Field(min_length=6, max_length=128)
    default_address: str = Field(default="", max_length=500)
    city: str = Field(default="Bengaluru", max_length=80)
    preferred_cuisine: str = Field(default="Biryani", max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, min_length=8, max_length=20)
    default_address: str | None = Field(default=None, max_length=4000)
    city: str | None = Field(default=None, max_length=80)
    preferred_cuisine: str | None = Field(default=None, max_length=255)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    phone: str
    default_address: str
    city: str
    preferred_cuisine: str
    wallet_balance_inr: int
    created_at: datetime


class PreferenceBundleOut(BaseModel):
    bundle: str


class PreferenceBundleIn(BaseModel):
    bundle: str = Field(min_length=10, max_length=4096)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class LoginChallengeResponse(BaseModel):
    requires_otp: bool = True
    challenge_token: str
    email_masked: str
    expires_in_seconds: int
    resend_cooldown_seconds: int
    delivery_channel: str
    message: str


class VerifyOtpRequest(BaseModel):
    challenge_token: str = Field(min_length=16, max_length=128)
    otp: str = Field(pattern=r"^\d{6}$")
    email: EmailStr | None = None


class ResendOtpRequest(BaseModel):
    challenge_token: str = Field(min_length=16, max_length=128)


# --- Location ---
class LocationReverseOut(BaseModel):
    city: str
    locality: str | None = None
    state: str | None = None
    country: str | None = None
    display_name: str
    latitude: float
    longitude: float
    provider: str


# --- Restaurants & Menus ---
class MenuItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    title: str
    category: str
    description: str
    price_inr: int
    is_veg: bool
    is_bestseller: bool
    rating: float


class RestaurantSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    tagline: str
    cuisine_tags: list[str]
    logo_url: str
    accent_color: str
    rating: float
    review_count: int
    delivery_time_mins: int
    cost_for_two: int
    locality: str
    city: str
    offer_text: str | None
    is_pure_veg: bool
    is_featured: bool
    menu_source: str
    item_count: int = 0


class RestaurantDetailOut(RestaurantSummaryOut):
    categories: list[str]
    menu_items: list[MenuItemOut]


class SearchResultsOut(BaseModel):
    restaurants: list[RestaurantSummaryOut]
    dishes: list[dict]


class RecommendationItemOut(BaseModel):
    restaurant_id: int
    restaurant_name: str
    restaurant_slug: str
    dish_title: str
    category: str
    price_inr: int


class RecommendationsResponseOut(BaseModel):
    preference: str
    items: list[RecommendationItemOut]


# --- Orders & Payments ---
class CartItemIn(BaseModel):
    menu_item_id: int
    quantity: int = Field(ge=1, le=20)


class CheckoutRequest(BaseModel):
    restaurant_id: int
    items: list[CartItemIn] = Field(min_length=1)
    delivery_address: str = Field(min_length=5, max_length=500)
    delivery_instructions: str | None = Field(default=None, max_length=255)
    payment_method: Literal["RAZORPAY", "COD"] = "RAZORPAY"
    promo_code: str | None = Field(default=None, max_length=32)
    voucher_token: str | None = Field(default=None, max_length=2048)
    use_wallet: bool = False
    city: str | None = Field(default=None, max_length=80)
    locality: str | None = Field(default=None, max_length=120)


class LoyaltyVoucherOut(BaseModel):
    code: str
    title: str
    discount_inr: int
    min_order_inr: int
    token: str


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    menu_item_id: int | None
    title: str
    price_inr: int
    quantity: int
    is_veg: bool


class TrackingStageOut(BaseModel):
    key: str
    label: str
    description: str
    completed: bool
    active: bool


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    user_id: int
    restaurant_id: int
    restaurant_name: str
    restaurant_slug: str
    restaurant_logo_url: str
    restaurant_locality: str
    status: str
    payment_method: str
    payment_status: str
    razorpay_order_id: str | None
    razorpay_payment_id: str | None
    subtotal_inr: int
    delivery_fee_inr: int
    platform_fee_inr: int
    taxes_inr: int
    discount_inr: int
    wallet_used_inr: int = 0
    total_inr: int
    delivery_address: str
    delivery_instructions: str | None
    rider_name: str
    rider_phone: str
    rider_vehicle: str
    placed_at: datetime | None
    estimated_delivery_at: datetime | None
    delivered_at: datetime | None
    created_at: datetime
    invoice_ref: str = ""
    remaining_seconds: int
    progress_percent: int
    status_headline: str
    stages: list[TrackingStageOut]
    items: list[OrderItemOut]


class InvoiceOut(BaseModel):
    invoice_number: str
    order_number: str
    issued_at: datetime
    customer_name: str
    customer_email: str
    customer_phone: str
    delivery_address: str
    restaurant_name: str
    restaurant_locality: str
    payment_method: str
    payment_status: str
    payment_reference: str | None
    subtotal_inr: int
    delivery_fee_inr: int
    platform_fee_inr: int
    taxes_inr: int
    discount_inr: int
    wallet_used_inr: int = 0
    total_inr: int
    items: list[OrderItemOut]


class RazorpayOrderDetails(BaseModel):
    key_id: str
    razorpay_order_id: str
    amount_paise: int
    currency: str = "INR"


class CheckoutResponse(BaseModel):
    order: OrderOut
    razorpay: RazorpayOrderDetails | None = None


class RazorpayVerifyRequest(BaseModel):
    order_id: int
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


# --- Notifications ---
class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    order_id: int | None
    title: str
    message: str
    type: str
    is_read: bool
    created_at: datetime
