# eco/utils/registry_client.py
import os, threading, time, requests

REGISTRY_URL = os.environ.get("REGISTRY_URL", "http://localhost:3000")
SERVICE_TYPE = os.environ.get("SERVICE_TYPE", "eco-service")
SERVICE_URL  = os.environ.get("ECO_SELF_URL")  # must be set per instance

def register():
    if not SERVICE_URL:
        raise RuntimeError("ECO_SELF_URL not set; cannot register")
    r = requests.post(f"{REGISTRY_URL}/register", json={
        "type": SERVICE_TYPE,
        "url": SERVICE_URL
    }, timeout=5)
    r.raise_for_status()
    data = r.json()
    return data.get("id")

def heartbeat(service_id):
    requests.post(f"{REGISTRY_URL}/heartbeat", json={
        "type": SERVICE_TYPE,
        "id": service_id
    }, timeout=5)

def start_heartbeat_loop(service_id, interval=5):
    stop_event = threading.Event()

    def loop():
        while not stop_event.is_set():
            try:
                heartbeat(service_id)
            except Exception as e:
                # don't spam; just print once in a while if you want
                pass
            stop_event.wait(interval)

    t = threading.Thread(target=loop, daemon=True)
    t.start()
    return stop_event
