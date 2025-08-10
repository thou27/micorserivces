#!/usr/bin/env bash
set -euo pipefail

# ---------- Config you can override ----------
export LB_STRATEGY="${LB_STRATEGY:-ch}"                 # ch | rr
export REGISTRY_URL="${REGISTRY_URL:-http://localhost:3000}"
export JWT_SECRET="${JWT_SECRET:-supersecret}"          # must match services

# Eco (Streamlit) app settings
ECO_APP="${ECO_APP:-eco/eco_app.py}"                    # <-- path to your Streamlit .py
ECO_PORT1="${ECO_PORT1:-8501}"
ECO_PORT2="${ECO_PORT2:-8502}"                          # second instance (optional)
ECO_INSTANCES="${ECO_INSTANCES:-2}"                     # 0,1,2 (how many streamlit instances to run)

echo "LB_STRATEGY=$LB_STRATEGY"
echo "REGISTRY_URL=$REGISTRY_URL"
echo "JWT_SECRET set"
echo "ECO_APP=$ECO_APP  ECO_PORT1=$ECO_PORT1  ECO_PORT2=$ECO_PORT2  ECO_INSTANCES=$ECO_INSTANCES"
echo

# ---------- Dev deps ----------
if ! command -v npx >/dev/null 2>&1; then
  echo "Need Node.js (npx)."; exit 1
fi
npx --yes wait-on --version >/dev/null 2>&1 || npm i -D wait-on concurrently >/dev/null

# Optional: check Streamlit availability (won't fail start if missing)
if ! command -v streamlit >/dev/null 2>&1; then
  echo "⚠️  'streamlit' not found on PATH. The Eco app entries will fail unless installed."
  echo "    pip install streamlit plotly folium streamlit-folium pandas geopy requests"
  echo
fi

# ---------- Build command list for concurrently ----------
CMDS=(
  "cd registry && node index.js"
  "npx wait-on ${REGISTRY_URL} && cd services/user-service && node index.js"
  "npx wait-on ${REGISTRY_URL} && cd services/auth-service/login && node index.js"
  "npx wait-on ${REGISTRY_URL} && cd services/notification-service && node index.js"
  "npx wait-on ${REGISTRY_URL} && cd services/user-service && node weather.js"
  "npx wait-on ${REGISTRY_URL} && cd services/stocks-service && PORT=5010 node index.js"
  "npx wait-on ${REGISTRY_URL} && cd services/stocks-service && PORT=5011 node index.js"
)

NAMES=(REG USER AUTH NOTIFY WEATHER STOCKS1 STOCKS2)

# ECO instances
if [[ "${ECO_INSTANCES}" -ge 1 ]]; then
  CMDS+=("ECO_SELF_URL=http://localhost:${ECO_PORT1} REGISTRY_URL=${REGISTRY_URL} \
          streamlit run ${ECO_APP} --server.port=${ECO_PORT1} --server.headless true --browser.gatherUsageStats false")
  NAMES+=(ECO1)
fi

if [[ "${ECO_INSTANCES}" -ge 2 ]]; then
  CMDS+=("ECO_SELF_URL=http://localhost:${ECO_PORT2} REGISTRY_URL=${REGISTRY_URL} \
          streamlit run ${ECO_APP} --server.port=${ECO_PORT2} --server.headless true --browser.gatherUsageStats false")
  NAMES+=(ECO2)
fi


# Gateway last so it can serve the new dashboard/login pages
CMDS+=("npx wait-on ${REGISTRY_URL} && cd client && node client.js")
NAMES+=(GATEWAY)

# Join names and commands
NAME_STR=$(IFS=, ; echo "${NAMES[*]}")

# ---------- Start all ----------
# Keep others running unless a process FAILS
npx concurrently --kill-others-on-fail -s first -n "${NAME_STR}" \
  "${CMDS[@]}"



