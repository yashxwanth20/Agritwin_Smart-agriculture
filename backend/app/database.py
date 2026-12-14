import os
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./agritwin.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class FarmZone(Base):
    __tablename__ = "farm_zones"

    id = Column(String(32), primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    crop_type = Column(String(80), nullable=False)
    crop_category = Column(String(80), nullable=False, default="Vegetable")
    growing_duration = Column(String(48), nullable=False, default="70–85 days")
    expected_harvest_period = Column(String(80), nullable=False, default="Feb – Mar")
    water_demand = Column(String(32), nullable=False, default="Moderate")
    area_acres = Column(Float, nullable=False, default=10.0)
    soil_type = Column(String(64), nullable=False, default="Loamy")
    moisture_min = Column(Float, nullable=False, default=35.0)
    moisture_max = Column(Float, nullable=False, default=75.0)
    irrigation_active = Column(Boolean, nullable=False, default=False)
    irrigation_mode = Column(String(32), nullable=False, default="auto")
    target_flow_lpm = Column(Float, nullable=False, default=45.0)
    water_used_today_l = Column(Float, nullable=False, default=0.0)
    water_saved_today_l = Column(Float, nullable=False, default=0.0)
    esp32_node_id = Column(String(64), nullable=False)
    camera_image = Column(String(255), nullable=False, default="/images/leaf-healthy.jpg")
    last_irrigated_at = Column(DateTime(timezone=True), nullable=True)

    readings = relationship("SensorReading", back_populates="zone", cascade="all, delete-orphan")


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    zone_id = Column(String(32), ForeignKey("farm_zones.id"), nullable=False, index=True)
    node_id = Column(String(64), nullable=False)
    soil_moisture = Column(Float, nullable=False)
    temperature = Column(Float, nullable=False)
    humidity = Column(Float, nullable=False)
    soil_ph = Column(Float, nullable=False)
    rainfall_mm = Column(Float, nullable=False, default=0.0)
    battery_v = Column(Float, nullable=False, default=3.95)
    wifi_rssi = Column(Integer, nullable=False, default=-62)
    is_simulated = Column(Boolean, nullable=False, default=True)
    source = Column(String(32), nullable=False, default="simulation")
    timestamp = Column(DateTime(timezone=True), default=utcnow, index=True)

    zone = relationship("FarmZone", back_populates="readings")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    zone_id = Column(String(32), ForeignKey("farm_zones.id"), nullable=True)
    severity = Column(String(24), nullable=False, default="warning")
    category = Column(String(48), nullable=False, default="moisture")
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    acknowledged = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True)


class IrrigationLog(Base):
    __tablename__ = "irrigation_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    zone_id = Column(String(32), ForeignKey("farm_zones.id"), nullable=False)
    action = Column(String(32), nullable=False)
    trigger = Column(String(48), nullable=False, default="manual")
    duration_min = Column(Float, nullable=False, default=0.0)
    volume_liters = Column(Float, nullable=False, default=0.0)
    timestamp = Column(DateTime(timezone=True), default=utcnow, index=True)


class LeafInspection(Base):
    __tablename__ = "leaf_inspections"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    zone_id = Column(String(32), ForeignKey("farm_zones.id"), nullable=False)
    image_url = Column(String(512), nullable=False)
    health_score = Column(Float, nullable=False)
    diagnosis = Column(String(120), nullable=False)
    confidence = Column(Float, nullable=False)
    notes = Column(Text, nullable=False)
    is_simulated = Column(Boolean, nullable=False, default=True)
    inspected_at = Column(DateTime(timezone=True), default=utcnow)


class SimulationConfig(Base):
    __tablename__ = "simulation_config"

    id = Column(Integer, primary_key=True, default=1)
    mode = Column(String(32), nullable=False, default="simulation")
    scenario = Column(String(48), nullable=False, default="normal")
    auto_tick_enabled = Column(Boolean, nullable=False, default=True)
    tick_interval_sec = Column(Integer, nullable=False, default=5)
    mqtt_broker_host = Column(String(128), nullable=False, default="")
    mqtt_broker_port = Column(Integer, nullable=False, default=1883)
    mqtt_topic_prefix = Column(String(128), nullable=False, default="agritwin/farm1")


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
    # Safe additive column migration for existing SQLite/Postgres databases
    inspector = inspect(engine)
    if "farm_zones" in inspector.get_table_names():
        existing_cols = {c["name"] for c in inspector.get_columns("farm_zones")}
        migrations = [
            ("crop_category", "VARCHAR(80) NOT NULL DEFAULT 'Vegetable'"),
            ("growing_duration", "VARCHAR(48) NOT NULL DEFAULT '70-85 days'"),
            ("expected_harvest_period", "VARCHAR(80) NOT NULL DEFAULT 'Feb - Mar'"),
            ("water_demand", "VARCHAR(32) NOT NULL DEFAULT 'Moderate'"),
        ]
        with engine.begin() as conn:
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE farm_zones ADD COLUMN {col_name} {col_def}"))


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
