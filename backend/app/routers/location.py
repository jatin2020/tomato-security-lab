from fastapi import APIRouter, HTTPException, Query, status
import httpx

from app.schemas import LocationReverseOut

router = APIRouter(prefix="/api/location", tags=["location"])

NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
BIGDATACLOUD_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client"


def _first_non_empty(mapping: dict, keys: tuple[str, ...]) -> str | None:
    for key in keys:
        val = mapping.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return None


def _parse_nominatim(data: dict, lat: float, lon: float) -> LocationReverseOut | None:
    address = data.get("address")
    if not isinstance(address, dict):
        return None
    city = _first_non_empty(
        address,
        ("city", "town", "municipality", "city_district", "state_district", "county", "village", "state"),
    )
    if not city:
        return None
    locality = _first_non_empty(address, ("suburb", "neighbourhood", "quarter", "hamlet"))
    if locality and locality.lower() == city.lower():
        locality = None
    state = _first_non_empty(address, ("state",))
    country = _first_non_empty(address, ("country",))
    parts = [p for p in (locality, city, state, country) if p]
    return LocationReverseOut(
        city=city,
        locality=locality,
        state=state,
        country=country,
        display_name=", ".join(parts) if parts else city,
        latitude=lat,
        longitude=lon,
        provider="nominatim",
    )


def _parse_bigdatacloud(data: dict, lat: float, lon: float) -> LocationReverseOut | None:
    city = _first_non_empty(data, ("city", "locality", "principalSubdivision"))
    if not city:
        return None
    locality = _first_non_empty(data, ("locality",))
    if locality and locality.lower() == city.lower():
        locality = None
    state = _first_non_empty(data, ("principalSubdivision",))
    country = _first_non_empty(data, ("countryName",))
    parts = [p for p in (locality, city, state, country) if p]
    return LocationReverseOut(
        city=city,
        locality=locality,
        state=state,
        country=country,
        display_name=", ".join(parts) if parts else city,
        latitude=lat,
        longitude=lon,
        provider="bigdatacloud",
    )


@router.get("/reverse", response_model=LocationReverseOut)
async def reverse_geocode_location(
    lat: float = Query(ge=-90.0, le=90.0),
    lon: float = Query(ge=-180.0, le=180.0),
):
    """Resolve latitude and longitude coordinates to the current city and locality."""
    async with httpx.AsyncClient(timeout=8.0) as client:
        try:
            resp = await client.get(
                NOMINATIM_URL,
                params={
                    "format": "jsonv2",
                    "lat": f"{lat:.6f}",
                    "lon": f"{lon:.6f}",
                    "zoom": "14",
                    "addressdetails": "1",
                },
                headers={
                    "User-Agent": "TomatoFoodDelivery/1.0 (contact@tomato.local)",
                    "Accept-Language": "en",
                },
            )
            if resp.status_code == 200:
                parsed = _parse_nominatim(resp.json(), lat, lon)
                if parsed:
                    return parsed
        except httpx.HTTPError:
            pass

        try:
            fallback_resp = await client.get(
                BIGDATACLOUD_URL,
                params={
                    "latitude": f"{lat:.6f}",
                    "longitude": f"{lon:.6f}",
                    "localityLanguage": "en",
                },
            )
            if fallback_resp.status_code == 200:
                parsed = _parse_bigdatacloud(fallback_resp.json(), lat, lon)
                if parsed:
                    return parsed
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Location lookup service is unavailable. Please select your city manually.",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Could not resolve a city for your coordinates. Please select your city manually.",
    )
