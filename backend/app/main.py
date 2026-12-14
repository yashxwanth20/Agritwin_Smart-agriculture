from __future__ import annotations

import asyncio
import csv
import io
import os
import random
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from .database import (
    Alert,
    FarmZone,
    IrrigationLog,
    LeafInspection,
    SensorReading,
    SessionLocal,
    SimulationConfig,
    get_db,
    init_db,
)
from .crops import CROP_BY_NAME, get_crop_spec, list_crop_catalog
from .ml_engine import compute_crop_health, moisture_model
from .mqtt_bridge import mqtt_bridge
from .simulator import DEFAULT_ZONES, ensure_seed_data, step_simulation


class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]):
        stale = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                stale.append(connection)
        for conn in stale:
            self.disconnect(conn)


ws_manager = ConnectionManager()


async def _background_simulator_loop():
    while True:
        interval = 5
        try:
            db = SessionLocal()
            try:
                cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
                interval = max(2, min(60, cfg.tick_interval_sec if cfg else 5))
                if cfg and cfg.auto_tick_enabled and cfg.mode != "hardware_only":
                    new_readings = step_simulation(db, force=False)
                    if new_readings:
                        payload = _build_dashboard_payload(db)
                        await ws_manager.broadcast({"type": "telemetry_update", "data": payload})
            finally:
                db.close()
        except Exception:
            pass
        await asyncio.sleep(interval)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        ensure_seed_data(db)
        cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
        if cfg and cfg.mqtt_broker_host:
            mqtt_bridge.connect(cfg.mqtt_broker_host, cfg.mqtt_broker_port, cfg.mqtt_topic_prefix)
    finally:
        db.close()

    sim_task = asyncio.create_task(_background_simulator_loop())
    yield
    sim_task.cancel()
    mqtt_bridge.disconnect()


app = FastAPI(
    title="AgriTwin API — AI-Based Digital Twin for Smart Agriculture",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- Pydantic Schemas ----------------

class ZoneUpdate(BaseModel):
    name: Optional[str] = None
    crop_type: Optional[str] = None
    area_acres: Optional[float] = Field(default=None, gt=0)
    moisture_min: Optional[float] = Field(default=None, ge=5, le=90)
    moisture_max: Optional[float] = Field(default=None, ge=10, le=98)
    irrigation_mode: Optional[str] = None


class ZoneCropUpdate(BaseModel):
    crop_type: str


class IrrigationToggle(BaseModel):
    active: bool
    trigger: str = "manual"
    duration_min: float = 20.0


class SimulationUpdate(BaseModel):
    mode: Optional[str] = None
    scenario: Optional[str] = None
    auto_tick_enabled: Optional[bool] = None
    tick_interval_sec: Optional[int] = Field(default=None, ge=2, le=60)


class MqttConfigPayload(BaseModel):
    broker_host: str = ""
    broker_port: int = 1883
    topic_prefix: str = "agritwin/farm1"


class Esp32IngestPayload(BaseModel):
    zone_id: str
    node_id: Optional[str] = None
    soil_moisture: float = Field(..., ge=0, le=100)
    temperature: float = Field(..., ge=-20, le=70)
    humidity: float = Field(..., ge=0, le=100)
    soil_ph: float = Field(default=6.5, ge=0, le=14)
    rainfall_mm: float = Field(default=0.0, ge=0)
    battery_v: float = Field(default=4.05, ge=2.5, le=5.5)
    wifi_rssi: int = Field(default=-58, ge=-110, le=0)


class ManualConditionInject(BaseModel):
    zone_id: str
    soil_moisture: float = Field(..., ge=5, le=95)
    temperature: float = Field(..., ge=5, le=50)
    humidity: float = Field(..., ge=10, le=99)
    soil_ph: float = Field(..., ge=3.5, le=9.5)
    rainfall_mm: float = Field(default=0.0, ge=0, le=80)


# ---------------- Helper Builders ----------------

def _serialize_reading(r: SensorReading) -> Dict[str, Any]:
    return {
        "id": r.id,
        "zone_id": r.zone_id,
        "node_id": r.node_id,
        "soil_moisture": r.soil_moisture,
        "temperature": r.temperature,
        "humidity": r.humidity,
        "soil_ph": r.soil_ph,
        "rainfall_mm": r.rainfall_mm,
        "battery_v": r.battery_v,
        "wifi_rssi": r.wifi_rssi,
        "is_simulated": r.is_simulated,
        "source": r.source,
        "timestamp": r.timestamp.isoformat() if r.timestamp else None,
    }


def _build_dashboard_payload(db: Session) -> Dict[str, Any]:
    zones = db.query(FarmZone).order_by(FarmZone.id).all()
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()

    zone_cards: List[Dict[str, Any]] = []
    total_area = 0.0
    total_water_used = 0.0
    total_water_saved = 0.0
    moisture_vals: List[float] = []
    temp_vals: List[float] = []
    hum_vals: List[float] = []
    ph_vals: List[float] = []
    rain_vals: List[float] = []
    health_scores: List[float] = []
    active_irrig_count = 0
    has_live_hw = False

    for z in zones:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.zone_id == z.id)
            .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
            .first()
        )
        m = latest.soil_moisture if latest else 50.0
        t = latest.temperature if latest else 26.0
        h = latest.humidity if latest else 60.0
        ph = latest.soil_ph if latest else 6.5
        rain = latest.rainfall_mm if latest else 0.0
        is_sim = latest.is_simulated if latest else True
        if not is_sim:
            has_live_hw = True

        health = compute_crop_health(m, z.moisture_min, z.moisture_max, t, h, ph, z.crop_type)

        total_area += z.area_acres
        total_water_used += z.water_used_today_l
        total_water_saved += z.water_saved_today_l
        moisture_vals.append(m)
        temp_vals.append(t)
        hum_vals.append(h)
        ph_vals.append(ph)
        rain_vals.append(rain)
        health_scores.append(health["score"])
        if z.irrigation_active:
            active_irrig_count += 1

        zone_cards.append({
            "id": z.id,
            "name": z.name,
            "crop_type": z.crop_type,
            "crop_category": z.crop_category,
            "growing_duration": z.growing_duration,
            "expected_harvest_period": z.expected_harvest_period,
            "water_demand": z.water_demand,
            "area_acres": z.area_acres,
            "soil_type": z.soil_type,
            "moisture_min": z.moisture_min,
            "moisture_max": z.moisture_max,
            "irrigation_active": z.irrigation_active,
            "irrigation_mode": z.irrigation_mode,
            "target_flow_lpm": z.target_flow_lpm,
            "water_used_today_l": round(z.water_used_today_l, 1),
            "water_saved_today_l": round(z.water_saved_today_l, 1),
            "esp32_node_id": z.esp32_node_id,
            "camera_image": z.camera_image,
            "last_irrigated_at": z.last_irrigated_at.isoformat() if z.last_irrigated_at else None,
            "latest_reading": _serialize_reading(latest) if latest else None,
            "crop_health": health,
        })

    # Time-series chart data: aggregate last 24 points across farm (grouped chronologically)
    recent_readings = (
        db.query(SensorReading)
        .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
        .limit(120)
        .all()
    )
    # Bucket by rounded minute/timestamp batch (4 zones per tick)
    buckets: Dict[str, List[SensorReading]] = {}
    for r in reversed(recent_readings):
        key = r.timestamp.strftime("%Y-%m-%d %H:%M") if r.timestamp else "now"
        buckets.setdefault(key, []).append(r)

    trend_series = []
    for key, items in list(buckets.items())[-24:]:
        by_zone = {it.zone_id: it.soil_moisture for it in items}
        avg_m = sum(it.soil_moisture for it in items) / len(items)
        avg_t = sum(it.temperature for it in items) / len(items)
        avg_h = sum(it.humidity for it in items) / len(items)
        avg_rain = sum(it.rainfall_mm for it in items) / len(items)
        ts_obj = items[0].timestamp
        trend_series.append({
            "time": ts_obj.strftime("%H:%M") if ts_obj else key[-5:],
            "full_time": ts_obj.isoformat() if ts_obj else key,
            "avg_moisture": round(avg_m, 1),
            "zone_a": by_zone.get("zone-a"),
            "zone_b": by_zone.get("zone-b"),
            "zone_c": by_zone.get("zone-c"),
            "zone_d": by_zone.get("zone-d"),
            "temperature": round(avg_t, 1),
            "humidity": round(avg_h, 1),
            "rainfall": round(avg_rain, 1),
        })

    # Weekly water consumption chart (6 historical days + today live)
    today_l = round(total_water_used, 0)
    weekly_water = [
        {"day": "Mon", "actual_l": 5820, "baseline_l": 7200, "saved_l": 1380},
        {"day": "Tue", "actual_l": 5490, "baseline_l": 7100, "saved_l": 1610},
        {"day": "Wed", "actual_l": 6120, "baseline_l": 7350, "saved_l": 1230},
        {"day": "Thu", "actual_l": 4860, "baseline_l": 6900, "saved_l": 2040},
        {"day": "Fri", "actual_l": 5210, "baseline_l": 7150, "saved_l": 1940},
        {"day": "Sat", "actual_l": 5640, "baseline_l": 7250, "saved_l": 1610},
        {"day": "Today", "actual_l": today_l, "baseline_l": round(today_l + total_water_saved, 0), "saved_l": round(total_water_saved, 0)},
    ]

    alerts = (
        db.query(Alert)
        .order_by(Alert.acknowledged.asc(), desc(Alert.created_at))
        .limit(12)
        .all()
    )

    # Generate AI recommendations from live predictions for each zone
    recommendations = []
    for z_card in zone_cards:
        if z_card["latest_reading"]:
            fc = moisture_model.forecast_zone(
                zone_name=z_card["name"],
                crop_type=z_card["crop_type"],
                area_acres=z_card["area_acres"],
                moisture_min=z_card["moisture_min"],
                moisture_max=z_card["moisture_max"],
                current_reading=z_card["latest_reading"],
                horizon_hours=12,
            )
            recommendations.append({
                "zone_id": z_card["id"],
                "zone_name": z_card["name"],
                "urgency": fc["urgency"],
                "text": fc["recommendation"],
                "water_required_liters": fc["water_required_liters"],
                "hours_until_threshold": fc["hours_until_threshold"],
                "confidence_pct": fc["average_confidence_pct"],
            })

    avg_health = round(sum(health_scores) / max(1, len(health_scores)), 1)
    overall_health_status = (
        "Healthy" if avg_health >= 82 else "Moderate Stress" if avg_health >= 62 else "Critical Stress"
    )

    return {
        "kpis": {
            "total_area_acres": round(total_area, 1),
            "total_area_hectares": round(total_area * 0.404686, 1),
            "avg_soil_moisture": round(sum(moisture_vals) / max(1, len(moisture_vals)), 1),
            "avg_temperature": round(sum(temp_vals) / max(1, len(temp_vals)), 1),
            "avg_humidity": round(sum(hum_vals) / max(1, len(hum_vals)), 1),
            "avg_soil_ph": round(sum(ph_vals) / max(1, len(ph_vals)), 2),
            "total_rainfall_mm": round(sum(rain_vals), 1),
            "crop_health_score": avg_health,
            "crop_health_status": overall_health_status,
            "water_consumption_l": round(total_water_used, 1),
            "water_saved_l": round(total_water_saved, 1),
            "active_irrigation_zones": active_irrig_count,
            "total_zones": len(zones),
            "irrigation_status": f"{active_irrig_count} / {len(zones)} Active" if active_irrig_count > 0 else "Standby (Auto)",
            "data_source_mode": "hybrid" if (has_live_hw and cfg and cfg.mode != "hardware_only") else (cfg.mode if cfg else "simulation"),
        },
        "zones": zone_cards,
        "trend_series": trend_series,
        "weekly_water": weekly_water,
        "alerts": [
            {
                "id": a.id,
                "zone_id": a.zone_id,
                "severity": a.severity,
                "category": a.category,
                "title": a.title,
                "message": a.message,
                "acknowledged": a.acknowledged,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in alerts
        ],
        "recommendations": recommendations,
        "simulation": {
            "mode": cfg.mode if cfg else "simulation",
            "scenario": cfg.scenario if cfg else "normal",
            "auto_tick_enabled": cfg.auto_tick_enabled if cfg else True,
            "tick_interval_sec": cfg.tick_interval_sec if cfg else 5,
            "mqtt": mqtt_bridge.status(),
        },
        "server_time": datetime.now(timezone.utc).isoformat(),
    }


# ---------------- API Endpoints ----------------

@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "AgriTwin API", "database": "connected"}


@app.get("/api/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    return _build_dashboard_payload(db)


@app.get("/api/crops")
def get_crops_catalog():
    return list_crop_catalog()


@app.get("/api/zones")
def list_zones(db: Session = Depends(get_db)):
    return _build_dashboard_payload(db)["zones"]


@app.patch("/api/zones/{zone_id}")
def update_zone(zone_id: str, payload: ZoneUpdate, db: Session = Depends(get_db)):
    zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(zone, field, value)
    db.commit()
    db.refresh(zone)
    return {"updated": True, "zone_id": zone.id}


@app.patch("/api/zones/{zone_id}/crop")
async def update_zone_crop(zone_id: str, payload: ZoneCropUpdate, db: Session = Depends(get_db)):
    zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    if payload.crop_type not in CROP_BY_NAME:
        raise HTTPException(status_code=400, detail=f"Unsupported crop '{payload.crop_type}'")

    spec = get_crop_spec(payload.crop_type)
    previous_crop = zone.crop_type
    zone.crop_type = spec["name"]
    zone.crop_category = spec["category"]
    zone.growing_duration = spec["growing_duration"]
    zone.expected_harvest_period = spec["expected_harvest_period"]
    zone.water_demand = spec["water_demand"]
    zone.moisture_min = spec["moisture_min"]
    zone.moisture_max = spec["moisture_max"]

    latest = (
        db.query(SensorReading)
        .filter(SensorReading.zone_id == zone.id)
        .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
        .first()
    )
    if latest:
        health = compute_crop_health(
            latest.soil_moisture,
            zone.moisture_min,
            zone.moisture_max,
            latest.temperature,
            latest.humidity,
            latest.soil_ph,
            zone.crop_type,
        )
        zone.camera_image = "/images/leaf-stressed.jpg" if health["score"] < 72.0 else "/images/leaf-healthy.jpg"

    now = datetime.now(timezone.utc)
    db.add(
        Alert(
            zone_id=zone.id,
            severity="info",
            category="crop_health",
            title=f"Crop Updated in {zone.name}",
            message=f"Changed crop from {previous_crop} to {zone.crop_type} ({zone.crop_category}, {zone.growing_duration}). Target moisture set to {zone.moisture_min:.0f}–{zone.moisture_max:.0f}%.",
            acknowledged=True,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(zone)

    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return {"updated": True, "zone_id": zone.id, "crop_type": zone.crop_type, "dashboard": dashboard}


@app.post("/api/zones/{zone_id}/irrigation")
async def toggle_zone_irrigation(zone_id: str, payload: IrrigationToggle, db: Session = Depends(get_db)):
    zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    now = datetime.now(timezone.utc)
    zone.irrigation_active = payload.active
    if payload.active:
        zone.last_irrigated_at = now
        vol = round(zone.target_flow_lpm * payload.duration_min, 1)
        action = "started"
    else:
        vol = 0.0
        action = "stopped"

    db.add(IrrigationLog(
        zone_id=zone.id,
        action=action,
        trigger=payload.trigger,
        duration_min=payload.duration_min if payload.active else 0.0,
        volume_liters=vol,
        timestamp=now,
    ))
    db.add(Alert(
        zone_id=zone.id,
        severity="info",
        category="irrigation",
        title=f"Irrigation {'Activated' if payload.active else 'Stopped'} — {zone.name}",
        message=f"Valve {'opened' if payload.active else 'closed'} via {payload.trigger.replace('_', ' ')}.",
        acknowledged=True,
        created_at=now,
    ))
    db.commit()

    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return {"zone_id": zone.id, "irrigation_active": zone.irrigation_active, "dashboard": dashboard}


@app.get("/api/irrigation/logs")
def get_irrigation_logs(db: Session = Depends(get_db), limit: int = Query(default=25, le=100)):
    logs = db.query(IrrigationLog).order_by(desc(IrrigationLog.timestamp)).limit(limit).all()
    return [
        {
            "id": l.id,
            "zone_id": l.zone_id,
            "action": l.action,
            "trigger": l.trigger,
            "duration_min": l.duration_min,
            "volume_liters": l.volume_liters,
            "timestamp": l.timestamp.isoformat() if l.timestamp else None,
        }
        for l in logs
    ]


@app.get("/api/sensors")
def get_sensors_overview(db: Session = Depends(get_db)):
    zones = db.query(FarmZone).order_by(FarmZone.id).all()
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    sensors = []
    for z in zones:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.zone_id == z.id)
            .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
            .first()
        )
        history = (
            db.query(SensorReading)
            .filter(SensorReading.zone_id == z.id)
            .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
            .limit(20)
            .all()
        )
        history_pts = [
            {
                "time": r.timestamp.strftime("%H:%M") if r.timestamp else "",
                "soil_moisture": r.soil_moisture,
                "temperature": r.temperature,
                "humidity": r.humidity,
                "soil_ph": r.soil_ph,
                "rainfall_mm": r.rainfall_mm,
            }
            for r in reversed(history)
        ]

        is_sim = latest.is_simulated if latest else True
        status_label = "Simulated" if is_sim else "Hardware Online"
        last_ts = latest.timestamp.isoformat() if (latest and latest.timestamp) else None

        sensors.append({
            "zone_id": z.id,
            "zone_name": z.name,
            "crop_type": z.crop_type,
            "esp32": {
                "node_id": z.esp32_node_id,
                "firmware": "AgriTwin-ESP32 v2.4.1",
                "connectivity": "Wi-Fi + MQTT / HTTP",
                "wifi_rssi": latest.wifi_rssi if latest else -62,
                "battery_v": latest.battery_v if latest else 4.0,
                "status": status_label,
                "is_simulated": is_sim,
                "last_updated": last_ts,
            },
            "readings": _serialize_reading(latest) if latest else None,
            "camera_image": z.camera_image,
            "history": history_pts,
        })

    return {
        "mode": cfg.mode if cfg else "simulation",
        "mqtt": mqtt_bridge.status(),
        "sensors": sensors,
    }


@app.get("/api/sensors/history")
def get_sensor_history(
    zone_id: Optional[str] = None,
    source: Optional[str] = None,
    limit: int = Query(default=60, le=300),
    db: Session = Depends(get_db),
):
    q = db.query(SensorReading)
    if zone_id and zone_id != "all":
        q = q.filter(SensorReading.zone_id == zone_id)
    if source and source != "all":
        q = q.filter(SensorReading.source == source)
    rows = q.order_by(desc(SensorReading.timestamp), desc(SensorReading.id)).limit(limit).all()
    return [_serialize_reading(r) for r in rows]


@app.get("/api/sensors/export")
def export_sensors_csv(zone_id: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(SensorReading)
    if zone_id and zone_id != "all":
        q = q.filter(SensorReading.zone_id == zone_id)
    rows = q.order_by(desc(SensorReading.timestamp)).limit(500).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "id", "timestamp", "zone_id", "node_id", "soil_moisture_pct",
        "temperature_c", "humidity_pct", "soil_ph", "rainfall_mm",
        "battery_v", "wifi_rssi", "is_simulated", "source",
    ])
    for r in rows:
        writer.writerow([
            r.id,
            r.timestamp.isoformat() if r.timestamp else "",
            r.zone_id,
            r.node_id,
            r.soil_moisture,
            r.temperature,
            r.humidity,
            r.soil_ph,
            r.rainfall_mm,
            r.battery_v,
            r.wifi_rssi,
            r.is_simulated,
            r.source,
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=agritwin_telemetry.csv"},
    )


@app.post("/api/iot/ingest")
async def ingest_esp32_telemetry(payload: Esp32IngestPayload, db: Session = Depends(get_db)):
    """Real hardware ingestion endpoint for ESP32 Wi-Fi HTTP POST or Gateway bridges."""
    zone = db.query(FarmZone).filter(FarmZone.id == payload.zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail=f"Unknown zone_id '{payload.zone_id}'")

    now = datetime.now(timezone.utc)
    reading = SensorReading(
        zone_id=zone.id,
        node_id=payload.node_id or zone.esp32_node_id,
        soil_moisture=payload.soil_moisture,
        temperature=payload.temperature,
        humidity=payload.humidity,
        soil_ph=payload.soil_ph,
        rainfall_mm=payload.rainfall_mm,
        battery_v=payload.battery_v,
        wifi_rssi=payload.wifi_rssi,
        is_simulated=False,
        source="http_esp32",
        timestamp=now,
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)

    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return {"accepted": True, "reading": _serialize_reading(reading)}


@app.post("/api/iot/mqtt/config")
def configure_mqtt(payload: MqttConfigPayload, db: Session = Depends(get_db)):
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    if cfg:
        cfg.mqtt_broker_host = payload.broker_host
        cfg.mqtt_broker_port = payload.broker_port
        cfg.mqtt_topic_prefix = payload.topic_prefix
        db.commit()
    status = mqtt_bridge.connect(payload.broker_host, payload.broker_port, payload.topic_prefix)
    return status


@app.get("/api/iot/esp32-firmware")
def get_esp32_firmware(zone_id: str = "zone-a", db: Session = Depends(get_db)):
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    prefix = cfg.mqtt_topic_prefix if cfg else "agritwin/farm1"
    broker = (cfg.mqtt_broker_host if cfg and cfg.mqtt_broker_host else "broker.hivemq.com")
    port = cfg.mqtt_broker_port if cfg else 1883

    sketch = f'''/*
 * AgriTwin Smart Agriculture — ESP32 Multi-Sensor Telemetry Firmware
 * Sensors: Capacitive Soil Moisture, DHT22 (Temp/Humidity), Analog Soil pH, Tipping-Bucket Rain
 * Transport: Wi-Fi + MQTT (primary) with FastAPI HTTP REST fallback
 */
#include <WiFi.h>
#include <PubSubClient.h>
#include <HTTPClient.h>
#include <DHT.h>

#define WIFI_SSID       "YOUR_FARM_WIFI_SSID"
#define WIFI_PASSWORD   "YOUR_FARM_WIFI_PASSWORD"
#define MQTT_BROKER     "{broker}"
#define MQTT_PORT       {port}
#define MQTT_TOPIC      "{prefix}/{zone_id}/telemetry"
#define API_INGEST_URL  "http://YOUR_SERVER_IP:8000/api/iot/ingest"

#define ZONE_ID         "{zone_id}"
#define NODE_ID         "ESP32-AGRI-01"
#define DHT_PIN         4
#define DHT_TYPE        DHT22
#define SOIL_ADC_PIN    34
#define PH_ADC_PIN      35
#define RAIN_IRQ_PIN    27

DHT dht(DHT_PIN, DHT_TYPE);
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
volatile unsigned long rainPulses = 0;

void IRAM_ATTR onRainPulse() {{ rainPulses++; }}

void setup() {{
  Serial.begin(115200);
  dht.begin();
  pinMode(RAIN_IRQ_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(RAIN_IRQ_PIN), onRainPulse, FALLING);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {{ delay(500); Serial.print("."); }}
  mqtt.setServer(MQTT_BROKER, MQTT_PORT);
}}

void loop() {{
  if (!mqtt.connected()) mqtt.connect(NODE_ID);
  mqtt.loop();

  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();
  int rawSoil = analogRead(SOIL_ADC_PIN);
  float moisture = constrain(map(rawSoil, 3200, 1250, 0, 100), 0, 100);
  float ph = 3.5 + (analogRead(PH_ADC_PIN) / 4095.0) * 7.0;
  float rainMm = rainPulses * 0.2794;
  rainPulses = 0;

  char json[256];
  snprintf(json, sizeof(json),
    "{{\\"zone_id\\":\\"%s\\",\\"node_id\\":\\"%s\\",\\"soil_moisture\\":%.1f,\\"temperature\\":%.1f,\\"humidity\\":%.1f,\\"soil_ph\\":%.2f,\\"rainfall_mm\\":%.2f,\\"wifi_rssi\\":%d}}",
    ZONE_ID, NODE_ID, moisture, temp, hum, ph, rainMm, WiFi.RSSI());

  if (!mqtt.publish(MQTT_TOPIC, json)) {{
    HTTPClient http;
    http.begin(API_INGEST_URL);
    http.addHeader("Content-Type", "application/json");
    http.POST(String(json));
    http.end();
  }}
  delay(10000);
}}'''
    return {
        "zone_id": zone_id,
        "mqtt_topic": f"{prefix}/{zone_id}/telemetry",
        "http_endpoint": "/api/iot/ingest",
        "sketch": sketch,
    }


@app.post("/api/simulation/config")
async def update_simulation_config(payload: SimulationUpdate, db: Session = Depends(get_db)):
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    if not cfg:
        raise HTTPException(status_code=404, detail="Config missing")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(cfg, field, value)
    db.commit()
    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return dashboard["simulation"]


@app.post("/api/simulation/tick")
async def trigger_simulation_tick(db: Session = Depends(get_db)):
    step_simulation(db, force=True)
    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return dashboard


@app.post("/api/simulation/inject")
async def inject_manual_condition(payload: ManualConditionInject, db: Session = Depends(get_db)):
    """Inject a custom simulated environmental condition into a specific zone for testing."""
    zone = db.query(FarmZone).filter(FarmZone.id == payload.zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    now = datetime.now(timezone.utc)
    reading = SensorReading(
        zone_id=zone.id,
        node_id=zone.esp32_node_id,
        soil_moisture=payload.soil_moisture,
        temperature=payload.temperature,
        humidity=payload.humidity,
        soil_ph=payload.soil_ph,
        rainfall_mm=payload.rainfall_mm,
        battery_v=4.02,
        wifi_rssi=-59,
        is_simulated=True,
        source="simulation_manual",
        timestamp=now,
    )
    db.add(reading)
    health = compute_crop_health(
        payload.soil_moisture, zone.moisture_min, zone.moisture_max,
        payload.temperature, payload.humidity, payload.soil_ph, zone.crop_type,
    )
    zone.camera_image = "/images/leaf-stressed.jpg" if health["score"] < 72.0 else "/images/leaf-healthy.jpg"
    db.commit()

    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return {"injected": True, "dashboard": dashboard}


@app.post("/api/simulation/reset")
async def reset_farm_data(db: Session = Depends(get_db)):
    db.query(SensorReading).delete()
    db.query(Alert).delete()
    db.query(IrrigationLog).delete()
    db.query(LeafInspection).delete()
    db.query(FarmZone).delete()
    db.commit()
    ensure_seed_data(db)
    dashboard = _build_dashboard_payload(db)
    await ws_manager.broadcast({"type": "telemetry_update", "data": dashboard})
    return dashboard


@app.get("/api/predictions/{zone_id}")
def get_soil_moisture_prediction(
    zone_id: str,
    horizon_hours: int = Query(default=24, ge=6, le=24),
    temp_offset_c: float = Query(default=0.0, ge=-10.0, le=15.0),
    expected_rainfall_mm: float = Query(default=0.0, ge=0.0, le=50.0),
    planned_irrigation_minutes: int = Query(default=0, ge=0, le=180),
    db: Session = Depends(get_db),
):
    zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    recent = (
        db.query(SensorReading)
        .filter(SensorReading.zone_id == zone_id)
        .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
        .limit(18)
        .all()
    )
    if not recent:
        raise HTTPException(status_code=400, detail="No sensor readings available for zone")

    latest = recent[0]
    forecast_data = moisture_model.forecast_zone(
        zone_name=zone.name,
        crop_type=zone.crop_type,
        area_acres=zone.area_acres,
        moisture_min=zone.moisture_min,
        moisture_max=zone.moisture_max,
        current_reading=_serialize_reading(latest),
        horizon_hours=horizon_hours,
        temp_offset_c=temp_offset_c,
        expected_rainfall_mm=expected_rainfall_mm,
        planned_irrigation_minutes=planned_irrigation_minutes,
    )

    historical_series = [
        {
            "label": r.timestamp.strftime("%H:%M") if r.timestamp else "",
            "timestamp": r.timestamp.isoformat() if r.timestamp else "",
            "actual_moisture": r.soil_moisture,
            "temperature": r.temperature,
            "humidity": r.humidity,
        }
        for r in reversed(recent)
    ]

    forecast_data["zone_id"] = zone.id
    forecast_data["moisture_min"] = zone.moisture_min
    forecast_data["moisture_max"] = zone.moisture_max
    forecast_data["historical"] = historical_series
    return forecast_data


@app.post("/api/predictions/retrain")
def retrain_prediction_model(db: Session = Depends(get_db)):
    rows = (
        db.query(SensorReading)
        .order_by(SensorReading.zone_id.asc(), SensorReading.timestamp.asc())
        .all()
    )
    zones = {z.id: z for z in db.query(FarmZone).all()}
    records = [
        {
            "zone_id": r.zone_id,
            "soil_moisture": r.soil_moisture,
            "temperature": r.temperature,
            "humidity": r.humidity,
            "rainfall_mm": r.rainfall_mm,
            "soil_ph": r.soil_ph,
            "irrigation_active": zones[r.zone_id].irrigation_active if r.zone_id in zones else False,
            "timestamp": r.timestamp or datetime.now(timezone.utc),
        }
        for r in rows
    ]
    return moisture_model.retrain_on_history(records)


@app.get("/api/leaf-inspections")
def list_leaf_inspections(db: Session = Depends(get_db)):
    rows = db.query(LeafInspection).order_by(desc(LeafInspection.inspected_at)).limit(20).all()
    return [
        {
            "id": row.id,
            "zone_id": row.zone_id,
            "image_url": row.image_url,
            "health_score": row.health_score,
            "diagnosis": row.diagnosis,
            "confidence": row.confidence,
            "notes": row.notes,
            "is_simulated": row.is_simulated,
            "inspected_at": row.inspected_at.isoformat() if row.inspected_at else None,
        }
        for row in rows
    ]


@app.post("/api/leaf-inspections/analyze")
async def analyze_leaf_capture(
    zone_id: str = Form(...),
    file: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
):
    zone = db.query(FarmZone).filter(FarmZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")

    latest = (
        db.query(SensorReading)
        .filter(SensorReading.zone_id == zone_id)
        .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
        .first()
    )
    m = latest.soil_moisture if latest else 50.0
    t = latest.temperature if latest else 26.0
    h = latest.humidity if latest else 60.0
    ph = latest.soil_ph if latest else 6.5
    health = compute_crop_health(m, zone.moisture_min, zone.moisture_max, t, h, ph, zone.crop_type)

    is_sim = file is None
    image_url = zone.camera_image
    if file is not None:
        raw = await file.read()
        # Lightweight heuristic based on filename/bytes + zone telemetry
        fname = (file.filename or "capture.jpg").lower()
        if "stress" in fname or "dry" in fname or "yellow" in fname:
            score = round(min(health["score"], 63.5), 1)
            diagnosis = "Leaf Chlorosis / Moisture Stress Detected"
            notes = f"Uploaded leaf capture ({len(raw) // 1024} KB) exhibits yellowing margin reflectance. Recommended soil moisture check."
        else:
            score = round(max(health["score"], 86.0), 1)
            diagnosis = "Healthy Chlorophyll Canopy"
            notes = f"Uploaded leaf capture ({len(raw) // 1024} KB) shows dense green foliage with no visible lesions."
        confidence = round(random.uniform(89.5, 96.8), 1)
    else:
        score = health["score"]
        if score >= 82.0:
            diagnosis = "Healthy Vigorous Canopy"
            notes = "ESP32-CAM snapshot confirms uniform chlorophyll levels and strong leaf turgor."
        elif score >= 62.0:
            diagnosis = "Early Water-Stress Chlorosis"
            notes = f"Mild edge yellowing correlated with {m:.1f}% soil moisture and {t:.1f}°C canopy temperature."
        else:
            diagnosis = "Severe Wilt & Nutrient Stress"
            notes = f"High stress index ({', '.join(health['stress_reasons']) or 'moisture deficit'}). Immediate action advised."
        confidence = round(random.uniform(88.0, 95.5), 1)

    record = LeafInspection(
        zone_id=zone.id,
        image_url=image_url,
        health_score=score,
        diagnosis=diagnosis,
        confidence=confidence,
        notes=notes,
        is_simulated=is_sim,
        inspected_at=datetime.now(timezone.utc),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "id": record.id,
        "zone_id": record.zone_id,
        "image_url": record.image_url,
        "health_score": record.health_score,
        "diagnosis": record.diagnosis,
        "confidence": record.confidence,
        "notes": record.notes,
        "is_simulated": record.is_simulated,
        "inspected_at": record.inspected_at.isoformat(),
    }


@app.post("/api/alerts/{alert_id}/acknowledge")
async def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.acknowledged = True
    db.commit()
    return {"acknowledged": True, "id": alert_id}


@app.websocket("/ws/telemetry")
async def websocket_telemetry(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        db = SessionLocal()
        try:
            await websocket.send_json({"type": "telemetry_update", "data": _build_dashboard_payload(db)})
        finally:
            db.close()
        while True:
            # Keep connection alive and allow client ping
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)
