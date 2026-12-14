import type {
  CropSpec,
  DashboardData,
  IrrigationLogEntry,
  LeafInspection,
  MqttStatus,
  PredictionResponse,
  SensorNodeBundle,
  SensorReading,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  getDashboard: () => request<DashboardData>('/api/dashboard'),

  toggleIrrigation: (zoneId: string, active: boolean, trigger = 'manual', durationMin = 20) =>
    request<{ zone_id: string; irrigation_active: boolean; dashboard: DashboardData }>(
      `/api/zones/${zoneId}/irrigation`,
      {
        method: 'POST',
        body: JSON.stringify({ active, trigger, duration_min: durationMin }),
      }
    ),

  getCrops: () => request<CropSpec[]>('/api/crops'),

  updateZoneCrop: (zoneId: string, cropType: string) =>
    request<{ updated: boolean; zone_id: string; crop_type: string; dashboard: DashboardData }>(
      `/api/zones/${zoneId}/crop`,
      {
        method: 'PATCH',
        body: JSON.stringify({ crop_type: cropType }),
      }
    ),

  updateZone: (zoneId: string, patch: Record<string, unknown>) =>
    request(`/api/zones/${zoneId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  getIrrigationLogs: () => request<IrrigationLogEntry[]>('/api/irrigation/logs'),

  getSensors: () =>
    request<{ mode: string; mqtt: MqttStatus; sensors: SensorNodeBundle[] }>('/api/sensors'),

  getSensorHistory: (zoneId = 'all', source = 'all', limit = 60) =>
    request<SensorReading[]>(
      `/api/sensors/history?zone_id=${encodeURIComponent(zoneId)}&source=${encodeURIComponent(source)}&limit=${limit}`
    ),

  getEsp32Firmware: (zoneId: string) =>
    request<{ zone_id: string; mqtt_topic: string; http_endpoint: string; sketch: string }>(
      `/api/iot/esp32-firmware?zone_id=${encodeURIComponent(zoneId)}`
    ),

  configureMqtt: (broker_host: string, broker_port: number, topic_prefix: string) =>
    request<MqttStatus>('/api/iot/mqtt/config', {
      method: 'POST',
      body: JSON.stringify({ broker_host, broker_port, topic_prefix }),
    }),

  ingestTestEsp32: (payload: Record<string, unknown>) =>
    request('/api/iot/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSimulation: (patch: Record<string, unknown>) =>
    request('/api/simulation/config', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),

  triggerSimulationTick: () => request<DashboardData>('/api/simulation/tick', { method: 'POST' }),

  injectCondition: (payload: {
    zone_id: string;
    soil_moisture: number;
    temperature: number;
    humidity: number;
    soil_ph: number;
    rainfall_mm: number;
  }) =>
    request<{ injected: boolean; dashboard: DashboardData }>('/api/simulation/inject', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetSimulation: () => request<DashboardData>('/api/simulation/reset', { method: 'POST' }),

  getPrediction: (
    zoneId: string,
    params: {
      horizon_hours: number;
      temp_offset_c: number;
      expected_rainfall_mm: number;
      planned_irrigation_minutes: number;
    }
  ) => {
    const qs = new URLSearchParams({
      horizon_hours: String(params.horizon_hours),
      temp_offset_c: String(params.temp_offset_c),
      expected_rainfall_mm: String(params.expected_rainfall_mm),
      planned_irrigation_minutes: String(params.planned_irrigation_minutes),
    });
    return request<PredictionResponse>(`/api/predictions/${zoneId}?${qs.toString()}`);
  },

  retrainModel: () =>
    request<{
      retrained: boolean;
      reason?: string;
      model_status: string;
      training_samples?: number;
      metrics?: { mae: number; rmse: number; r2: number };
      trained_at?: string;
    }>('/api/predictions/retrain', { method: 'POST' }),

  getLeafInspections: () => request<LeafInspection[]>('/api/leaf-inspections'),

  analyzeLeaf: (zoneId: string, file?: File) => {
    const fd = new FormData();
    fd.append('zone_id', zoneId);
    if (file) fd.append('file', file);
    return request<LeafInspection>('/api/leaf-inspections/analyze', {
      method: 'POST',
      body: fd,
    });
  },

  acknowledgeAlert: (alertId: number) =>
    request(`/api/alerts/${alertId}/acknowledge`, { method: 'POST' }),
};
