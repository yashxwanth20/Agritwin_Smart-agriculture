import React, { useEffect, useState } from 'react';
import {
  Database,
  Droplets,
  Gauge,
  Power,
  RotateCcw,
  Save,
  Sliders,
  Waves,
} from 'lucide-react';
import { api } from '../api';
import type { DashboardData, FarmZone, IrrigationLogEntry } from '../types';

interface IrrigationAndDataViewProps {
  data: DashboardData;
  onToggleIrrigation: (zoneId: string, active: boolean, trigger?: string) => void;
  onRefreshDashboard: () => void;
  busyZoneId: string | null;
}

export const IrrigationAndDataView: React.FC<IrrigationAndDataViewProps> = ({
  data,
  onToggleIrrigation,
  onRefreshDashboard,
  busyZoneId,
}) => {
  const [logs, setLogs] = useState<IrrigationLogEntry[]>([]);
  const [savingZone, setSavingZone] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadLogs = async () => {
    const res = await api.getIrrigationLogs();
    setLogs(res);
  };

  useEffect(() => {
    loadLogs();
  }, [data.server_time]);

  const handleZoneThresholdSave = async (zone: FarmZone, minM: number, maxM: number, mode: string) => {
    setSavingZone(zone.id);
    try {
      await api.updateZone(zone.id, {
        moisture_min: minM,
        moisture_max: maxM,
        irrigation_mode: mode,
      });
      setStatusMsg(`Saved irrigation thresholds & mode for ${zone.name}.`);
      onRefreshDashboard();
    } finally {
      setSavingZone(null);
    }
  };

  const handleToggleAutoTick = async (enabled: boolean) => {
    await api.updateSimulation({ auto_tick_enabled: enabled });
    onRefreshDashboard();
  };

  const handleSimModeChange = async (mode: string) => {
    await api.updateSimulation({ mode });
    onRefreshDashboard();
  };

  const handleResetDemo = async () => {
    await api.resetSimulation();
    setStatusMsg('Reset farm database and re-seeded 48 hours of clean baseline telemetry.');
    onRefreshDashboard();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Smart Irrigation &amp; Farm Data Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-emerald-200/75">
            Configure zone valve automation, soil moisture thresholds, simulation engine settings, and telemetry persistence.
          </p>
        </div>
        <button
          onClick={handleResetDemo}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset &amp; Reseed Demo Data
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-100">
          {statusMsg}
        </div>
      )}

      {/* Zone Irrigation Valve Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {data.zones.map((zone) => (
          <ZoneIrrigationCard
            key={zone.id}
            zone={zone}
            busy={busyZoneId === zone.id}
            saving={savingZone === zone.id}
            onToggle={(active) => onToggleIrrigation(zone.id, active, 'manual')}
            onSave={(minM, maxM, mode) => handleZoneThresholdSave(zone, minM, maxM, mode)}
          />
        ))}
      </div>

      {/* Simulation Engine & Database Controls + Execution Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-5">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <Sliders className="h-4 w-4 text-emerald-500" />
            Digital Twin Engine &amp; Data Mode
          </h3>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
              <div>
                <p className="font-semibold text-slate-800 dark:text-emerald-100">Auto-Simulate Telemetry Stream</p>
                <p className="text-[11px] text-slate-500 dark:text-emerald-300/70">
                  Streams live updates every {data.simulation.tick_interval_sec}s via WebSocket
                </p>
              </div>
              <button
                onClick={() => handleToggleAutoTick(!data.simulation.auto_tick_enabled)}
                className={`rounded-full px-3 py-1 font-bold transition ${
                  data.simulation.auto_tick_enabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-emerald-800 dark:text-emerald-200'
                }`}
              >
                {data.simulation.auto_tick_enabled ? 'ENABLED' : 'PAUSED'}
              </button>
            </div>

            <div className="rounded-xl bg-stone-50 p-3 dark:bg-emerald-950/60">
              <label className="mb-1.5 block font-semibold text-slate-800 dark:text-emerald-100">
                Telemetry Operating Mode
              </label>
              <select
                value={data.simulation.mode}
                onChange={(e) => handleSimModeChange(e.target.value)}
                className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold dark:border-emerald-700 dark:bg-emerald-900 dark:text-white"
              >
                <option value="simulation">Simulation Mode (No Physical Hardware Required)</option>
                <option value="hybrid">Hybrid Mode (Simulated + Real ESP32 Overrides)</option>
                <option value="hardware_only">Hardware Only (MQTT / ESP32 HTTP Ingest Only)</option>
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-emerald-50/70 p-3 text-[11px] text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
              <Database className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Backend Storage: SQLAlchemy ORM (active SQLite local store, drop-in compatible with PostgreSQL via <code>DATABASE_URL</code>).
              </span>
            </div>
          </div>
        </div>

        {/* Irrigation Execution Logs */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-7">
          <h3 className="mb-3 flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
            <Waves className="h-4 w-4 text-sky-500" />
            Recent Irrigation Valve Logs
          </h3>
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-emerald-100 text-slate-500 dark:border-emerald-800 dark:text-emerald-200/70">
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Zone</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Trigger</th>
                  <th className="py-2">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-50 dark:divide-emerald-800/40">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 dark:text-emerald-200/80">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 pr-3 font-semibold uppercase">{log.zone_id}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.action === 'started'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200'
                            : 'bg-slate-100 text-slate-700 dark:bg-emerald-800 dark:text-emerald-200'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-emerald-100/80">
                      {log.trigger.replace('_', ' ')}
                    </td>
                    <td className="py-2 font-semibold">{log.volume_liters} L</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

const ZoneIrrigationCard: React.FC<{
  zone: FarmZone;
  busy: boolean;
  saving: boolean;
  onToggle: (active: boolean) => void;
  onSave: (minM: number, maxM: number, mode: string) => void;
}> = ({ zone, busy, saving, onToggle, onSave }) => {
  const [minM, setMinM] = useState(zone.moisture_min);
  const [maxM, setMaxM] = useState(zone.moisture_max);
  const [mode, setMode] = useState(zone.irrigation_mode);

  useEffect(() => {
    setMinM(zone.moisture_min);
    setMaxM(zone.moisture_max);
    setMode(zone.irrigation_mode);
  }, [zone.moisture_min, zone.moisture_max, zone.irrigation_mode]);

  return (
    <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">{zone.name}</h4>
          <p className="text-xs text-slate-500 dark:text-emerald-200/75">
            {zone.crop_type} • Flow {zone.target_flow_lpm} L/min • Current Moisture:{' '}
            <b>{zone.latest_reading?.soil_moisture ?? '--'}%</b>
          </p>
        </div>
        <button
          disabled={busy}
          onClick={() => onToggle(!zone.irrigation_active)}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition disabled:opacity-50 ${
            zone.irrigation_active ? 'bg-sky-600 hover:bg-sky-500' : 'bg-emerald-600 hover:bg-emerald-500'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {zone.irrigation_active ? 'Turn OFF' : 'Turn ON'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl bg-stone-50 p-2.5 dark:bg-emerald-950/60">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-emerald-200/75">
            <Droplets className="h-3 w-3 text-sky-500" /> Used Today
          </span>
          <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{zone.water_used_today_l} L</p>
        </div>
        <div className="rounded-xl bg-stone-50 p-2.5 dark:bg-emerald-950/60">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-emerald-200/75">
            <Gauge className="h-3 w-3 text-emerald-500" /> Saved Today
          </span>
          <p className="mt-0.5 font-bold text-emerald-600 dark:text-emerald-400">{zone.water_saved_today_l} L</p>
        </div>
        <div className="rounded-xl bg-stone-50 p-2.5 dark:bg-emerald-950/60">
          <span className="text-[11px] text-slate-500 dark:text-emerald-200/75">Control Mode</span>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="mt-0.5 w-full rounded bg-transparent font-bold text-slate-900 outline-none dark:text-white"
          >
            <option value="auto" className="text-slate-900">Auto Threshold</option>
            <option value="manual" className="text-slate-900">Manual</option>
            <option value="scheduled" className="text-slate-900">Scheduled</option>
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
        <div className="flex-1">
          <div className="flex justify-between">
            <span>Min Trigger</span>
            <b>{minM}%</b>
          </div>
          <input
            type="range"
            min={20}
            max={60}
            value={minM}
            onChange={(e) => setMinM(Number(e.target.value))}
            className="w-full accent-emerald-600"
          />
        </div>
        <div className="flex-1">
          <div className="flex justify-between">
            <span>Max Cutoff</span>
            <b>{maxM}%</b>
          </div>
          <input
            type="range"
            min={50}
            max={88}
            value={maxM}
            onChange={(e) => setMaxM(Number(e.target.value))}
            className="w-full accent-sky-600"
          />
        </div>
        <button
          disabled={saving}
          onClick={() => onSave(minM, maxM, mode)}
          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-800/60 dark:text-emerald-100"
        >
          <Save className="h-3.5 w-3.5" />
          Save
        </button>
      </div>
    </div>
  );
};
