import asyncio
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routers import auth, location, notifications, orders, payments, promotions, restaurants
from app.seed import seed_database
from app.tracker import order_tracker_background_loop

logger = logging.getLogger("tomato")


def _ensure_schema_columns() -> None:
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "users" in tables:
        cols = {col["name"] for col in inspector.get_columns("users")}
        with engine.begin() as conn:
            if "preferred_cuisine" not in cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN preferred_cuisine VARCHAR(255) NOT NULL DEFAULT 'Biryani'")
                )
            if "wallet_balance_inr" not in cols:
                conn.execute(
                    text("ALTER TABLE users ADD COLUMN wallet_balance_inr INTEGER NOT NULL DEFAULT 100")
                )
    if "orders" in tables:
        order_cols = {col["name"] for col in inspector.get_columns("orders")}
        if "wallet_used_inr" not in order_cols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE orders ADD COLUMN wallet_used_inr INTEGER NOT NULL DEFAULT 0")
                )


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_schema_columns()
    with SessionLocal() as db:
        seed_database(db)

    tracker_task = asyncio.create_task(order_tracker_background_loop())
    try:
        yield
    finally:
        tracker_task.cancel()
        try:
            await tracker_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Tomato Food Delivery Platform API",
    debug=settings.debug,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(location.router)
app.include_router(promotions.router)
app.include_router(restaurants.router)
app.include_router(orders.router)
app.include_router(payments.router)
app.include_router(notifications.router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "tomato-backend"}
