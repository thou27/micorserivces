# eco/eco_app.py
import os
import urllib.parse

import streamlit as st
import plotly.graph_objects as go
from streamlit_folium import folium_static

from utils.calculations import calculate_distance, get_transport_comparison
from utils.map_utils import create_route_map
from utils.registry_client import register, start_heartbeat_loop
from typing import Optional


# =============================================================================
# JWT GUARD (require ?token=... in the URL)
# =============================================================================
st.set_page_config(page_title="Eco Travel Calculator", page_icon="🌍", layout="wide")
JWT_SECRET = os.getenv("JWT_SECRET", "supersecret")
def _get_token_from_query() -> Optional[str]:
    """Get token from query params for both new and old Streamlit APIs."""
    # Newer Streamlit
    try:
        qp = st.query_params                 # mapping-like
        v = qp.get("token")
        tok = v if isinstance(v, str) else None
    except Exception:
        # Older Streamlit
        qp = st.experimental_get_query_params()
        v = qp.get("token")
        tok = v[0] if isinstance(v, list) and v else (v if isinstance(v, str) else None)

    if not tok:
        return None

    # URL-decode and strip 'Bearer ' if present
    tok = urllib.parse.unquote(tok).strip()
    if tok.lower().startswith("bearer "):
        tok = tok[7:].strip()
    return tok or None

def _verify_jwt(token: str):
    """Return (ok, payload_or_error)."""
    if not token:
        return False, "Missing token (?token=...)"
    try:
        import jwt
        from jwt import ExpiredSignatureError
    except Exception:
        return False, "PyJWT not installed (pip install PyJWT)"

    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return True, payload
    except ExpiredSignatureError:
        return False, "Expired token"
    except Exception as e:
        return False, f"Invalid token: {e}"

# Enforce JWT before rendering the app
_token = _get_token_from_query()
_ok, _info = _verify_jwt(_token)
if not _ok:
    st.error(f"Unauthorized – JWT token couldn't be resolved: {_info}")
    # Small debug hint (comment out in prod)
    st.caption(f"Debug: token_present={bool(_token)} secret_present={bool(JWT_SECRET)}")
    st.stop()

# Save username (best-effort) for display
st.session_state["user"] = _info.get("username") or _info.get("sub") or "anonymous"


# =============================================================================
# SERVICE REGISTRY (register once + heartbeat loop)
# =============================================================================

@st.cache_resource
def _registry_bootstrap():
    """Register with the Node registry and start heartbeats (runs once per session)."""
    try:
        service_id = register()  # POST /register to Node registry
        stopper = start_heartbeat_loop(service_id, interval=5)  # POST /heartbeat every 5s
        return service_id, stopper
    except Exception as e:
        # App still works even if the registry is down
        st.sidebar.warning(f"Registry unavailable: {e}")
        return None, None

SERVICE_ID, _STOP = _registry_bootstrap()


# =============================================================================
# PAGE / UI SETUP
# =============================================================================


# Load custom CSS if present
css_path = os.path.join(os.path.dirname(__file__), "assets", "style.css")
if os.path.exists(css_path):
    with open(css_path, "r", encoding="utf-8") as f:
        st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)

# Sidebar status
st.sidebar.header("Session")
st.sidebar.write(f"User: **{st.session_state.get('user', 'anonymous')}**")

st.sidebar.header("Service Status")
if SERVICE_ID:
    st.sidebar.success(f"Registered as eco-service\nID: {SERVICE_ID[:8]}…")
else:
    st.sidebar.info("Not registered")

# Tabs
tabs = st.tabs(["Eco Travel Calculator", "Service Registry Status"])


# =============================================================================
# TAB 1: ECO TRAVEL CALCULATOR
# =============================================================================
with tabs[0]:
    st.title("🌍 Eco Travel Calculator")
    st.markdown("Compare the carbon footprint of different transport methods for your journey.")

    col1, col2 = st.columns(2)
    with col1:
        start_city = st.text_input("Starting City", placeholder="City, Country")
    with col2:
        end_city = st.text_input("Destination City", placeholder="City, Country")

    if start_city and end_city:
        distance, start_coords, end_coords, loc1, loc2 = calculate_distance(start_city, end_city)

        if distance:
            st.markdown("### Journey Details")
            st.write(f"Total Distance: **{distance:.2f} km**")

            st.markdown("### Route Visualization")
            route_map = create_route_map(start_coords, end_coords)
            if route_map:
                folium_static(route_map)

            emissions = get_transport_comparison(distance, loc1, loc2)
            if emissions:
                st.markdown("### Available Transport Options")

                # Bar chart
                fig = go.Figure(data=[
                    go.Bar(name='CO2 Emissions',
                           x=list(emissions.keys()),
                           y=list(emissions.values()))
                ])
                fig.update_layout(
                    title='CO2 Emissions by Transport Method (kg)',
                    xaxis_title='Transport Method',
                    yaxis_title='CO2 Emissions (kg)',
                    template='simple_white',
                    height=400
                )
                st.plotly_chart(fig, use_container_width=True)

                # Breakdown
                st.markdown("### Detailed Breakdown")
                cols = st.columns(len(emissions))

                icons = {'plane': '✈️', 'car': '🚗', 'train': '🚂', 'bicycle': '🚲', 'walk': '🚶'}
                impact = {
                    'plane': 'Highest impact',
                    'car': 'High impact',
                    'train': 'Medium impact',
                    'bicycle': 'No emissions',
                    'walk': 'No emissions'
                }

                for c, (mode, emission) in zip(cols, emissions.items()):
                    c.markdown(
                        f"""
                        <div class="transport-card">
                          <h4>{icons.get(mode, '🚌')} {mode.title()}</h4>
                          <p>CO2: {emission:.2f} kg</p>
                          <p>{impact.get(mode, 'Medium impact')}</p>
                        </div>
                        """,
                        unsafe_allow_html=True
                    )

                # Context
                st.markdown("### Environmental Impact Context")
                most_eco = min(emissions.items(), key=lambda x: x[1])
                worst = max(emissions.items(), key=lambda x: x[1])
                if worst[1] > 0:
                    saved = worst[1] - most_eco[1]
                    st.info(
                        f"Choosing **{most_eco[0]}** over **{worst[0]}** saves **{saved:.2f} kg CO₂** "
                        f"(≈ **{saved/21:.1f} trees**). 🌱"
                    )
                else:
                    st.success(f"Great news! **{most_eco[0].title()}** produces no CO₂ for this trip. 🌱")
        else:
            st.error("Unable to calculate distance. Check city names and try again.")
    else:
        st.info("👆 Enter your journey details to calculate the carbon footprint.")


# =============================================================================
# TAB 2: REGISTRY STATUS (READ-ONLY)
# =============================================================================
with tabs[1]:
    st.subheader("Service Registry Status")
    st.write("• Service Type: **eco-service**")
    st.write(f"• Registry URL: **{os.environ.get('REGISTRY_URL', 'http://localhost:3000')}**")
    self_url = os.environ.get("ECO_SELF_URL", f"http://localhost:{os.environ.get('PORT', '8501')}")
    st.write(f"• Self URL: **{self_url}**")
    if SERVICE_ID:
        st.success(f"Registered (ID: {SERVICE_ID}) and heartbeats running.")
    else:
        st.warning("Not registered (registry may be down, or ECO_SELF_URL not set).")

