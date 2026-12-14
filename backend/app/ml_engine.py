from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np


@dataclass
class _TreeNode:
    feature_idx: Optional[int] = None
    threshold: Optional[float] = None
    left: Optional["_TreeNode"] = None
    right: Optional["_TreeNode"] = None
    value: Optional[float] = None


class NumpyDecisionTreeRegressor:
    """Lightweight CART decision tree regressor implemented in pure NumPy."""

    def __init__(self, max_depth: int = 6, min_samples_split: int = 8, max_features: Optional[int] = None, rng: Optional[np.random.Generator] = None):
        self.max_depth = max_depth
        self.min_samples_split = min_samples_split
        self.max_features = max_features
        self.rng = rng or np.random.default_rng(42)
        self.root: Optional[_TreeNode] = None
        self.feature_importances_: Optional[np.ndarray] = None

    def fit(self, X: np.ndarray, y: np.ndarray) -> "NumpyDecisionTreeRegressor":
        n_features = X.shape[1]
        self.feature_importances_ = np.zeros(n_features, dtype=float)
        self.root = self._build_tree(X, y, depth=0)
        total = float(self.feature_importances_.sum())
        if total > 0:
            self.feature_importances_ /= total
        return self

    def _build_tree(self, X: np.ndarray, y: np.ndarray, depth: int) -> _TreeNode:
        n_samples, n_features = X.shape
        if (
            depth >= self.max_depth
            or n_samples < self.min_samples_split
            or float(np.var(y)) < 1e-6
        ):
            return _TreeNode(value=float(np.mean(y)))

        k = self.max_features or max(1, int(math.sqrt(n_features)))
        feat_indices = self.rng.choice(n_features, size=min(k, n_features), replace=False)

        best_gain = 0.0
        best_feat = None
        best_thresh = None
        parent_var = float(np.var(y)) * n_samples

        for feat in feat_indices:
            col = X[:, feat]
            unique_vals = np.unique(col)
            if len(unique_vals) <= 1:
                continue
            # Sample candidate thresholds for speed
            if len(unique_vals) > 16:
                thresholds = np.quantile(col, np.linspace(0.08, 0.92, 12))
            else:
                thresholds = (unique_vals[:-1] + unique_vals[1:]) / 2.0

            for thresh in thresholds:
                left_mask = col <= thresh
                n_left = int(np.sum(left_mask))
                n_right = n_samples - n_left
                if n_left < 2 or n_right < 2:
                    continue
                y_left = y[left_mask]
                y_right = y[~left_mask]
                gain = parent_var - (
                    float(np.var(y_left)) * n_left + float(np.var(y_right)) * n_right
                )
                if gain > best_gain:
                    best_gain = gain
                    best_feat = int(feat)
                    best_thresh = float(thresh)

        if best_feat is None or best_thresh is None:
            return _TreeNode(value=float(np.mean(y)))

        self.feature_importances_[best_feat] += best_gain
        left_mask = X[:, best_feat] <= best_thresh
        return _TreeNode(
            feature_idx=best_feat,
            threshold=best_thresh,
            left=self._build_tree(X[left_mask], y[left_mask], depth + 1),
            right=self._build_tree(X[~left_mask], y[~left_mask], depth + 1),
        )

    def _predict_row(self, node: _TreeNode, row: np.ndarray) -> float:
        while node.value is None:
            if row[node.feature_idx] <= node.threshold:  # type: ignore[index]
                node = node.left  # type: ignore[assignment]
            else:
                node = node.right  # type: ignore[assignment]
        return node.value

    def predict(self, X: np.ndarray) -> np.ndarray:
        assert self.root is not None
        return np.array([self._predict_row(self.root, row) for row in X], dtype=float)


class RandomForestMoistureModel:
    """
    Random Forest Regressor predicting 1-hour soil moisture delta (% VWC change per hour).
    Features:
      0: current_moisture (%)
      1: temperature (C)
      2: humidity (%)
      3: rainfall_mm (mm/hr)
      4: irrigation_active (0 or 1)
      5: soil_ph
      6: solar_factor (0..1 based on hour of day)
    """

    FEATURE_NAMES = [
        "Current Soil Moisture",
        "Air Temperature",
        "Air Humidity",
        "Rainfall Rate",
        "Irrigation Valve State",
        "Soil pH",
        "Solar Evapotranspiration Cycle",
    ]

    def __init__(self, n_trees: int = 24, max_depth: int = 6, seed: int = 42):
        self.n_trees = n_trees
        self.max_depth = max_depth
        self.seed = seed
        self.trees: List[NumpyDecisionTreeRegressor] = []
        self.model_status: str = "baseline_pretrained"
        self.trained_at: str = datetime.now(timezone.utc).isoformat()
        self.training_samples: int = 0
        self.metrics: Dict[str, float] = {"mae": 0.42, "rmse": 0.58, "r2": 0.91}
        self.feature_importances: Dict[str, float] = {}
        self._fit_baseline()

    @staticmethod
    def _solar_factor(hour: int) -> float:
        # Peak evapotranspiration around 13:00-14:00, low overnight
        return max(0.05, 0.5 * (1.0 + math.sin((hour - 8) * math.pi / 12.0)))

    def _fit_baseline(self) -> None:
        rng = np.random.default_rng(self.seed)
        n = 900
        moisture = rng.uniform(18.0, 82.0, n)
        temp = rng.uniform(14.0, 41.0, n)
        humidity = rng.uniform(25.0, 92.0, n)
        rainfall = np.where(rng.random(n) < 0.18, rng.exponential(3.2, n), 0.0)
        irrigation = (rng.random(n) < 0.22).astype(float)
        ph = rng.uniform(5.2, 7.8, n)
        hours = rng.integers(0, 24, n)
        solar = np.array([self._solar_factor(int(h)) for h in hours])

        # Agronomic evapotranspiration + infiltration target (1h delta in % VWC)
        evap_loss = (
            0.035 * np.maximum(0.0, temp - 12.0)
            * (1.15 - humidity / 115.0)
            * (0.45 + 0.85 * solar)
            * (0.6 + moisture / 90.0)
        )
        rain_gain = 1.65 * np.minimum(rainfall, 12.0) * (1.0 - moisture / 110.0)
        irrig_gain = irrigation * 3.4 * (1.0 - moisture / 105.0)
        noise = rng.normal(0.0, 0.18, n)
        delta_y = rain_gain + irrig_gain - evap_loss + noise

        X = np.column_stack([moisture, temp, humidity, rainfall, irrigation, ph, solar])
        self._train_forest(X, delta_y, status="baseline_pretrained")

    def _train_forest(self, X: np.ndarray, y: np.ndarray, status: str) -> None:
        rng = np.random.default_rng(self.seed)
        n = len(X)
        # 80/20 split for honest validation metrics
        perm = rng.permutation(n)
        split = max(10, int(0.8 * n))
        train_idx, val_idx = perm[:split], perm[split:]
        X_train, y_train = X[train_idx], y[train_idx]
        X_val, y_val = X[val_idx], y[val_idx]

        trees: List[NumpyDecisionTreeRegressor] = []
        imp_accum = np.zeros(X.shape[1], dtype=float)
        for i in range(self.n_trees):
            boot_idx = rng.integers(0, len(X_train), size=len(X_train))
            tree = NumpyDecisionTreeRegressor(
                max_depth=self.max_depth,
                min_samples_split=6,
                max_features=4,
                rng=np.random.default_rng(self.seed + i + 1),
            )
            tree.fit(X_train[boot_idx], y_train[boot_idx])
            trees.append(tree)
            if tree.feature_importances_ is not None:
                imp_accum += tree.feature_importances_

        self.trees = trees
        self.model_status = status
        self.trained_at = datetime.now(timezone.utc).isoformat()
        self.training_samples = n

        imp_sum = float(imp_accum.sum())
        if imp_sum > 0:
            imp_norm = imp_accum / imp_sum
        else:
            imp_norm = np.ones(X.shape[1]) / X.shape[1]
        self.feature_importances = {
            name: round(float(val) * 100.0, 1)
            for name, val in zip(self.FEATURE_NAMES, imp_norm)
        }

        if len(X_val) > 2:
            preds = np.mean([t.predict(X_val) for t in self.trees], axis=0)
            err = y_val - preds
            mae = float(np.mean(np.abs(err)))
            rmse = float(np.sqrt(np.mean(err ** 2)))
            ss_res = float(np.sum(err ** 2))
            ss_tot = float(np.sum((y_val - np.mean(y_val)) ** 2)) + 1e-8
            r2 = max(0.0, min(0.99, 1.0 - ss_res / ss_tot))
            self.metrics = {
                "mae": round(mae, 3),
                "rmse": round(rmse, 3),
                "r2": round(r2, 3),
            }

    def retrain_on_history(self, records: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Retrain the Random Forest using actual stored historical telemetry transitions."""
        if len(records) < 24:
            return {
                "retrained": False,
                "reason": "Need at least 24 sequential telemetry records to retrain.",
                "model_status": self.model_status,
            }

        X_rows = []
        y_rows = []
        # Records are expected sorted by zone_id, timestamp asc
        for i in range(len(records) - 1):
            cur = records[i]
            nxt = records[i + 1]
            if cur["zone_id"] != nxt["zone_id"]:
                continue
            dt_hours = max(0.1, (nxt["timestamp"] - cur["timestamp"]).total_seconds() / 3600.0)
            if dt_hours > 3.0:
                continue
            delta_per_hour = (nxt["soil_moisture"] - cur["soil_moisture"]) / dt_hours
            delta_per_hour = max(-8.0, min(12.0, delta_per_hour))
            hour = cur["timestamp"].hour
            X_rows.append([
                cur["soil_moisture"],
                cur["temperature"],
                cur["humidity"],
                cur["rainfall_mm"],
                1.0 if cur.get("irrigation_active") else 0.0,
                cur["soil_ph"],
                self._solar_factor(hour),
            ])
            y_rows.append(delta_per_hour)

        if len(X_rows) < 20:
            return {
                "retrained": False,
                "reason": "Insufficient consecutive zone intervals to fit model.",
                "model_status": self.model_status,
            }

        X_arr = np.array(X_rows, dtype=float)
        y_arr = np.array(y_rows, dtype=float)
        self._train_forest(X_arr, y_arr, status="custom_retrained")
        return {
            "retrained": True,
            "model_status": self.model_status,
            "training_samples": self.training_samples,
            "metrics": self.metrics,
            "trained_at": self.trained_at,
        }

    def predict_step(self, features: List[float]) -> Tuple[float, float]:
        row = np.array([features], dtype=float)
        tree_preds = np.array([float(t.predict(row)[0]) for t in self.trees], dtype=float)
        mean_delta = float(np.mean(tree_preds))
        std_delta = float(np.std(tree_preds))
        return mean_delta, std_delta

    def forecast_zone(
        self,
        zone_name: str,
        crop_type: str,
        area_acres: float,
        moisture_min: float,
        moisture_max: float,
        current_reading: Dict[str, Any],
        horizon_hours: int = 24,
        temp_offset_c: float = 0.0,
        expected_rainfall_mm: float = 0.0,
        planned_irrigation_minutes: int = 0,
    ) -> Dict[str, Any]:
        horizon_hours = max(6, min(24, int(horizon_hours)))
        now = datetime.now(timezone.utc)
        m_cur = float(current_reading["soil_moisture"])
        m_low = m_cur
        m_high = m_cur
        base_temp = float(current_reading["temperature"])
        base_hum = float(current_reading["humidity"])
        soil_ph = float(current_reading["soil_ph"])

        forecast_points: List[Dict[str, Any]] = []
        hours_until_threshold: Optional[int] = None
        min_predicted = m_cur

        irrig_hours = planned_irrigation_minutes / 60.0

        for h in range(1, horizon_hours + 1):
            ts = now + timedelta(hours=h)
            hour_of_day = ts.hour
            # Diurnal temperature & humidity wave
            diurnal = math.sin((hour_of_day - 9) * math.pi / 12.0)
            sim_temp = base_temp + temp_offset_c + 3.8 * diurnal
            sim_hum = max(20.0, min(95.0, base_hum - 11.0 * diurnal + (8.0 if expected_rainfall_mm > 0 else 0.0)))
            sim_rain = expected_rainfall_mm / max(1, min(6, horizon_hours)) if h <= 6 else 0.0
            irrig_flag = 1.0 if (h - 1) < irrig_hours else 0.0
            solar = self._solar_factor(hour_of_day)

            mean_delta, std_delta = self.predict_step([
                m_cur, sim_temp, sim_hum, sim_rain, irrig_flag, soil_ph, solar
            ])

            # Soft saturation bounds between 8% and 95%
            m_cur = max(8.0, min(95.0, m_cur + mean_delta))
            step_unc = max(0.35, std_delta * 1.35)
            m_low = max(5.0, min(m_cur, m_low + mean_delta - step_unc * 0.55))
            m_high = min(98.0, max(m_cur, m_high + mean_delta + step_unc * 0.55))

            if m_cur < min_predicted:
                min_predicted = m_cur
            if hours_until_threshold is None and m_cur < moisture_min:
                hours_until_threshold = h

            confidence = max(68.0, min(97.0, 96.0 - h * 0.9 - std_delta * 4.5))
            forecast_points.append({
                "hour_offset": h,
                "timestamp": ts.isoformat(),
                "label": f"+{h}h",
                "predicted_moisture": round(m_cur, 1),
                "confidence_low": round(m_low, 1),
                "confidence_high": round(m_high, 1),
                "confidence_pct": round(confidence, 1),
                "projected_temp": round(sim_temp, 1),
                "projected_humidity": round(sim_hum, 1),
            })

        # Compute water requirement if moisture dips below optimal midpoint
        optimal_target = (moisture_min + moisture_max) / 2.0
        deficit_pct = max(0.0, optimal_target - min_predicted)
        # ~320 L per acre per 1% soil moisture recovery in root zone
        water_required_liters = round(deficit_pct * area_acres * 320.0)

        if hours_until_threshold is not None and hours_until_threshold <= 6:
            urgency = "critical"
            recommendation = (
                f"Immediate irrigation advised for {zone_name} ({crop_type}). "
                f"Moisture is projected to breach the {moisture_min:.0f}% threshold within {hours_until_threshold}h. "
                f"Apply ~{water_required_liters:,} L ({max(20, int(water_required_liters / 250))} min cycle)."
            )
        elif hours_until_threshold is not None:
            urgency = "warning"
            recommendation = (
                f"Schedule irrigation in {max(1, hours_until_threshold - 2)}h for {zone_name}. "
                f"Predicted drop below {moisture_min:.0f}% at +{hours_until_threshold}h; "
                f"estimated demand {water_required_liters:,} L."
            )
        elif m_cur > moisture_max:
            urgency = "info"
            recommendation = (
                f"Hold irrigation for {zone_name}. Soil moisture remains elevated ({m_cur:.1f}%); "
                f"natural drainage will conserve water."
            )
        else:
            urgency = "optimal"
            recommendation = (
                f"{zone_name} ({crop_type}) stays in the optimal {moisture_min:.0f}–{moisture_max:.0f}% window "
                f"across the next {horizon_hours}h. No irrigation needed."
            )

        avg_conf = round(sum(p["confidence_pct"] for p in forecast_points) / len(forecast_points), 1)
        return {
            "zone_name": zone_name,
            "horizon_hours": horizon_hours,
            "current_moisture": round(float(current_reading["soil_moisture"]), 1),
            "end_predicted_moisture": round(m_cur, 1),
            "min_predicted_moisture": round(min_predicted, 1),
            "hours_until_threshold": hours_until_threshold,
            "water_required_liters": water_required_liters,
            "urgency": urgency,
            "recommendation": recommendation,
            "average_confidence_pct": avg_conf,
            "model_info": {
                "architecture": "Random Forest Regressor (24-Tree CART Ensemble)",
                "model_status": self.model_status,
                "is_baseline": self.model_status == "baseline_pretrained",
                "trained_at": self.trained_at,
                "training_samples": self.training_samples,
                "metrics": self.metrics,
                "feature_importances": self.feature_importances,
            },
            "forecast": forecast_points,
        }


from .crops import get_crop_spec


def compute_crop_health(
    soil_moisture: float,
    moisture_min: float,
    moisture_max: float,
    temperature: float,
    humidity: float,
    soil_ph: float,
    crop_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Derive agronomic crop health index (0-100) and status label from live telemetry."""
    spec = get_crop_spec(crop_type) if crop_type else None
    temp_max = spec["optimal_temp_max"] if spec else 34.0
    ph_min = spec["ph_min"] if spec else 5.8
    ph_max = spec["ph_max"] if spec else 7.4

    score = 100.0
    stress_reasons: List[str] = []

    if soil_moisture < moisture_min:
        diff = moisture_min - soil_moisture
        score -= min(38.0, diff * 1.9)
        stress_reasons.append("Water deficit")
    elif soil_moisture > moisture_max:
        diff = soil_moisture - moisture_max
        score -= min(24.0, diff * 1.3)
        stress_reasons.append("Root waterlogging risk")

    if temperature > temp_max:
        score -= min(24.0, (temperature - temp_max) * 3.0)
        stress_reasons.append("Heat stress")
    elif temperature < 12.0:
        score -= min(18.0, (12.0 - temperature) * 2.5)
        stress_reasons.append("Cold stress")

    if soil_ph < ph_min or soil_ph > ph_max:
        ph_diff = (ph_min - soil_ph) if soil_ph < ph_min else (soil_ph - ph_max)
        score -= min(22.0, ph_diff * 14.0)
        stress_reasons.append("Suboptimal soil pH")

    if humidity < 30.0:
        score -= min(10.0, (30.0 - humidity) * 0.6)
        stress_reasons.append("Low air humidity")

    score = max(18.0, min(99.0, round(score, 1)))
    if score >= 82.0:
        status = "Healthy"
    elif score >= 62.0:
        status = "Moderate Stress"
    else:
        status = "Critical Stress"

    return {
        "score": score,
        "status": status,
        "stress_reasons": stress_reasons,
        "ndvi_estimate": round(0.35 + (score / 100.0) * 0.52, 2),
    }


moisture_model = RandomForestMoistureModel()
