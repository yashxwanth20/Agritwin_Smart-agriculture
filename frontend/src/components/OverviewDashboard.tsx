import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Droplets,
  FlaskConical,
  Gauge,
  Leaf,
  Map,
  Pencil,
  Play,
  Radio,
  RefreshCw,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CropSpec, DashboardData, FarmZone } from '../types';
import { CropManagementPanel } from './CropManagementPanel';

interface OverviewDashboardProps {
  data: DashboardData;
  crops: CropSpec[];
  isDark: boolean;
  onToggleIrrigation: (zoneId: string, active: boolean, trigger?: string) => void;
  onUpdateZoneCrop: (zoneId: string, cropType: string) => Promise<void>;
  onAckAlert: (alertId: number) => void;
  onSelectZoneInTwin: (zoneId: string) => void;
  onScenarioChange: (scenario: string) => void;
  onPulseTick: () => void;
  busyZoneId: string | null;
  savingCropZoneId: string | null;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  data,
  crops,
  isDark,
  onToggleIrrigation,
  onUpdateZoneCrop,
  onAckAlert,
  onSelectZoneInTwin,
  onScenarioChange,
  onPulseTick,
  busyZoneId,
  savingCropZoneId,
}) => {
  const { kpis, zones, trend_series, weekly_water, alerts, recommendations, simulation } = data;
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const editingZone = zones.find((z) => z.id === editingZoneId) || null;

  const gridStroke = isDark ? 'rgba(167, 243, 208, 0.12)' : 'rgba(15, 23, 42, 0.08)';
  const axisTick = isDark ? '#a7f3d0' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#062c22' : '#ffffff',
    borderColor: isDark ? '#065f46' : '#d1fae5',
    borderRadius: '12px',
    color: isDark ? '#ecfdf5' : '#0f172a',
    fontSize: '12px',
  };

  const healthColor =
    kpis.crop_health_score >= 82
      ? 'text-emerald-600 dark:text-emerald-400'
      : kpis.crop_health_score >= 62
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  return (
    <div className="space-y-6">
      {/* Hero Banner with Real-World Farm Photography */}
      <div className="relative overflow-hidden rounded-2xl border border-emerald-200/70 bg-emerald-950 shadow-lg dark:border-emerald-800/60">
        <img
          src="/images/farm-hero.jpg"
          alt="AgriTwin precision smart agriculture field"
          className="absolute inset-0 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-900/50" />
        <div className="relative z-10 flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between md:p-7">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/40">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {simulation.mode === 'hardware_only'
                  ? 'LIVE HARDWARE MODE (ESP32 / MQTT)'
                  : 'SIMULATION MODE ACTIVE — HARDWARE READY'}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-100">
                4 Active IoT Zones • {kpis.total_area_acres} Acres ({kpis.total_area_hectares} Ha)
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white md:text-3xl">
              AgriTwin Precision Farm Command Center
            </h2>
            <p className="text-sm text-emerald-100/85">
              Real-time digital twin telemetry combining ESP32 field sensors, automated drip &amp; sprinkler control, and Random Forest soil moisture forecasting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 backdrop-blur-md">
              <span className="text-xs font-medium text-emerald-100">Scenario:</span>
              <select
                value={simulation.scenario}
                onChange={(e) => onScenarioChange(e.target.value)}
                className="rounded-lg bg-emerald-900/90 px-2.5 py-1 text-xs font-semibold text-white outline-none ring-1 ring-emerald-400/40"
              >
                <option value="normal">Normal Diurnal Cycle</option>
                <option value="drought_heatwave">Drought &amp; Heatwave</option>
                <option value="monsoon_rain">Heavy Monsoon Rain</option>
                <option value="acidic_soil">Acidic Soil Stress</option>
              </select>
            </div>

            <button
              onClick={onPulseTick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-400 active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Simulate Next Tick
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid (All 9 Required Metrics) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          title="Total Farm Area"
          value={`${kpis.total_area_acres} ac`}
          subtitle={`${kpis.total_area_hectares} hectares • ${kpis.total_zones} zones`}
          icon={<Map className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
          accent="emerald"
        />
        <KpiCard
          title="Soil Moisture"
          value={`${kpis.avg_soil_moisture}%`}
          subtitle={kpis.avg_soil_moisture < 38 ? 'Below optimal target' : 'Optimal root-zone range'}
          icon={<Droplets className="h-5 w-5 text-sky-600 dark:text-sky-400" />}
          badge={simulation.mode === 'hardware_only' ? 'HW' : 'SIM'}
          accent="sky"
        />
        <KpiCard
          title="Temperature"
          value={`${kpis.avg_temperature}°C`}
          subtitle="DHT22 canopy average"
          icon={<Thermometer className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
          badge={simulation.mode === 'hardware_only' ? 'HW' : 'SIM'}
          accent="amber"
        />
        <KpiCard
          title="Air Humidity"
          value={`${kpis.avg_humidity}%`}
          subtitle="Relative canopy RH"
          icon={<Wind className="h-5 w-5 text-teal-600 dark:text-teal-400" />}
          accent="teal"
        />
        <KpiCard
          title="Soil pH"
          value={`${kpis.avg_soil_ph}`}
          subtitle={kpis.avg_soil_ph >= 5.8 && kpis.avg_soil_ph <= 7.2 ? 'Balanced nutrient uptake' : 'Outside 5.8–7.2 window'}
          icon={<FlaskConical className="h-5 w-5 text-violet-600 dark:text-violet-400" />}
          accent="violet"
        />
        <KpiCard
          title="Rainfall (Recent)"
          value={`${kpis.total_rainfall_mm} mm`}
          subtitle="Tipping-bucket gauge total"
          icon={<CloudRain className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
          accent="indigo"
        />
        <KpiCard
          title="Crop Health Status"
          value={`${kpis.crop_health_score}%`}
          subtitle={kpis.crop_health_status}
          valueClass={healthColor}
          icon={<Leaf className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
          accent="emerald"
        />
        <KpiCard
          title="Water Consumption"
          value={`${kpis.water_consumption_l.toLocaleString()} L`}
          subtitle={`${kpis.water_saved_l.toLocaleString()} L saved today`}
          icon={<Gauge className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />}
          accent="cyan"
        />
        <KpiCard
          title="Irrigation Status"
          value={kpis.irrigation_status}
          subtitle={kpis.active_irrigation_zones > 0 ? 'Valves actively flowing' : 'All valves standby'}
          icon={<Activity className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
          accent="emerald"
          className="sm:col-span-2 lg:col-span-1 xl:col-span-1"
        />
      </div>

      {/* Charts Row 1: Soil Moisture & Temperature/Humidity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition dark:border-emerald-800/60 dark:bg-emerald-900/30">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Live Soil Moisture Trajectory (% VWC)
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                Zone-level moisture curves updating automatically with telemetry
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-800/60 dark:text-emerald-200">
              Live Stream
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend_series}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" tick={{ fill: axisTick, fontSize: 11 }} />
                <YAxis domain={[15, 90]} tick={{ fill: axisTick, fontSize: 11 }} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="zone_a" name="Zone A (Corn)" stroke="#10b981" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="zone_b" name="Zone B (Tomatoes)" stroke="#0ea5e9" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="zone_c" name="Zone C (Soybeans)" stroke="#f59e0b" strokeWidth={2.4} dot={false} />
                <Line type="monotone" dataKey="zone_d" name="Zone D (Peppers)" stroke="#8b5cf6" strokeWidth={2.2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition dark:border-emerald-800/60 dark:bg-emerald-900/30">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Temperature &amp; Air Humidity (DHT22)
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                Microclimate correlation driving evapotranspiration demand
              </p>
            </div>
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
              Microclimate
            </span>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend_series}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" tick={{ fill: axisTick, fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fill: axisTick, fontSize: 11 }} unit="°C" domain={[10, 45]} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: axisTick, fontSize: 11 }} unit="%" domain={[15, 100]} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="humidity"
                  name="Humidity (%)"
                  fill="#14b8a6"
                  fillOpacity={0.18}
                  stroke="#14b8a6"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="temperature"
                  name="Temperature (°C)"
                  stroke="#f97316"
                  strokeWidth={2.5}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Weekly Water Consumption + Crop Health Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Weekly Water Consumption &amp; Savings
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-200/70">
              AI-scheduled precision irrigation vs conventional flood baseline (Liters)
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly_water}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="day" tick={{ fill: axisTick, fontSize: 11 }} />
                <YAxis tick={{ fill: axisTick, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="actual_l" name="Actual Used (L)" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="saved_l" name="Water Saved (L)" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Crop Health Overview Cards */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Crop Health &amp; Zone Telemetry Overview
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                Click any zone to inspect it inside the 3D Virtual Farm Digital Twin
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {zones.map((z) => (
              <ZoneHealthCard
                key={z.id}
                zone={z}
                busy={busyZoneId === z.id}
                onSelectTwin={() => onSelectZoneInTwin(z.id)}
                onEditCrop={() => setEditingZoneId(z.id)}
                onToggleIrrigation={(active) => onToggleIrrigation(z.id, active, 'manual')}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Crop Management Modal when Edit Crop is clicked from Overview */}
      {editingZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md">
            <CropManagementPanel
              zone={editingZone}
              crops={crops}
              saving={savingCropZoneId === editingZone.id}
              onSave={async (zoneId, newCrop) => {
                await onUpdateZoneCrop(zoneId, newCrop);
                setEditingZoneId(null);
              }}
              onCancel={() => setEditingZoneId(null)}
            />
          </div>
        </div>
      )}

      {/* Bottom Row: AI Recommendations + Recent Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                AI-Generated Farming Recommendations
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                Actionable insights from 12-hour Random Forest soil moisture forecasts
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {recommendations.map((rec) => {
              const zoneObj = zones.find((z) => z.id === rec.zone_id);
              const badgeClass =
                rec.urgency === 'critical'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200'
                  : rec.urgency === 'warning'
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-200'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-800/70 dark:text-emerald-200';
              return (
                <div
                  key={rec.zone_id}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-100 bg-stone-50/70 p-3.5 dark:border-emerald-800/50 dark:bg-emerald-950/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${badgeClass}`}>
                        {rec.urgency}
                      </span>
                      <span className="text-xs font-semibold text-slate-800 dark:text-emerald-100">
                        {rec.zone_name}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-emerald-300/70">
                        Conf: {rec.confidence_pct}%
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-emerald-100/85">
                      {rec.text}
                    </p>
                  </div>
                  {(rec.urgency === 'critical' || rec.urgency === 'warning') && zoneObj && !zoneObj.irrigation_active && (
                    <button
                      disabled={busyZoneId === rec.zone_id}
                      onClick={() => onToggleIrrigation(rec.zone_id, true, 'ai_recommendation')}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3" />
                      Irrigate Now
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Alerts & Notifications */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Recent Alerts &amp; Notifications
                </h3>
                <p className="text-xs text-slate-500 dark:text-emerald-200/70">
                  Threshold triggers &amp; ESP32-CAM diagnostics
                </p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-emerald-800/60 dark:text-emerald-200">
              {alerts.filter((a) => !a.acknowledged).length} Unread
            </span>
          </div>

          <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
            {alerts.map((alert) => {
              const sevStyles =
                alert.severity === 'critical'
                  ? 'border-l-4 border-l-rose-500 bg-rose-50/70 dark:bg-rose-950/30'
                  : alert.severity === 'warning'
                  ? 'border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/30'
                  : 'border-l-4 border-l-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/40';
              return (
                <div
                  key={alert.id}
                  className={`flex items-start justify-between gap-3 rounded-xl p-3 ${sevStyles} ${
                    alert.acknowledged ? 'opacity-60' : ''
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{alert.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-emerald-100/80">{alert.message}</p>
                    <p className="text-[11px] text-slate-400 dark:text-emerald-300/60">
                      {new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  {!alert.acknowledged ? (
                    <button
                      onClick={() => onAckAlert(alert.id)}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-emerald-700 dark:bg-emerald-900 dark:text-emerald-100"
                    >
                      Acknowledge
                    </button>
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

interface KpiCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  badge?: string;
  accent?: string;
  valueClass?: string;
  className?: string;
}

const KpiCard: React.FC<KpiCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  badge,
  valueClass = 'text-slate-900 dark:text-white',
  className = '',
}) => (
  <div
    className={`group rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md dark:border-emerald-800/60 dark:bg-emerald-900/30 ${className}`}
  >
    <div className="flex items-start justify-between">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-800/60">
        {icon}
      </div>
      {badge && (
        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 dark:bg-emerald-800 dark:text-emerald-200">
          {badge}
        </span>
      )}
    </div>
    <div className="mt-3">
      <p className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">{title}</p>
      <p className={`mt-0.5 font-display text-xl font-bold tracking-tight ${valueClass}`}>{value}</p>
      <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-emerald-300/70">{subtitle}</p>
    </div>
  </div>
);

interface ZoneHealthCardProps {
  zone: FarmZone;
  busy: boolean;
  onSelectTwin: () => void;
  onEditCrop: () => void;
  onToggleIrrigation: (active: boolean) => void;
}

const ZoneHealthCard: React.FC<ZoneHealthCardProps> = ({
  zone,
  busy,
  onSelectTwin,
  onEditCrop,
  onToggleIrrigation,
}) => {
  const r = zone.latest_reading;
  const h = zone.crop_health;
  const statusPill =
    h.status === 'Healthy'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-800/70 dark:text-emerald-200'
      : h.status === 'Moderate Stress'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
      : 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200';

  return (
    <div className="flex flex-col justify-between rounded-xl border border-emerald-100 bg-stone-50/75 p-3.5 transition hover:border-emerald-300 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:hover:border-emerald-600">
      <div className="flex items-start gap-3">
        <img
          src={zone.camera_image}
          alt={zone.crop_type}
          className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-emerald-200 dark:ring-emerald-700"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">{zone.name}</h4>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${statusPill}`}>
              {h.score}% • {h.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-emerald-200/75">
            <b>{zone.crop_type}</b> ({zone.crop_category}) • {zone.area_acres} ac • NDVI {h.ndvi_estimate}
          </p>
          <p className="text-[10px] text-slate-400 dark:text-emerald-300/70">
            {zone.growing_duration} • Harvest: {zone.expected_harvest_period}
          </p>
          {r && (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-slate-700 dark:text-emerald-100">
              <span>Moisture: <b>{r.soil_moisture}%</b></span>
              <span>Temp: <b>{r.temperature}°C</b></span>
              <span>pH: <b>{r.soil_ph}</b></span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-100 pt-2.5 dark:border-emerald-800/50">
        <button
          onClick={onSelectTwin}
          className="text-xs font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-300 dark:hover:text-emerald-200"
        >
          Inspect in 3D Twin →
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onEditCrop}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200 dark:hover:bg-emerald-800"
          >
            <Pencil className="h-3 w-3" />
            Edit Crop
          </button>
          <button
            disabled={busy}
            onClick={() => onToggleIrrigation(!zone.irrigation_active)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
              zone.irrigation_active
                ? 'bg-sky-600 text-white hover:bg-sky-500'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-emerald-800 dark:text-emerald-100 dark:hover:bg-emerald-700'
            }`}
          >
            {zone.irrigation_active ? 'Irrigation ON' : 'Irrigation OFF'}
          </button>
        </div>
      </div>
    </div>
  );
};
