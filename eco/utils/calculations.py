from geopy.distance import geodesic
from geopy.geocoders import Nominatim

def get_country_from_city(city: str):
    """Extract country from 'City, Country' or return None."""
    if not city:
        return None
    if "," in city:
        return city.split(",")[-1].strip()
    return None

def are_cities_on_same_continent(loc1, loc2) -> bool:
    """Rough check if two locations are on the same continent using lat/lon boxes."""
    continents = {
        "Europe":        {"min_lat": 35, "max_lat": 71, "min_lon": -10,  "max_lon": 40},
        "North_America": {"min_lat": 15, "max_lat": 72, "min_lon": -168, "max_lon": -52},
        "Asia":          {"min_lat": -10,"max_lat": 77, "min_lon": 40,   "max_lon": 180},
        # add more if you want better coverage
    }

    def get_continent(lat: float, lon: float):
        for name, b in continents.items():
            if b["min_lat"] <= lat <= b["max_lat"] and b["min_lon"] <= lon <= b["max_lon"]:
                return name
        return None

    if not (loc1 and loc2 and hasattr(loc1, "latitude") and hasattr(loc2, "latitude")):
        return False

    c1 = get_continent(float(loc1.latitude), float(loc1.longitude))
    c2 = get_continent(float(loc2.latitude), float(loc2.longitude))
    return (c1 is not None) and (c1 == c2)

def calculate_distance(city1: str, city2: str):
    """Calculate distance in km between two cities using GeoPy."""
    geolocator = Nominatim(user_agent="eco_calculator")
    try:
        loc1 = geolocator.geocode(city1, timeout=10)
        loc2 = geolocator.geocode(city2, timeout=10)
        if loc1 and loc2 and hasattr(loc1, "latitude") and hasattr(loc2, "latitude"):
            distance_km = geodesic(
                (loc1.latitude, loc1.longitude),
                (loc2.latitude, loc2.longitude)
            ).kilometers
            return distance_km, (loc1.latitude, loc1.longitude), (loc2.latitude, loc2.longitude), loc1, loc2
    except Exception as e:
        print(f"[Eco] Error calculating distance: {e}")
        return None, None, None, None, None

    return None, None, None, None, None

def get_valid_transport_modes(distance: float, loc1, loc2):
    """Determine valid transport modes based on distance & rough geography."""
    if not distance or not loc1 or not loc2:
        return ["car", "train", "plane"]  # fallback

    modes = []
    if distance <= 5:
        modes.append("walk")
    if distance <= 30:
        modes.append("bicycle")

    same_continent = are_cities_on_same_continent(loc1, loc2)

    if distance <= 1000 and same_continent:
        modes.append("car")
    if distance <= 2000 and same_continent:
        modes.append("train")
    if distance > 100:
        modes.append("plane")

    return modes

def calculate_emissions(distance: float, transport_type: str) -> float:
    """CO2 emissions in kg for the given distance & transport type."""
    emission_factors = {
        "plane":   0.255,  # kg CO2 per passenger-km
        "car":     0.171,
        "train":   0.041,
        "bicycle": 0.0,
        "walk":    0.0,
    }
    if distance and transport_type in emission_factors:
        return round(distance * emission_factors[transport_type], 2)
    return 0.0

def get_transport_comparison(distance: float, loc1=None, loc2=None):
    """Return dict {mode: emissions_kg} for valid modes."""
    if not distance:
        return None
    modes = get_valid_transport_modes(distance, loc1, loc2)
    return {m: calculate_emissions(distance, m) for m in modes}
