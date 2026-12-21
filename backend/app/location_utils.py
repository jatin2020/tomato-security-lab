from app.models import Restaurant

CITY_ALIASES: dict[str, str] = {
    "bangalore": "bengaluru",
    "bengaluru": "bengaluru",
    "bombay": "mumbai",
    "mumbai": "mumbai",
    "delhi": "new delhi",
    "new delhi": "new delhi",
    "gurgaon": "gurugram",
    "gurugram": "gurugram",
    "calcutta": "kolkata",
    "kolkata": "kolkata",
    "madras": "chennai",
    "chennai": "chennai",
}

CITY_LOCALITIES: dict[str, list[str]] = {
    "mumbai": [
        "Bandra West",
        "Andheri West",
        "Lower Parel",
        "Powai",
        "Juhu",
        "Colaba",
        "Worli",
        "Malad West",
        "Dadar West",
        "BKC",
    ],
    "new delhi": [
        "Connaught Place",
        "Hauz Khas",
        "Saket",
        "Khan Market",
        "Rajouri Garden",
        "Greater Kailash",
        "Vasant Kunj",
        "Dwarka",
        "Karol Bagh",
        "Lajpat Nagar",
    ],
    "hyderabad": [
        "Banjara Hills",
        "Jubilee Hills",
        "Madhapur",
        "Gachibowli",
        "Kondapur",
        "Begumpet",
        "Somajiguda",
        "Kukatpally",
        "Hitech City",
        "Ameerpet",
    ],
    "pune": [
        "Koregaon Park",
        "Viman Nagar",
        "Baner",
        "Kothrud",
        "Hinjewadi",
        "Wakad",
        "Aundh",
        "Camp",
        "Shivajinagar",
        "Magarpatta",
    ],
    "chennai": [
        "T. Nagar",
        "Adyar",
        "Anna Nagar",
        "Velachery",
        "Nungambakkam",
        "Mylapore",
        "Besant Nagar",
        "Alwarpet",
        "OMR",
        "Guindy",
    ],
    "kolkata": [
        "Park Street",
        "Salt Lake",
        "Ballygunge",
        "New Town",
        "Alipore",
        "Tollygunge",
        "Esplanade",
        "Behala",
        "Gariahat",
        "Bhowanipore",
    ],
    "gurugram": [
        "Cyber City",
        "DLF Phase 4",
        "Golf Course Road",
        "Sohna Road",
        "Sector 29",
        "MG Road",
        "DLF Phase 2",
        "Udyog Vihar",
        "Sector 56",
        "South City",
    ],
    "noida": [
        "Sector 18",
        "Sector 62",
        "Sector 15",
        "Sector 137",
        "Sector 50",
        "Sector 76",
        "Sector 44",
        "Sector 16",
        "Sector 104",
        "Sector 125",
    ],
    "ahmedabad": [
        "SG Highway",
        "Navrangpura",
        "Prahlad Nagar",
        "Bodakdev",
        "Satellite",
        "Vastrapur",
        "C.G. Road",
        "Thaltej",
        "Maninagar",
        "Bopal",
    ],
    "jaipur": [
        "Malviya Nagar",
        "Vaishali Nagar",
        "C-Scheme",
        "Mansarovar",
        "Raja Park",
        "MI Road",
        "Bani Park",
        "Tonk Road",
        "Jagatpura",
        "Civil Lines",
    ],
    "chandigarh": [
        "Sector 17",
        "Sector 22",
        "Sector 35",
        "Sector 7",
        "Sector 26",
        "Sector 9",
        "Sector 43",
        "Sector 15",
        "Sector 11",
        "Industrial Area",
    ],
    "kochi": [
        "Edappally",
        "Kakkanad",
        "MG Road",
        "Fort Kochi",
        "Palarivattom",
        "Vyttila",
        "Panampilly Nagar",
        "Kaloor",
        "Marine Drive",
        "Aluva",
    ],
    "lucknow": [
        "Gomti Nagar",
        "Hazratganj",
        "Aliganj",
        "Indira Nagar",
        "Mahanagar",
        "Aminabad",
        "Alambagh",
        "Jankipuram",
        "Vikas Nagar",
        "Aashiana",
    ],
}

GENERIC_LOCALITIES: list[str] = [
    "City Center",
    "Central Market",
    "Civil Lines",
    "Main Avenue",
    "Park View",
    "Metro Plaza",
    "Station Road",
    "Old Town",
    "Lake View",
    "Green Park",
]


def resolve_restaurant_location(
    restaurant: Restaurant | None,
    target_city: str | None = None,
    target_locality: str | None = None,
) -> tuple[str, str]:
    """Return (locality, city) localized to the user's active city and neighborhood."""
    if restaurant is None:
        return (target_locality or "", target_city or "Bengaluru")

    clean_city = (target_city or "").strip()
    if not clean_city:
        return (restaurant.locality, restaurant.city)

    canonical = CITY_ALIASES.get(clean_city.lower(), clean_city.lower())
    clean_user_locality = (target_locality or "").strip()

    if canonical == "bengaluru" and restaurant.city.lower() == "bengaluru":
        return (restaurant.locality, clean_city)

    base_pool = list(CITY_LOCALITIES.get(canonical, GENERIC_LOCALITIES))
    if clean_user_locality and clean_user_locality.lower() != clean_city.lower():
        if all(clean_user_locality.lower() != loc.lower() for loc in base_pool):
            base_pool.insert(0, clean_user_locality)

    idx = max(0, (restaurant.id - 1)) % len(base_pool)
    return (base_pool[idx], clean_city)
