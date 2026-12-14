import React, { useEffect, useState } from 'react';
import {
  BrainCircuit,
  Clock,
  CloudRain,
  Droplets,
  Info,
  Play,
  RefreshCw,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { FarmZone, PredictionResponse } from '../types';

interface AiPredictionViewProps {
  zones: FarmZone[];
  isDark: boolean;
  onToggleIrrigation: (zoneId: string, active: boolean, trigger?: string, durationMin?: number) => void;
}

export const AiPredictionView: React.FC<AiPredictionViewProps> = ({
  zones,
  isDark,
  onToggleIrrigation,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0]?.id || 'zone-c');
  const [horizonHours, setHorizonHours] = useState(24);
  const [tempOffset, setTempOffset] = useState(0);
  const [expectedRain, setExpectedRain] = useState(0);
  const [plannedIrrigMin, setPlannedIrrigMin] = useState(0);

  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [retrainMsg, setRetrainMsg] = useState<string | null>(null);
  const [retraining, setRetraining] = useState(false);

  const fetchPrediction = async () => {
    setLoading(true);
    try {
      const res = await api.getPrediction(selectedZoneId, {
        horizon_hours: horizonHours,
        temp_offset_c: tempOffset,
        expected_rainfall_mm: expectedRain,
        planned_irrigation_minutes: plannedIrrigMin,
      });
      setPrediction(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrediction();
  }, [selectedZoneId, horizonHours, tempOffset, expectedRain, plannedIrrigMin]);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      const res = await api.retrainModel();
      if (res.retrained) {
        setRetrainMsg(
          `Random Forest retrained on ${res.training_samples} stored farm telemetry transitions (R²=${res.metrics?.r2}, MAE=${res.metrics?.mae}%).`
        );
        await fetchPrediction();
      } else {
        setRetrainMsg(res.reason || 'Retraining skipped.');
      }
    } finally {
      setRetraining(false);
    }
  };

  // Merge historical and forecast series into a single timeline chart
  const combinedChartData = prediction
    ? [
        ...prediction.historical.map((h) => ({
          label: h.label,
          actual: h.actual_moisture,
          predicted: null as number | null,
          band: null as [number, number] | null,
        })),
        {
          label: 'Now',
          actual: prediction.current_moisture,
          predicted: prediction.current_moisture,
          band: [prediction.current_moisture, prediction.current_moisture] as [number, number],
        },
        ...prediction.forecast.map((f) => ({
          label: f.label,
          actual: null as number | null,
          predicted: f.predicted_moisture,
          band: [f.confidence_low, f.confidence_high] as [number, number],
        })),
      ]
    : [];

  const featureData = prediction
    ? Object.entries(prediction.model_info.feature_importances).map(([feature, weight]) => ({
        feature: feature.replace('Solar Evapotranspiration Cycle', 'Solar Cycle'),
        weight,
      }))
    : [];

  const gridStroke = isDark ? 'rgba(167, 243, 208, 0.12)' : 'rgba(15, 23, 42, 0.08)';
  const axisTick = isDark ? '#a7f3d0' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#062c22' : '#ffffff',
    borderColor: isDark ? '#065f46' : '#d1fae5',
    borderRadius: '12px',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Header & Model Provenance */}
      <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-800 dark:text-emerald-200">
              <BrainCircuit className="h-3.5 w-3.5" />
              {prediction?.model_info.is_baseline
                ? 'BASELINE PRE-TRAINED RANDOM FOREST'
                : 'CUSTOM RETRAINED ON FARM DATA'}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-emerald-200/75">
              {prediction?.model_info.architecture}
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">
            AI Soil Moisture Prediction (6–24 Hour Forecast)
          </h2>
          <p className="text-xs text-slate-500 dark:text-emerald-200/75">
            Compares historical readings with ensemble tree forecasts, confidence bands, and what-if weather/irrigation scenarios.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedZoneId}
            onChange={(e) => setSelectedZoneId(e.target.value)}
            className="rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 text-xs font-semibold dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100"
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({z.crop_type})
              </option>
            ))}
          </select>

          <div className="flex rounded-xl border border-emerald-200 bg-stone-50 p-1 dark:border-emerald-700 dark:bg-emerald-950">
            {[6, 12, 24].map((h) => (
              <button
                key={h}
                onClick={() => setHorizonHours(h)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  horizonHours === h
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 hover:text-emerald-700 dark:text-emerald-200'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>

          <button
            disabled={retraining}
            onClick={handleRetrain}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
            Retrain on Farm History
          </button>
        </div>
      </div>

      {/* Baseline vs Trained Transparency Banner */}
      {prediction && (
        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-100">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
          <div>
            <b>Model Status Notice:</b>{' '}
            {prediction.model_info.is_baseline
              ? 'Currently running the Baseline Random Forest Ensemble fitted on agronomic evapotranspiration priors. Click "Retrain on Farm History" to fit the 24-tree ensemble directly on your farm’s accumulated sensor database.'
              : 'Running Custom Retrained Random Forest fitted directly on stored farm telemetry transitions.'}{' '}
            Validation Metrics: <b>R² = {prediction.model_info.metrics.r2}</b>,{' '}
            <b>MAE = {prediction.model_info.metrics.mae}%</b>,{' '}
            <b>RMSE = {prediction.model_info.metrics.rmse}%</b>.
            {retrainMsg && <div className="mt-1 font-semibold text-emerald-700 dark:text-emerald-300">{retrainMsg}</div>}
          </div>
        </div>
      )}

      {/* Forecast Chart + What-If Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Historical vs. AI Predicted Soil Moisture ({horizonHours}h Horizon)
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/75">
                Shaded band represents ensemble prediction confidence interval
              </p>
            </div>
            {loading && <span className="text-xs font-medium text-emerald-600">Updating forecast...</span>}
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={combinedChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="label" tick={{ fill: axisTick, fontSize: 11 }} />
                <YAxis domain={[10, 95]} tick={{ fill: axisTick, fontSize: 11 }} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {prediction && (
                  <ReferenceLine
                    y={prediction.moisture_min}
                    stroke="#f43f5e"
                    strokeDasharray="4 4"
                    label={{ value: `Critical Min (${prediction.moisture_min}%)`, fill: '#f43f5e', fontSize: 11, position: 'insideBottomRight' }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="band"
                  name="Confidence Band"
                  fill="#38bdf8"
                  fillOpacity={0.2}
                  stroke="none"
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Historical Actual (%)"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="predicted"
                  name="AI Predicted (%)"
                  stroke="#0284c7"
                  strokeWidth={2.6}
                  strokeDasharray="6 3"
                  dot={{ r: 2.5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* What-If Simulator & Recommendation */}
        <div className="space-y-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-4">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <Sparkles className="h-4 w-4 text-emerald-500" />
            What-If Condition Simulator
          </h3>
          <div className="space-y-3 rounded-xl bg-stone-50 p-3.5 text-xs dark:bg-emerald-950/60">
            <div>
              <div className="flex justify-between font-medium">
                <span className="inline-flex items-center gap-1"><Thermometer className="h-3.5 w-3.5 text-amber-500" /> Forecast Temp Delta</span>
                <b>{tempOffset >= 0 ? `+${tempOffset}` : tempOffset}°C</b>
              </div>
              <input
                type="range"
                min={-6}
                max={10}
                step={0.5}
                value={tempOffset}
                onChange={(e) => setTempOffset(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium">
                <span className="inline-flex items-center gap-1"><CloudRain className="h-3.5 w-3.5 text-indigo-500" /> Expected Rainfall</span>
                <b>{expectedRain} mm</b>
              </div>
              <input
                type="range"
                min={0}
                max={25}
                step={1}
                value={expectedRain}
                onChange={(e) => setExpectedRain(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="flex justify-between font-medium">
                <span className="inline-flex items-center gap-1"><Droplets className="h-3.5 w-3.5 text-sky-500" /> Planned Irrigation</span>
                <b>{plannedIrrigMin} min</b>
              </div>
              <input
                type="range"
                min={0}
                max={120}
                step={10}
                value={plannedIrrigMin}
                onChange={(e) => setPlannedIrrigMin(Number(e.target.value))}
                className="w-full accent-sky-500"
              />
            </div>
          </div>

          {prediction && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/75">End ({horizonHours}h) Est.</p>
                  <p className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {prediction.end_predicted_moisture}%
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/75">Water Needed</p>
                  <p className="font-display text-lg font-bold text-sky-600 dark:text-sky-400">
                    {prediction.water_required_liters.toLocaleString()} L
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/75">Confidence Avg</p>
                  <p className="font-display text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {prediction.average_confidence_pct}%
                  </p>
                </div>
                <div className="rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/75">Threshold Breach</p>
                  <p className="flex items-center gap-1 font-display text-base font-bold text-slate-900 dark:text-white">
                    <Clock className="h-3.5 w-3.5 text-amber-500" />
                    {prediction.hours_until_threshold ? `+${prediction.hours_until_threshold}h` : 'Safe'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-100">
                <p className="font-bold">AI Irrigation Recommendation:</p>
                <p className="mt-1">{prediction.recommendation}</p>
              </div>

              <button
                onClick={() => onToggleIrrigation(selectedZoneId, true, 'ai_recommendation', Math.max(20, plannedIrrigMin || 25))}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Play className="h-3.5 w-3.5" />
                Execute Recommended Irrigation
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Feature Importance Chart */}
      <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Random Forest Feature Importances (%)
        </h3>
        <p className="mb-4 text-xs text-slate-500 dark:text-emerald-200/75">
          Relative contribution of environmental &amp; actuation inputs to predicted hourly soil moisture change
        </p>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={featureData} layout="vertical" margin={{ left: 30 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis type="number" tick={{ fill: axisTick, fontSize: 11 }} unit="%" />
              <YAxis type="category" dataKey="feature" width={160} tick={{ fill: axisTick, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="weight" name="Importance (%)" fill="#10b981" radius={[0, 6, 6, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
