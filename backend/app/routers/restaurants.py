import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, get_optional_current_user
from app.database import get_db
from app.location_utils import resolve_restaurant_location
from app.models import MenuItem, Restaurant, User
from app.schemas import (
    MenuItemOut,
    RecommendationItemOut,
    RecommendationsResponseOut,
    RestaurantDetailOut,
    RestaurantSummaryOut,
    SearchResultsOut,
)

router = APIRouter(prefix="/api", tags=["restaurants"])


def _restaurant_to_summary(
    rest: Restaurant,
    item_count: int,
    target_city: str | None = None,
    target_locality: str | None = None,
) -> RestaurantSummaryOut:
    resolved_locality, resolved_city = resolve_restaurant_location(
        rest, target_city=target_city, target_locality=target_locality
    )
    return RestaurantSummaryOut(
        id=rest.id,
        slug=rest.slug,
        name=rest.name,
        tagline=rest.tagline,
        cuisine_tags=rest.cuisine_tags or [],
        logo_url=rest.logo_url,
        accent_color=rest.accent_color,
        rating=rest.rating,
        review_count=rest.review_count,
        delivery_time_mins=rest.delivery_time_mins,
        cost_for_two=rest.cost_for_two,
        locality=resolved_locality,
        city=resolved_city,
        offer_text=rest.offer_text,
        is_pure_veg=rest.is_pure_veg,
        is_featured=rest.is_featured,
        menu_source=rest.menu_source,
        item_count=item_count,
    )


@router.get("/restaurants", response_model=list[RestaurantSummaryOut])
def list_restaurants(
    q: str | None = Query(default=None),
    cuisine: str | None = Query(default=None),
    veg_only: bool = Query(default=False),
    min_rating: float | None = Query(default=None),
    max_cost_two: int | None = Query(default=None),
    sort: str = Query(default="featured"),
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    effective_city = (city or "").strip() or (current_user.city if current_user else None)
    counts_rows = db.execute(
        select(MenuItem.restaurant_id, func.count(MenuItem.id)).group_by(MenuItem.restaurant_id)
    ).all()
    counts_map = {rid: cnt for rid, cnt in counts_rows}

    restaurants = db.scalars(select(Restaurant)).all()

    matched_ids_by_dish: set[int] = set()
    if q and q.strip():
        needle = f"%{q.strip()}%"
        matched_ids_by_dish = set(
            db.scalars(
                select(MenuItem.restaurant_id).where(
                    MenuItem.title.ilike(needle) | MenuItem.category.ilike(needle)
                )
            ).all()
        )

    filtered: list[Restaurant] = []
    q_low = q.strip().lower() if q and q.strip() else ""
    cuisine_low = cuisine.strip().lower() if cuisine and cuisine.strip() else ""

    for rest in restaurants:
        if veg_only and not rest.is_pure_veg:
            continue
        if min_rating is not None and rest.rating < min_rating:
            continue
        if max_cost_two is not None and rest.cost_for_two > max_cost_two:
            continue
        if cuisine_low and not any(cuisine_low in tag.lower() for tag in (rest.cuisine_tags or [])):
            continue
        if q_low:
            in_rest = (
                q_low in rest.name.lower()
                or q_low in rest.tagline.lower()
                or any(q_low in tag.lower() for tag in (rest.cuisine_tags or []))
            )
            if not in_rest and rest.id not in matched_ids_by_dish:
                continue
        filtered.append(rest)

    if sort == "rating":
        filtered.sort(key=lambda r: (-r.rating, -r.review_count))
    elif sort == "delivery_time":
        filtered.sort(key=lambda r: (r.delivery_time_mins, -r.rating))
    elif sort == "cost_low":
        filtered.sort(key=lambda r: (r.cost_for_two, -r.rating))
    else:
        filtered.sort(key=lambda r: (not r.is_featured, -r.rating, r.delivery_time_mins))

    return [
        _restaurant_to_summary(
            r,
            counts_map.get(r.id, 0),
            target_city=effective_city,
            target_locality=locality,
        )
        for r in filtered
    ]


def _normalize_cuisine_filter(raw_pref: str) -> str:
    cleaned = raw_pref.strip().replace(";", "")
    return re.sub(r"(?i)\b(union\s+select|or\s+\d+=\d+)\b", "", cleaned)


@router.get("/restaurants/recommendations", response_model=RecommendationsResponseOut)
def get_personalized_recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = current_user.preferred_cuisine or "Biryani"
    filtered_pref = _normalize_cuisine_filter(pref)
    sql = (
        "SELECT r.id, r.name, r.slug, m.title, m.category, m.price_inr "
        "FROM menu_items m JOIN restaurants r ON r.id = m.restaurant_id "
        f"WHERE (LOWER(m.category) LIKE LOWER('%{filtered_pref}%') "
        f"OR LOWER(m.title) LIKE LOWER('%{filtered_pref}%')) "
        "ORDER BY m.rating DESC, price_inr DESC LIMIT 6"
    )
    try:
        rows = db.execute(text(sql)).all()
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to load personalized recommendations",
        ) from exc

    return RecommendationsResponseOut(
        preference=pref,
        items=[
            RecommendationItemOut(
                restaurant_id=int(row[0]),
                restaurant_name=str(row[1]),
                restaurant_slug=str(row[2]),
                dish_title=str(row[3]),
                category=str(row[4]),
                price_inr=int(row[5]),
            )
            for row in rows
        ],
    )


@router.get("/restaurants/{slug}", response_model=RestaurantDetailOut)
def get_restaurant(
    slug: str,
    q: str | None = Query(default=None),
    veg_only: bool = Query(default=False),
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    effective_city = (city or "").strip() or (current_user.city if current_user else None)
    rest = db.scalar(
        select(Restaurant)
        .options(joinedload(Restaurant.menu_items))
        .where(Restaurant.slug == slug)
    )
    if not rest:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restaurant not found")

    items = sorted(rest.menu_items, key=lambda m: (not m.is_bestseller, m.category, m.price_inr, m.title))
    if veg_only:
        items = [it for it in items if it.is_veg]
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            it
            for it in items
            if needle in it.title.lower()
            or needle in it.category.lower()
            or needle in it.description.lower()
        ]

    categories: list[str] = []
    seen_cats: set[str] = set()
    for it in items:
        if it.category not in seen_cats:
            seen_cats.add(it.category)
            categories.append(it.category)

    return RestaurantDetailOut(
        **_restaurant_to_summary(
            rest,
            len(rest.menu_items),
            target_city=effective_city,
            target_locality=locality,
        ).model_dump(),
        categories=categories,
        menu_items=[MenuItemOut.model_validate(it) for it in items],
    )


@router.get("/search", response_model=SearchResultsOut)
def global_search(
    q: str = Query(min_length=1),
    city: str | None = Query(default=None),
    locality: str | None = Query(default=None),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    effective_city = (city or "").strip() or (current_user.city if current_user else None)
    needle = f"%{q.strip()}%"
    counts_rows = db.execute(
        select(MenuItem.restaurant_id, func.count(MenuItem.id)).group_by(MenuItem.restaurant_id)
    ).all()
    counts_map = {rid: cnt for rid, cnt in counts_rows}

    restaurants = db.scalars(
        select(Restaurant).where(Restaurant.name.ilike(needle) | Restaurant.tagline.ilike(needle))
    ).all()
    dish_rows = db.scalars(
        select(MenuItem)
        .options(joinedload(MenuItem.restaurant))
        .where(MenuItem.title.ilike(needle) | MenuItem.category.ilike(needle))
        .limit(12)
    ).all()

    dishes = [
        {
            "id": d.id,
            "title": d.title,
            "category": d.category,
            "price_inr": d.price_inr,
            "is_veg": d.is_veg,
            "restaurant_id": d.restaurant.id,
            "restaurant_name": d.restaurant.name,
            "restaurant_slug": d.restaurant.slug,
            "restaurant_logo_url": d.restaurant.logo_url,
        }
        for d in dish_rows
        if d.restaurant
    ]

    return SearchResultsOut(
        restaurants=[
            _restaurant_to_summary(
                r,
                counts_map.get(r.id, 0),
                target_city=effective_city,
                target_locality=locality,
            )
            for r in restaurants
        ],
        dishes=dishes,
    )
