from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

CROP_CATALOG: List[Dict[str, Any]] = [
    {
        "name": "Tomato",
        "category": "Fruiting Vegetable",
        "growing_duration": "70–85 days",
        "duration_days": 78,
        "moisture_min": 42.0,
        "moisture_max": 76.0,
        "optimal_temp_max": 33.0,
        "ph_min": 6.0,
        "ph_max": 6.8,
        "water_demand": "High",
    },
    {
        "name": "Potato",
        "category": "Root & Tuber",
        "growing_duration": "90–110 days",
        "duration_days": 100,
        "moisture_min": 44.0,
        "moisture_max": 74.0,
        "optimal_temp_max": 28.0,
        "ph_min": 5.2,
        "ph_max": 6.4,
        "water_demand": "Moderate-High",
    },
    {
        "name": "Onion",
        "category": "Bulb Vegetable",
        "growing_duration": "100–120 days",
        "duration_days": 110,
        "moisture_min": 38.0,
        "moisture_max": 66.0,
        "optimal_temp_max": 32.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "Moderate",
    },
    {
        "name": "Carrot",
        "category": "Root Vegetable",
        "growing_duration": "70–80 days",
        "duration_days": 75,
        "moisture_min": 40.0,
        "moisture_max": 70.0,
        "optimal_temp_max": 28.0,
        "ph_min": 6.0,
        "ph_max": 6.8,
        "water_demand": "Moderate",
    },
    {
        "name": "Cabbage",
        "category": "Cruciferous / Cole",
        "growing_duration": "75–95 days",
        "duration_days": 85,
        "moisture_min": 45.0,
        "moisture_max": 75.0,
        "optimal_temp_max": 27.0,
        "ph_min": 6.0,
        "ph_max": 7.2,
        "water_demand": "High",
    },
    {
        "name": "Cauliflower",
        "category": "Cruciferous / Cole",
        "growing_duration": "75–90 days",
        "duration_days": 82,
        "moisture_min": 46.0,
        "moisture_max": 76.0,
        "optimal_temp_max": 26.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "High",
    },
    {
        "name": "Brinjal",
        "category": "Fruiting Vegetable",
        "growing_duration": "65–85 days",
        "duration_days": 75,
        "moisture_min": 40.0,
        "moisture_max": 72.0,
        "optimal_temp_max": 35.0,
        "ph_min": 5.8,
        "ph_max": 6.8,
        "water_demand": "Moderate",
    },
    {
        "name": "Green Chilli",
        "category": "Spice / Fruiting",
        "growing_duration": "75–90 days",
        "duration_days": 82,
        "moisture_min": 38.0,
        "moisture_max": 68.0,
        "optimal_temp_max": 35.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "Moderate",
    },
    {
        "name": "Sweet Corn",
        "category": "Cereal / Sweet Grain",
        "growing_duration": "70–85 days",
        "duration_days": 78,
        "moisture_min": 38.0,
        "moisture_max": 72.0,
        "optimal_temp_max": 34.0,
        "ph_min": 5.8,
        "ph_max": 7.0,
        "water_demand": "Moderate-High",
    },
    {
        "name": "Soybean",
        "category": "Legume / Oilseed",
        "growing_duration": "85–105 days",
        "duration_days": 95,
        "moisture_min": 36.0,
        "moisture_max": 70.0,
        "optimal_temp_max": 33.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "Moderate",
    },
    {
        "name": "Bell Pepper",
        "category": "Fruiting Vegetable",
        "growing_duration": "65–80 days",
        "duration_days": 72,
        "moisture_min": 45.0,
        "moisture_max": 78.0,
        "optimal_temp_max": 31.0,
        "ph_min": 6.0,
        "ph_max": 6.8,
        "water_demand": "Moderate-High",
    },
    {
        "name": "Cucumber",
        "category": "Vine Cucurbit",
        "growing_duration": "55–70 days",
        "duration_days": 62,
        "moisture_min": 48.0,
        "moisture_max": 78.0,
        "optimal_temp_max": 32.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "High",
    },
    {
        "name": "Spinach",
        "category": "Leafy Green",
        "growing_duration": "40–50 days",
        "duration_days": 45,
        "moisture_min": 46.0,
        "moisture_max": 76.0,
        "optimal_temp_max": 25.0,
        "ph_min": 6.2,
        "ph_max": 7.4,
        "water_demand": "Moderate-High",
    },
    {
        "name": "Lettuce",
        "category": "Leafy Green",
        "growing_duration": "45–60 days",
        "duration_days": 52,
        "moisture_min": 48.0,
        "moisture_max": 78.0,
        "optimal_temp_max": 24.0,
        "ph_min": 6.0,
        "ph_max": 7.0,
        "water_demand": "High",
    },
    {
        "name": "Rice",
        "category": "Cereal / Paddy",
        "growing_duration": "110–130 days",
        "duration_days": 120,
        "moisture_min": 62.0,
        "moisture_max": 90.0,
        "optimal_temp_max": 35.0,
        "ph_min": 5.5,
        "ph_max": 6.8,
        "water_demand": "Very High",
    },
    {
        "name": "Wheat",
        "category": "Cereal Grain",
        "growing_duration": "110–130 days",
        "duration_days": 120,
        "moisture_min": 32.0,
        "moisture_max": 64.0,
        "optimal_temp_max": 30.0,
        "ph_min": 6.0,
        "ph_max": 7.2,
        "water_demand": "Low-Moderate",
    },
]

CROP_BY_NAME: Dict[str, Dict[str, Any]] = {c["name"]: c for c in CROP_CATALOG}


def compute_expected_harvest_period(duration_days: int) -> str:
    start = datetime.now(timezone.utc) + timedelta(days=max(10, duration_days - 7))
    end = datetime.now(timezone.utc) + timedelta(days=duration_days + 7)
    if start.month == end.month and start.year == end.year:
        return f"{start.strftime('%b %d')} – {end.strftime('%d, %Y')}"
    return f"{start.strftime('%b %d')} – {end.strftime('%b %d, %Y')}"


def get_crop_spec(crop_name: str) -> Dict[str, Any]:
    # Support legacy friendly aliases if already stored in DB
    aliases = {
        "Heirloom Tomatoes": "Tomato",
        "Soybeans": "Soybean",
        "Bell Peppers": "Bell Pepper",
    }
    canonical = aliases.get(crop_name, crop_name)
    spec = CROP_BY_NAME.get(canonical, CROP_BY_NAME["Tomato"]).copy()
    spec["expected_harvest_period"] = compute_expected_harvest_period(spec["duration_days"])
    return spec


def list_crop_catalog() -> List[Dict[str, Any]]:
    return [
        {
            **c,
            "expected_harvest_period": compute_expected_harvest_period(c["duration_days"]),
        }
        for c in CROP_CATALOG
    ]
