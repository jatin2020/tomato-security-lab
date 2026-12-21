from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import os
from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

# Configure an isolated temporary SQLite database before importing app modules
_tmp_db = Path(tempfile.gettempdir()) / "tomato_test.db"
if _tmp_db.exists():
    _tmp_db.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"
os.environ["DELIVERY_DURATION_SECONDS"] = "300"
os.environ["SMTP_HOST"] = ""

from app.config import settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import EmailOTPChallenge, MenuItem, Order, Restaurant  # noqa: E402
from app.routers import auth as auth_router  # noqa: E402
from app.seed import seed_database  # noqa: E402
from app.tracker import sync_order_status  # noqa: E402

engine = create_engine(
    f"sqlite:///{_tmp_db}",
    connect_args={"check_same_thread": False},
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="module")
def client():
    Base.metadata.create_all(bind=engine)
    with TestingSessionLocal() as db:
        seed_database(db)
    with TestClient(app) as c:
        yield c
    if _tmp_db.exists():
        _tmp_db.unlink()


@pytest.fixture
def captured_otps(monkeypatch):
    sent: list[dict[str, str]] = []

    def fake_send_otp_email(to_email: str, full_name: str, otp_code: str, expires_minutes: int) -> str:
        sent.append({"email": to_email, "otp": otp_code, "full_name": full_name})
        return "smtp"

    monkeypatch.setattr(auth_router, "send_otp_email", fake_send_otp_email)
    return sent


def _complete_otp_login(client: TestClient, captured_otps: list[dict[str, str]], email: str, password: str) -> str:
    step1 = client.post("/api/auth/login", json={"email": email, "password": password})
    assert step1.status_code == 200
    challenge_data = step1.json()
    assert challenge_data["requires_otp"] is True
    assert "access_token" not in challenge_data

    otp = captured_otps[-1]["otp"]
    step2 = client.post(
        "/api/auth/login/verify-otp",
        json={"challenge_token": challenge_data["challenge_token"], "otp": otp},
    )
    assert step2.status_code == 200
    return step2.json()["access_token"]


def test_seeded_restaurants_and_price_bounds(client: TestClient):
    resp = client.get("/api/restaurants")
    assert resp.status_code == 200
    restaurants = resp.json()
    assert len(restaurants) == 20
    slugs = {r["slug"] for r in restaurants}
    for expected in (
        "homely",
        "istah",
        "khichdi-in-a-bowl",
        "mealy",
        "sassy-indian",
        "the-bowl-company",
        "yum-biryani-bowls",
        "mopp-parathas-pakodas",
        "navaras-foods",
        "dominos-pizza",
        "kfc",
        "burger-king",
        "taco-bell",
        "dunkin-donuts",
        "popeyes",
        "haldirams",
    ):
        assert expected in slugs

    with TestingSessionLocal() as db:
        prices = db.scalars(select(MenuItem.price_inr)).all()
        assert len(prices) > 500
        assert all(99 <= p <= 699 for p in prices)


def test_signup_login_and_demo_past_orders(client: TestClient, captured_otps):
    # Demo user has pre-seeded past orders (requires 2FA Email OTP)
    demo_token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")

    past_orders = client.get(
        "/api/orders",
        headers={"Authorization": f"Bearer {demo_token}"},
    )
    assert past_orders.status_code == 200
    assert len(past_orders.json()) >= 3
    assert all(o["status"] == "DELIVERED" for o in past_orders.json())

    # Fresh user signup
    signup = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Priya Sharma",
            "email": "priya@example.com",
            "phone": "+91 9876500001",
            "password": "Password123!",
            "default_address": "12 MG Road, Bengaluru",
            "city": "Bengaluru",
        },
    )
    assert signup.status_code == 201
    token = signup.json()["access_token"]

    # Place COD order and verify 5-min tracking + delivery notification
    menu_resp = client.get("/api/restaurants/homely")
    assert menu_resp.status_code == 200
    rest_data = menu_resp.json()
    first_item = rest_data["menu_items"][0]

    checkout = client.post(
        "/api/orders/checkout",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "restaurant_id": rest_data["id"],
            "items": [{"menu_item_id": first_item["id"], "quantity": 2}],
            "delivery_address": "12 MG Road, Bengaluru",
            "payment_method": "COD",
        },
    )
    assert checkout.status_code == 201
    order_data = checkout.json()["order"]
    assert order_data["status"] == "CONFIRMED"
    assert 290 <= order_data["remaining_seconds"] <= 300

    invoice_resp = client.get(
        f"/api/orders/invoice?ref={order_data['invoice_ref']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert invoice_resp.status_code == 200
    assert invoice_resp.json()["order_number"] == order_data["order_number"]

    # Simulate 5 minutes elapsed -> order becomes DELIVERED and creates notification
    with TestingSessionLocal() as db:
        db_order = db.get(Order, order_data["id"])
        assert db_order is not None
        db_order.placed_at = datetime.now(timezone.utc) - timedelta(minutes=5, seconds=5)
        db.commit()

    tracked = client.get(
        f"/api/orders/{order_data['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert tracked.status_code == 200
    assert tracked.json()["status"] == "DELIVERED"
    assert tracked.json()["remaining_seconds"] == 0

    notifs = client.get(
        "/api/notifications",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert notifs.status_code == 200
    types = [n["type"] for n in notifs.json()]
    assert "ORDER_DELIVERED" in types


def test_razorpay_checkout_and_hmac_verification(client: TestClient, captured_otps, monkeypatch):
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")

    async def fake_create_rzp(amount_paise: int, receipt: str, order_id: int) -> str:
        return "order_TestMock123456"

    from app.routers import orders as orders_router
    monkeypatch.setattr(orders_router, "create_razorpay_order", fake_create_rzp)

    rest_data = client.get("/api/restaurants/dominos-pizza").json()
    item = rest_data["menu_items"][0]

    checkout = client.post(
        "/api/orders/checkout",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "restaurant_id": rest_data["id"],
            "items": [{"menu_item_id": item["id"], "quantity": 1}],
            "delivery_address": "Indiranagar, Bengaluru",
            "payment_method": "RAZORPAY",
        },
    )
    assert checkout.status_code == 201
    body = checkout.json()
    assert body["razorpay"]["razorpay_order_id"] == "order_TestMock123456"
    order_id = body["order"]["id"]

    # Invalid signature must be rejected
    bad_verify = client.post(
        "/api/payments/verify",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "order_id": order_id,
            "razorpay_order_id": "order_TestMock123456",
            "razorpay_payment_id": "pay_TestMock999",
            "razorpay_signature": "bad_sig",
        },
    )
    assert bad_verify.status_code == 400

    # Valid signature confirms the order and starts 5-minute timer
    valid_sig = hmac.new(
        settings.razorpay_key_secret.encode("utf-8"),
        b"order_TestMock123456|pay_TestMock999",
        hashlib.sha256,
    ).hexdigest()

    good_verify = client.post(
        "/api/payments/verify",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "order_id": order_id,
            "razorpay_order_id": "order_TestMock123456",
            "razorpay_payment_id": "pay_TestMock999",
            "razorpay_signature": valid_sig,
        },
    )
    assert good_verify.status_code == 200
    verified = good_verify.json()
    assert verified["payment_status"] == "PAID"
    assert verified["status"] == "CONFIRMED"
    assert verified["razorpay_payment_id"] == "pay_TestMock999"


def test_email_otp_security_controls(client: TestClient, captured_otps):
    # Wrong password must fail before sending any OTP
    before_count = len(captured_otps)
    bad_pw = client.post(
        "/api/auth/login",
        json={"email": "demo@tomato.in", "password": "WrongPassword!"},
    )
    assert bad_pw.status_code == 401
    assert len(captured_otps) == before_count

    # Valid password issues OTP challenge
    step1 = client.post(
        "/api/auth/login",
        json={"email": "demo@tomato.in", "password": "Tomato@123"},
    )
    assert step1.status_code == 200
    challenge_token = step1.json()["challenge_token"]
    first_otp = captured_otps[-1]["otp"]
    wrong_otp = "000000" if first_otp != "000000" else "999999"

    # Invalid OTP fails and decrements attempts
    bad_otp = client.post(
        "/api/auth/login/verify-otp",
        json={"challenge_token": challenge_token, "otp": wrong_otp},
    )
    assert bad_otp.status_code == 401

    # Immediate resend hits cooldown
    too_soon = client.post(
        "/api/auth/login/resend-otp",
        json={"challenge_token": challenge_token},
    )
    assert too_soon.status_code == 429

    # Simulate cooldown elapsed -> resend rotates OTP and invalidates old OTP
    with TestingSessionLocal() as db:
        db_challenge = db.scalar(
            select(EmailOTPChallenge).where(EmailOTPChallenge.challenge_id == challenge_token)
        )
        assert db_challenge is not None
        db_challenge.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=60)
        db.commit()

    resent = client.post(
        "/api/auth/login/resend-otp",
        json={"challenge_token": challenge_token},
    )
    assert resent.status_code == 200
    new_otp = captured_otps[-1]["otp"]

    if first_otp != new_otp:
        old_attempt = client.post(
            "/api/auth/login/verify-otp",
            json={"challenge_token": challenge_token, "otp": first_otp},
        )
        assert old_attempt.status_code == 401

    # Valid new OTP logs in and consumes challenge (replay blocked)
    ok_verify = client.post(
        "/api/auth/login/verify-otp",
        json={"challenge_token": challenge_token, "otp": new_otp},
    )
    assert ok_verify.status_code == 200
    assert ok_verify.json()["access_token"]

    replay = client.post(
        "/api/auth/login/verify-otp",
        json={"challenge_token": challenge_token, "otp": new_otp},
    )
    assert replay.status_code == 400

    # Expired OTP is rejected
    step1_exp = client.post(
        "/api/auth/login",
        json={"email": "demo@tomato.in", "password": "Tomato@123"},
    )
    exp_token = step1_exp.json()["challenge_token"]
    exp_otp = captured_otps[-1]["otp"]
    with TestingSessionLocal() as db:
        db_exp = db.scalar(
            select(EmailOTPChallenge).where(EmailOTPChallenge.challenge_id == exp_token)
        )
        assert db_exp is not None
        db_exp.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.commit()

    expired_resp = client.post(
        "/api/auth/login/verify-otp",
        json={"challenge_token": exp_token, "otp": exp_otp},
    )
    assert expired_resp.status_code == 400


def test_reverse_geocoding_city_detection(client: TestClient, monkeypatch):
    class FakeResponse:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload

        def json(self):
            return self._payload

    async def fake_nominatim_get(self, url, **kwargs):
        if "nominatim" in url:
            return FakeResponse(
                200,
                {
                    "address": {
                        "suburb": "Bandra West",
                        "city": "Mumbai",
                        "state": "Maharashtra",
                        "country": "India",
                    }
                },
            )
        return FakeResponse(404, {})

    from app.routers import location as location_router

    monkeypatch.setattr(location_router.httpx.AsyncClient, "get", fake_nominatim_get)
    resp = client.get("/api/location/reverse?lat=19.0596&lon=72.8295")
    assert resp.status_code == 200
    body = resp.json()
    assert body["city"] == "Mumbai"
    assert body["locality"] == "Bandra West"
    assert body["provider"] == "nominatim"

    # Fallback to BigDataCloud if Nominatim fails
    async def fake_fallback_get(self, url, **kwargs):
        if "nominatim" in url:
            return FakeResponse(503, {})
        return FakeResponse(
            200,
            {
                "city": "New Delhi",
                "locality": "Connaught Place",
                "principalSubdivision": "Delhi",
                "countryName": "India",
            },
        )

    monkeypatch.setattr(location_router.httpx.AsyncClient, "get", fake_fallback_get)
    resp_fallback = client.get("/api/location/reverse?lat=28.6315&lon=77.2167")
    assert resp_fallback.status_code == 200
    assert resp_fallback.json()["city"] == "New Delhi"
    assert resp_fallback.json()["provider"] == "bigdatacloud"

    # Out-of-range coordinates rejected
    bad_coords = client.get("/api/location/reverse?lat=120&lon=77")
    assert bad_coords.status_code == 422


def test_restaurants_adapt_to_user_location(client: TestClient, captured_otps):
    # Query-based city & locality adaptation for public browsing
    mumbai_list = client.get("/api/restaurants?city=Mumbai&locality=Powai")
    assert mumbai_list.status_code == 200
    rows = mumbai_list.json()
    assert len(rows) == 20
    assert all(r["city"] == "Mumbai" for r in rows)
    assert all(r["locality"] != "Indiranagar" for r in rows)

    mumbai_detail = client.get("/api/restaurants/homely?city=Mumbai")
    assert mumbai_detail.status_code == 200
    assert mumbai_detail.json()["city"] == "Mumbai"
    assert mumbai_detail.json()["locality"] == "Bandra West"

    # Authenticated user city fallback when query params omitted
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")
    update_city = client.put(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
        json={"city": "New Delhi"},
    )
    assert update_city.status_code == 200

    delhi_list = client.get(
        "/api/restaurants",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert delhi_list.status_code == 200
    assert all(r["city"] == "New Delhi" for r in delhi_list.json())

    delhi_orders = client.get(
        "/api/orders",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert delhi_orders.status_code == 200
    assert all(o["restaurant_locality"] != "Indiranagar" for o in delhi_orders.json())

    # Restore demo user city back to Bengaluru for cleanliness
    client.put(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token}"},
        json={"city": "Bengaluru"},
    )


def test_loyalty_voucher_checkout(client: TestClient, captured_otps):
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")
    voucher_resp = client.get(
        "/api/promotions/voucher",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert voucher_resp.status_code == 200
    voucher = voucher_resp.json()
    assert voucher["code"] == "LOYAL25"

    rest_data = client.get("/api/restaurants/homely").json()
    items = [it for it in rest_data["menu_items"] if it["price_inr"] >= 199]
    chosen = items[0] if items else rest_data["menu_items"][0]
    qty = 1 if chosen["price_inr"] >= 199 else 2

    checkout = client.post(
        "/api/orders/checkout",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "restaurant_id": rest_data["id"],
            "items": [{"menu_item_id": chosen["id"], "quantity": qty}],
            "delivery_address": "12 MG Road, Bengaluru",
            "payment_method": "COD",
            "voucher_token": voucher["token"],
        },
    )
    assert checkout.status_code == 201
    assert checkout.json()["order"]["discount_inr"] == 25


def test_personalized_recommendations_flow(client: TestClient, captured_otps):
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")
    headers = {"Authorization": f"Bearer {token}"}

    upd = client.put("/api/auth/me", headers=headers, json={"preferred_cuisine": "Pizza"})
    assert upd.status_code == 200
    assert upd.json()["preferred_cuisine"] == "Pizza"

    rec = client.get("/api/restaurants/recommendations", headers=headers)
    assert rec.status_code == 200
    body = rec.json()
    assert body["preference"] == "Pizza"
    assert len(body["items"]) > 0

    xml_upd = client.put(
        "/api/auth/me",
        headers={**headers, "Content-Type": "application/xml"},
        content=b"<profile><city>Pune</city></profile>",
    )
    assert xml_upd.status_code == 200
    assert xml_upd.json()["city"] == "Pune"

    client.put("/api/auth/me", headers=headers, json={"preferred_cuisine": "Biryani", "city": "Bengaluru"})


def test_wallet_checkout_cancel_and_preference_bundle(client: TestClient, captured_otps):
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")
    headers = {"Authorization": f"Bearer {token}"}

    # Export and restore preferences bundle
    exported = client.post("/api/auth/preferences/export", headers=headers)
    assert exported.status_code == 200
    bundle = exported.json()["bundle"]
    restored = client.post("/api/auth/preferences/import", headers=headers, json={"bundle": bundle})
    assert restored.status_code == 200

    # Place an order using Tomato Wallet and cancel to verify refund
    rest_data = client.get("/api/restaurants/homely").json()
    item = rest_data["menu_items"][0]
    before_wallet = restored.json()["wallet_balance_inr"]
    assert before_wallet == 100

    checkout = client.post(
        "/api/orders/checkout",
        headers=headers,
        json={
            "restaurant_id": rest_data["id"],
            "items": [{"menu_item_id": item["id"], "quantity": 1}],
            "delivery_address": "12 MG Road, Bengaluru",
            "payment_method": "COD",
            "use_wallet": True,
        },
    )
    assert checkout.status_code == 201
    order_out = checkout.json()["order"]
    assert order_out["wallet_used_inr"] == 100

    cancelled = client.post(f"/api/orders/{order_out['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"

    me_after = client.get("/api/auth/me", headers=headers)
    assert me_after.status_code == 200
    assert me_after.json()["wallet_balance_inr"] == before_wallet


def test_delivery_note_formatting(client: TestClient, captured_otps):
    token = _complete_otp_login(client, captured_otps, "demo@tomato.in", "Tomato@123")
    headers = {"Authorization": f"Bearer {token}"}
    rest_data = client.get("/api/restaurants/homely").json()
    item = rest_data["menu_items"][0]

    checkout = client.post(
        "/api/orders/checkout",
        headers=headers,
        json={
            "restaurant_id": rest_data["id"],
            "items": [{"menu_item_id": item["id"], "quantity": 1}],
            "delivery_address": "12 MG Road, Bengaluru",
            "delivery_instructions": "Drop at gate for {order.order_number}",
            "payment_method": "COD",
        },
    )
    assert checkout.status_code == 201
    order_out = checkout.json()["order"]
    assert order_out["delivery_instructions"] == f"Drop at gate for {order_out['order_number']}"

