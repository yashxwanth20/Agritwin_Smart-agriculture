from __future__ import annotations

import json
import logging
import threading
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

import paho.mqtt.client as mqtt

from .database import FarmZone, SensorReading, SessionLocal

logger = logging.getLogger("agritwin.mqtt")


class MqttBridge:
    def __init__(self, on_reading_callback: Optional[Callable[[Dict[str, Any]], None]] = None):
        self.client: Optional[mqtt.Client] = None
        self.broker_host: str = ""
        self.broker_port: int = 1883
        self.topic_prefix: str = "agritwin/farm1"
        self.connected: bool = False
        self.last_error: Optional[str] = None
        self.messages_received: int = 0
        self.on_reading_callback = on_reading_callback
        self._lock = threading.Lock()

    def status(self) -> Dict[str, Any]:
        return {
            "broker_host": self.broker_host,
            "broker_port": self.broker_port,
            "topic_prefix": self.topic_prefix,
            "subscribe_topic": f"{self.topic_prefix}/+/telemetry",
            "connected": self.connected,
            "last_error": self.last_error,
            "messages_received": self.messages_received,
        }

    def disconnect(self) -> None:
        with self._lock:
            if self.client is not None:
                try:
                    self.client.loop_stop()
                    self.client.disconnect()
                except Exception:
                    pass
                self.client = None
            self.connected = False

    def connect(self, broker_host: str, broker_port: int = 1883, topic_prefix: str = "agritwin/farm1") -> Dict[str, Any]:
        self.disconnect()
        self.broker_host = broker_host.strip()
        self.broker_port = int(broker_port)
        self.topic_prefix = topic_prefix.strip() or "agritwin/farm1"
        self.last_error = None

        if not self.broker_host:
            return self.status()

        try:
            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="agritwin-backend-bridge")
            client.on_connect = self._on_connect
            client.on_disconnect = self._on_disconnect
            client.on_message = self._on_message
            client.connect_async(self.broker_host, self.broker_port, keepalive=60)
            client.loop_start()
            with self._lock:
                self.client = client
        except Exception as exc:
            self.last_error = str(exc)
            self.connected = False
        return self.status()

    def _on_connect(self, client, userdata, flags, reason_code, properties=None):
        if reason_code == 0:
            self.connected = True
            self.last_error = None
            topic = f"{self.topic_prefix}/+/telemetry"
            client.subscribe(topic)
            logger.info("MQTT connected to %s:%s, subscribed to %s", self.broker_host, self.broker_port, topic)
        else:
            self.connected = False
            self.last_error = f"MQTT connection refused (code={reason_code})"

    def _on_disconnect(self, client, userdata, flags, reason_code, properties=None):
        self.connected = False

    def _on_message(self, client, userdata, msg):
        try:
            payload = json.loads(msg.payload.decode("utf-8"))
            parts = msg.topic.split("/")
            zone_id = payload.get("zone_id") or (parts[-2] if len(parts) >= 2 else "zone-a")

            db = SessionLocal()
            try:
                zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
                if not zone:
                    return
                reading = SensorReading(
                    zone_id=zone.id,
                    node_id=str(payload.get("node_id", zone.esp32_node_id)),
                    soil_moisture=float(payload["soil_moisture"]),
                    temperature=float(payload["temperature"]),
                    humidity=float(payload["humidity"]),
                    soil_ph=float(payload.get("soil_ph", 6.5)),
                    rainfall_mm=float(payload.get("rainfall_mm", 0.0)),
                    battery_v=float(payload.get("battery_v", 4.0)),
                    wifi_rssi=int(payload.get("wifi_rssi", -60)),
                    is_simulated=False,
                    source="mqtt",
                    timestamp=datetime.now(timezone.utc),
                )
                db.add(reading)
                db.commit()
                self.messages_received += 1
                if self.on_reading_callback:
                    self.on_reading_callback({"zone_id": zone.id, "source": "mqtt"})
            finally:
                db.close()
        except Exception as exc:
            logger.warning("Failed to parse MQTT message on %s: %s", msg.topic, exc)


mqtt_bridge = MqttBridge()
