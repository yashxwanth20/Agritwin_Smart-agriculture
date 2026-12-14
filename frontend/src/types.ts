export interface SensorReading {
  id: number;
  zone_id: string;
  node_id: string;
  soil_moisture: number;
  temperature: number;
  humidity: number;
  soil_ph: number;
  rainfall_mm: number;
  battery_v: number;
  wifi_rssi: number;
  is_simulated: boolean;
  source: string;
  timestamp: string;
}

export interface CropHealth {
  score: number;
  status: 'Healthy' | 'Moderate Stress' | 'Critical Stress';
  stress_reasons: string[];
  ndvi_estimate: number;
}

export interface CropSpec {
  name: string;
  category: string;
  growing_duration: string;
  duration_days: number;
  expected_harvest_period: string;
  moisture_min: number;
  moisture_max: number;
  optimal_temp_max: number;
  ph_min: number;
  ph_max: number;
  water_demand: string;
}

export interface FarmZone {
  id: string;
  name: string;
  crop_type: string;
  crop_category: string;
  growing_duration: string;
  expected_harvest_period: string;
  water_demand: string;
  area_acres: number;
  soil_type: string;
  moisture_min: number;
  moisture_max: number;
  irrigation_active: boolean;
  irrigation_mode: string;
  target_flow_lpm: number;
  water_used_today_l: number;
  water_saved_today_l: number;
  esp32_node_id: string;
  camera_image: string;
  last_irrigated_at: string | null;
  latest_reading: SensorReading | null;
  crop_health: CropHealth;
}

export interface TrendPoint {
  time: string;
  full_time: string;
  avg_moisture: number;
  zone_a?: number;
  zone_b?: number;
  zone_c?: number;
  zone_d?: number;
  temperature: number;
  humidity: number;
  rainfall: number;
}

export interface WeeklyWaterPoint {
  day: string;
  actual_l: number;
  baseline_l: number;
  saved_l: number;
}

export interface FarmAlert {
  id: number;
  zone_id: string | null;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  title: string;
  message: string;
  acknowledged: boolean;
  created_at: string;
}

export interface AIRecommendation {
  zone_id: string;
  zone_name: string;
  urgency: 'critical' | 'warning' | 'info' | 'optimal';
  text: string;
  water_required_liters: number;
  hours_until_threshold: number | null;
  confidence_pct: number;
}

export interface MqttStatus {
  broker_host: string;
  broker_port: number;
  topic_prefix: string;
  subscribe_topic: string;
  connected: boolean;
  last_error: string | null;
  messages_received: number;
}

export interface SimulationConfig {
  mode: 'simulation' | 'hybrid' | 'hardware_only';
  scenario: 'normal' | 'drought_heatwave' | 'monsoon_rain' | 'acidic_soil';
  auto_tick_enabled: boolean;
  tick_interval_sec: number;
  mqtt: MqttStatus;
}

export interface DashboardKPIs {
  total_area_acres: number;
  total_area_hectares: number;
  avg_soil_moisture: number;
  avg_temperature: number;
  avg_humidity: number;
  avg_soil_ph: number;
  total_rainfall_mm: number;
  crop_health_score: number;
  crop_health_status: string;
  water_consumption_l: number;
  water_saved_l: number;
  active_irrigation_zones: number;
  total_zones: number;
  irrigation_status: string;
  data_source_mode: string;
}

export interface DashboardData {
  kpis: DashboardKPIs;
  zones: FarmZone[];
  trend_series: TrendPoint[];
  weekly_water: WeeklyWaterPoint[];
  alerts: FarmAlert[];
  recommendations: AIRecommendation[];
  simulation: SimulationConfig;
  server_time: string;
}

export interface SensorNodeBundle {
  zone_id: string;
  zone_name: string;
  crop_type: string;
  esp32: {
    node_id: string;
    firmware: string;
    connectivity: string;
    wifi_rssi: number;
    battery_v: number;
    status: string;
    is_simulated: boolean;
    last_updated: string | null;
  };
  readings: SensorReading | null;
  camera_image: string;
  history: {
    time: string;
    soil_moisture: number;
    temperature: number;
    humidity: number;
    soil_ph: number;
    rainfall_mm: number;
  }[];
}

export interface PredictionPoint {
  hour_offset: number;
  timestamp: string;
  label: string;
  predicted_moisture: number;
  confidence_low: number;
  confidence_high: number;
  confidence_pct: number;
  projected_temp: number;
  projected_humidity: number;
}

export interface PredictionResponse {
  zone_id: string;
  zone_name: string;
  horizon_hours: number;
  current_moisture: number;
  end_predicted_moisture: number;
  min_predicted_moisture: number;
  moisture_min: number;
  moisture_max: number;
  hours_until_threshold: number | null;
  water_required_liters: number;
  urgency: string;
  recommendation: string;
  average_confidence_pct: number;
  model_info: {
    architecture: string;
    model_status: 'baseline_pretrained' | 'custom_retrained';
    is_baseline: boolean;
    trained_at: string;
    training_samples: number;
    metrics: { mae: number; rmse: number; r2: number };
    feature_importances: Record<string, number>;
  };
  historical: {
    label: string;
    timestamp: string;
    actual_moisture: number;
    temperature: number;
    humidity: number;
  }[];
  forecast: PredictionPoint[];
}

export interface LeafInspection {
  id: number;
  zone_id: string;
  image_url: string;
  health_score: number;
  diagnosis: string;
  confidence: number;
  notes: string;
  is_simulated: boolean;
  inspected_at: string;
}

export interface IrrigationLogEntry {
  id: number;
  zone_id: string;
  action: string;
  trigger: string;
  duration_min: number;
  volume_liters: number;
  timestamp: string;
}
