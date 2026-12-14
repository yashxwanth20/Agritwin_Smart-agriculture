from __future__ import annotations

import math
import random
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from sqlalchemy import desc
from sqlalchemy.orm import Session

from .database import (
    Alert,
    FarmZone,
    IrrigationLog,
    LeafInspection,
    SensorReading,
    SimulationConfig,
)
from .crops import get_crop_spec
from .ml_engine import compute_crop_health

DEFAULT_ZONES = [
    {
        "id": "zone-a",
        "name": "Zone A — North Ridge",
        "crop_type": "Sweet Corn",
        "area_acres": 14.5,
        "soil_type": "Silty Loam",
        "moisture_min": 38.0,
        "moisture_max": 72.0,
        "irrigation_active": False,
        "irrigation_mode": "auto",
        "target_flow_lpm": 58.0,
        "water_used_today_l": 1420.0,
        "water_saved_today_l": 480.0,
        "esp32_node_id": "ESP32-AGRI-01",
        "camera_image": "/images/leaf-healthy.jpg",
    },
    {
        "id": "zone-b",
        "name": "Zone B — East Drip Terrace",
        "crop_type": "Tomato",
        "area_acres": 8.2,
        "soil_type": "Sandy Loam",
        "moisture_min": 42.0,
        "moisture_max": 76.0,
        "irrigation_active": True,
        "irrigation_mode": "auto",
        "target_flow_lpm": 42.0,
        "water_used_today_l": 1860.0,
        "water_saved_today_l": 610.0,
        "esp32_node_id": "ESP32-AGRI-02",
        "camera_image": "/images/leaf-healthy.jpg",
    },
    {
        "id": "zone-c",
        "name": "Zone C — South Basin",
        "crop_type": "Soybean",
        "area_acres": 12.8,
        "soil_type": "Clay Loam",
        "moisture_min": 36.0,
        "moisture_max": 70.0,
        "irrigation_active": False,
        "irrigation_mode": "auto",
        "target_flow_lpm": 50.0,
        "water_used_today_l": 920.0,
        "water_saved_today_l": 540.0,
        "esp32_node_id": "ESP32-AGRI-03",
        "camera_image": "/images/leaf-stressed.jpg",
    },
    {
        "id": "zone-d",
        "name": "Zone D — West Polyhouse",
        "crop_type": "Bell Pepper",
        "area_acres": 7.0,
        "soil_type": "Peat Loam",
        "moisture_min": 45.0,
        "moisture_max": 78.0,
        "irrigation_active": False,
        "irrigation_mode": "scheduled",
        "target_flow_lpm": 34.0,
        "water_used_today_l": 1140.0,
        "water_saved_today_l": 390.0,
        "esp32_node_id": "ESP32-AGRI-04",
        "camera_image": "/images/leaf-healthy.jpg",
    },
]

# Initial moisture baselines so one zone starts slightly stressed for rich digital twin contrast
ZONE_BASELINE = {
    "zone-a": {"moisture": 54.2, "temp": 26.4, "hum": 61.0, "ph": 6.6},
    "zone-b": {"moisture": 44.8, "temp": 28.1, "hum": 56.0, "ph": 6.4},
    "zone-c": {"moisture": 31.5, "temp": 31.8, "hum": 44.0, "ph": 6.1},
    "zone-d": {"moisture": 61.4, "temp": 24.5, "hum": 68.0, "ph": 6.7},
}


def ensure_seed_data(db: Session) -> None:
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    if not cfg:
        cfg = SimulationConfig(
            id=1,
            mode="simulation",
            scenario="normal",
            auto_tick_enabled=True,
            tick_interval_sec=5,
            mqtt_broker_host="",
            mqtt_broker_port=1883,
            mqtt_topic_prefix="agritwin/farm1",
        )
        db.add(cfg)
        db.commit()

    if db.query(FarmZone).count() == 0:
        for z in DEFAULT_ZONES:
            spec = get_crop_spec(z["crop_type"])
            db.add(
                FarmZone(
                    **z,
                    crop_category=spec["category"],
                    growing_duration=spec["growing_duration"],
                    expected_harvest_period=spec["expected_harvest_period"],
                    water_demand=spec["water_demand"],
                    last_irrigated_at=datetime.now(timezone.utc) - timedelta(hours=3),
                )
            )
        db.commit()
    else:
        # Backfill crop metadata for existing DB rows migrated from earlier schema
        changed = False
        for z in db.query(FarmZone).all():
            spec = get_crop_spec(z.crop_type)
            if z.crop_type != spec["name"] or z.crop_category in ("Vegetable", ""):
                z.crop_type = spec["name"]
                z.crop_category = spec["category"]
                z.growing_duration = spec["growing_duration"]
                z.expected_harvest_period = spec["expected_harvest_period"]
                z.water_demand = spec["water_demand"]
                changed = True
        if changed:
            db.commit()

    if db.query(SensorReading).count() == 0:
        _seed_historical_readings(db)

    if db.query(Alert).count() == 0:
        _seed_initial_alerts(db)

    if db.query(IrrigationLog).count() == 0:
        _seed_irrigation_logs(db)

    if db.query(LeafInspection).count() == 0:
        _seed_leaf_inspections(db)


def _seed_historical_readings(db: Session) -> None:
    rng = random.Random(42)
    now = datetime.now(timezone.utc)
    zones = db.query(FarmZone).all()

    for zone in zones:
        base = ZONE_BASELINE.get(zone.id, {"moisture": 50.0, "temp": 26.0, "hum": 60.0, "ph": 6.5})
        m = base["moisture"] + 6.0
        ph = base["ph"]
        # Seed 48 hourly points going back 48 hours
        for hours_ago in range(48, -1, -1):
            ts = now - timedelta(hours=hours_ago)
            hour = ts.hour
            diurnal = math.sin((hour - 9) * math.pi / 12.0)
            temp = round(base["temp"] + 4.2 * diurnal + rng.uniform(-0.6, 0.6), 1)
            hum = round(max(24.0, min(92.0, base["hum"] - 10.5 * diurnal + rng.uniform(-2.0, 2.0))), 1)
            rain = round(rng.uniform(0.6, 3.8), 1) if (hours_ago in (34, 33, 18) and zone.id != "zone-d") else 0.0

            # Simulate moisture trajectory toward current baseline
            evap = 0.032 * max(0.0, temp - 12.0) * (1.1 - hum / 120.0)
            irrig_boost = 2.6 if (zone.id == "zone-b" and hours_ago <= 2) or (hours_ago in (26, 25)) else 0.0
            m = max(18.0, min(86.0, m - evap + rain * 1.4 + irrig_boost + rng.uniform(-0.35, 0.35)))
            if hours_ago == 0:
                m = base["moisture"]
            ph = round(max(4.8, min(8.2, ph + rng.uniform(-0.02, 0.02))), 2)

            db.add(
                SensorReading(
                    zone_id=zone.id,
                    node_id=zone.esp32_node_id,
                    soil_moisture=round(m, 1),
                    temperature=temp,
                    humidity=hum,
                    soil_ph=ph,
                    rainfall_mm=rain,
                    battery_v=round(3.85 + rng.uniform(0.0, 0.28), 2),
                    wifi_rssi=rng.randint(-72, -52),
                    is_simulated=True,
                    source="simulation",
                    timestamp=ts,
                )
            )
    db.commit()


def _seed_initial_alerts(db: Session) -> None:
    now = datetime.now(timezone.utc)
    alerts = [
        Alert(
            zone_id="zone-c",
            severity="critical",
            category="moisture",
            title="Low Soil Moisture in Zone C — South Basin",
            message="Soybeans plot dropped to 31.5% VWC (below 36.0% threshold). AI recommends 25-minute irrigation cycle.",
            acknowledged=False,
            created_at=now - timedelta(minutes=18),
        ),
        Alert(
            zone_id="zone-b",
            severity="info",
            category="irrigation",
            title="Auto-Irrigation Active in Zone B",
            message="Drip terrace valve opened automatically after afternoon evapotranspiration peak.",
            acknowledged=False,
            created_at=now - timedelta(minutes=42),
        ),
        Alert(
            zone_id="zone-c",
            severity="warning",
            category="crop_health",
            title="ESP32-CAM Detected Mild Leaf Chlorosis",
            message="South Basin camera frame shows early marginal yellowing consistent with moisture deficit.",
            acknowledged=False,
            created_at=now - timedelta(hours=2),
        ),
    ]
    db.add_all(alerts)
    db.commit()


def _seed_irrigation_logs(db: Session) -> None:
    now = datetime.now(timezone.utc)
    logs = [
        IrrigationLog(
            zone_id="zone-b",
            action="started",
            trigger="ai_recommendation",
            duration_min=30.0,
            volume_liters=1260.0,
            timestamp=now - timedelta(minutes=42),
        ),
        IrrigationLog(
            zone_id="zone-a",
            action="completed",
            trigger="scheduled",
            duration_min=24.0,
            volume_liters=1420.0,
            timestamp=now - timedelta(hours=5),
        ),
        IrrigationLog(
            zone_id="zone-d",
            action="completed",
            trigger="auto_threshold",
            duration_min=33.0,
            volume_liters=1140.0,
            timestamp=now - timedelta(hours=7),
        ),
    ]
    db.add_all(logs)
    db.commit()


def _seed_leaf_inspections(db: Session) -> None:
    now = datetime.now(timezone.utc)
    inspections = [
        LeafInspection(
            zone_id="zone-a",
            image_url="/images/leaf-healthy.jpg",
            health_score=94.2,
            diagnosis="Healthy Vigorous Canopy",
            confidence=96.4,
            notes="Uniform chlorophyll density, zero fungal lesions or pest spotting detected by ESP32-CAM frame.",
            is_simulated=True,
            inspected_at=now - timedelta(minutes=25),
        ),
        LeafInspection(
            zone_id="zone-c",
            image_url="/images/leaf-stressed.jpg",
            health_score=64.5,
            diagnosis="Early Water-Stress Chlorosis",
            confidence=91.8,
            notes="Marginal yellowing and slight turgor curl detected; correlates with 31.5% soil moisture in South Basin.",
            is_simulated=True,
            inspected_at=now - timedelta(hours=1),
        ),
    ]
    db.add_all(inspections)
    db.commit()


def step_simulation(db: Session, force: bool = False) -> List[SensorReading]:
    """Advance simulated sensor telemetry by one realistic tick across all zones."""
    cfg = db.query(SimulationConfig).filter(SimulationConfig.id == 1).first()
    if not cfg:
        return []
    if not force and (cfg.mode == "hardware_only" or not cfg.auto_tick_enabled):
        return []

    rng = random.Random()
    now = datetime.now(timezone.utc)
    zones = db.query(FarmZone).all()
    new_readings: List[SensorReading] = []

    scenario = cfg.scenario
    for zone in zones:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.zone_id == zone.id)
            .order_by(desc(SensorReading.timestamp), desc(SensorReading.id))
            .first()
        )
        prev_m = latest.soil_moisture if latest else 50.0
        prev_t = latest.temperature if latest else 26.0
        prev_h = latest.humidity if latest else 60.0
        prev_ph = latest.soil_ph if latest else 6.5

        # Scenario modifiers
        target_temp_shift = 0.0
        rain = 0.0
        ph_shift = 0.0
        if scenario == "drought_heatwave":
            target_temp_shift = 0.45
            evap_mult = 2.2
        elif scenario == "monsoon_rain":
            target_temp_shift = -0.35
            rain = round(rng.uniform(2.5, 7.5), 1)
            evap_mult = 0.4
        elif scenario == "acidic_soil":
            ph_shift = -0.06
            evap_mult = 1.0
        else:
            evap_mult = 1.0

        # Smooth diurnal temperature + noise
        diurnal = math.sin((now.hour - 9) * math.pi / 12.0)
        base_t = ZONE_BASELINE.get(zone.id, {}).get("temp", 26.0) + 3.2 * diurnal
        if scenario == "drought_heatwave":
            base_t += 8.5
        elif scenario == "monsoon_rain":
            base_t -= 3.5

        temp = round(max(10.0, min(44.0, prev_t * 0.72 + base_t * 0.28 + target_temp_shift + rng.uniform(-0.35, 0.35))), 1)

        base_h = ZONE_BASELINE.get(zone.id, {}).get("hum", 60.0) - 8.5 * diurnal
        if scenario == "drought_heatwave":
            base_h -= 18.0
        elif scenario == "monsoon_rain":
            base_h += 22.0
        humidity = round(max(18.0, min(96.0, prev_h * 0.75 + base_h * 0.25 + rng.uniform(-1.2, 1.2))), 1)

        # Soil moisture physics
        evap_loss = 0.14 * evap_mult * max(0.3, (temp - 12.0) / 16.0) * (1.15 - humidity / 125.0)
        irrig_gain = 1.65 if zone.irrigation_active else 0.0
        rain_gain = rain * 0.65
        soil_moisture = round(max(12.0, min(92.0, prev_m - evap_loss + irrig_gain + rain_gain + rng.uniform(-0.22, 0.22))), 1)

        # Soil pH drift
        target_ph = 5.1 if scenario == "acidic_soil" else ZONE_BASELINE.get(zone.id, {}).get("ph", 6.5)
        soil_ph = round(max(4.5, min(8.3, prev_ph * 0.9 + target_ph * 0.1 + ph_shift + rng.uniform(-0.03, 0.03))), 2)

        # Auto-irrigation control if zone mode is 'auto'
        if zone.irrigation_mode == "auto":
            if not zone.irrigation_active and soil_moisture < zone.moisture_min:
                zone.irrigation_active = True
                zone.last_irrigated_at = now
                db.add(IrrigationLog(zone_id=zone.id, action="started", trigger="auto_threshold", duration_min=0.0, volume_liters=0.0, timestamp=now))
                db.add(Alert(
                    zone_id=zone.id,
                    severity="info",
                    category="irrigation",
                    title=f"Auto-Irrigation Triggered in {zone.name}",
                    message=f"Moisture reached {soil_moisture}% (< {zone.moisture_min}%). Valve opened automatically.",
                    created_at=now,
                ))
            elif zone.irrigation_active and soil_moisture >= min(zone.moisture_max - 4.0, zone.moisture_min + 18.0):
                zone.irrigation_active = False
                db.add(IrrigationLog(zone_id=zone.id, action="stopped", trigger="auto_threshold", duration_min=15.0, volume_liters=round(zone.target_flow_lpm * 15.0, 1), timestamp=now))

        # Update daily water metrics
        if zone.irrigation_active:
            zone.water_used_today_l = round(zone.water_used_today_l + zone.target_flow_lpm * (cfg.tick_interval_sec / 60.0), 1)
        else:
            zone.water_saved_today_l = round(zone.water_saved_today_l + 1.2, 1)

        # Update camera image based on crop health
        health = compute_crop_health(soil_moisture, zone.moisture_min, zone.moisture_max, temp, humidity, soil_ph, zone.crop_type)
        zone.camera_image = "/images/leaf-stressed.jpg" if health["score"] < 72.0 else "/images/leaf-healthy.jpg"

        reading = SensorReading(
            zone_id=zone.id,
            node_id=zone.esp32_node_id,
            soil_moisture=soil_moisture,
            temperature=temp,
            humidity=humidity,
            soil_ph=soil_ph,
            rainfall_mm=rain,
            battery_v=round(max(3.45, min(4.2, (latest.battery_v if latest else 4.0) + rng.uniform(-0.02, 0.02))), 2),
            wifi_rssi=rng.randint(-71, -50),
            is_simulated=True,
            source="simulation",
            timestamp=now,
        )
        db.add(reading)
        new_readings.append(reading)

        # Generate alert if critical threshold breached and no recent unack alert of same category
        _maybe_create_alert(db, zone, soil_moisture, temp, soil_ph, now)

    db.commit()
    return new_readings


def _maybe_create_alert(
    db: Session,
    zone: FarmZone,
    soil_moisture: float,
    temp: float,
    soil_ph: float,
    now: datetime,
) -> None:
    recent_cutoff = now - timedelta(minutes=10)
    if soil_moisture < zone.moisture_min - 3.0:
        exists = (
            db.query(Alert)
            .filter(Alert.zone_id == zone.id, Alert.category == "moisture", Alert.acknowledged == False, Alert.created_at >= recent_cutoff)
            .first()
        )
        if not exists:
            db.add(Alert(
                zone_id=zone.id,
                severity="critical",
                category="moisture",
                title=f"Critical Moisture Deficit — {zone.name}",
                message=f"Soil moisture at {soil_moisture}% (min {zone.moisture_min}%). Immediate irrigation required for {zone.crop_type}.",
                created_at=now,
            ))

    if temp > 36.0:
        exists = (
            db.query(Alert)
            .filter(Alert.zone_id == zone.id, Alert.category == "temperature", Alert.acknowledged == False, Alert.created_at >= recent_cutoff)
            .first()
        )
        if not exists:
            db.add(Alert(
                zone_id=zone.id,
                severity="warning",
                category="temperature",
                title=f"Heat Stress Alert — {zone.name}",
                message=f"Canopy air temperature reached {temp}°C. Consider shade or evaporative misting.",
                created_at=now,
            ))

    if soil_ph < 5.5 or soil_ph > 7.6:
        exists = (
            db.query(Alert)
            .filter(Alert.zone_id == zone.id, Alert.category == "ph", Alert.acknowledged == False, Alert.created_at >= recent_cutoff)
            .first()
        )
        if not exists:
            db.add(Alert(
                zone_id=zone.id,
                severity="warning",
                category="ph",
                title=f"Soil pH Imbalance — {zone.name}",
                message=f"Soil pH measured at {soil_ph} (optimal 5.8–7.2). Nutrient uptake may be reduced.",
                created_at=now,
            ))
