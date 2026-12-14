import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Box,
  BrainCircuit,
  Cpu,
  Droplets,
  LayoutDashboard,
  Menu,
  Moon,
  Radio,
  Sprout,
  Sun,
  X,
} from 'lucide-react';
import { api } from './api';
import { AiPredictionView } from './components/AiPredictionView';
import { DigitalTwin3D } from './components/DigitalTwin3D';
import { IrrigationAndDataView } from './components/IrrigationAndDataView';
import { OverviewDashboard } from './components/OverviewDashboard';
import { SensorMonitoring } from './components/SensorMonitoring';
import type { CropSpec, DashboardData } from './types';

const FALLBACK_CROPS: CropSpec[] = [
  { name: 'Tomato', category: 'Fruiting Vegetable', growing_duration: '70–85 days', duration_days: 78, expected_harvest_period: 'In ~78 days', moisture_min: 42, moisture_max: 76, optimal_temp_max: 33, ph_min: 6.0, ph_max: 6.8, water_demand: 'High' },
  { name: 'Potato', category: 'Root & Tuber', growing_duration: '90–110 days', duration_days: 100, expected_harvest_period: 'In ~100 days', moisture_min: 44, moisture_max: 74, optimal_temp_max: 28, ph_min: 5.2, ph_max: 6.4, water_demand: 'Moderate-High' },
  { name: 'Onion', category: 'Bulb Vegetable', growing_duration: '100–120 days', duration_days: 110, expected_harvest_period: 'In ~110 days', moisture_min: 38, moisture_max: 66, optimal_temp_max: 32, ph_min: 6.0, ph_max: 7.0, water_demand: 'Moderate' },
  { name: 'Carrot', category: 'Root Vegetable', growing_duration: '70–80 days', duration_days: 75, expected_harvest_period: 'In ~75 days', moisture_min: 40, moisture_max: 70, optimal_temp_max: 28, ph_min: 6.0, ph_max: 6.8, water_demand: 'Moderate' },
  { name: 'Cabbage', category: 'Cruciferous / Cole', growing_duration: '75–95 days', duration_days: 85, expected_harvest_period: 'In ~85 days', moisture_min: 45, moisture_max: 75, optimal_temp_max: 27, ph_min: 6.0, ph_max: 7.2, water_demand: 'High' },
  { name: 'Cauliflower', category: 'Cruciferous / Cole', growing_duration: '75–90 days', duration_days: 82, expected_harvest_period: 'In ~82 days', moisture_min: 46, moisture_max: 76, optimal_temp_max: 26, ph_min: 6.0, ph_max: 7.0, water_demand: 'High' },
  { name: 'Brinjal', category: 'Fruiting Vegetable', growing_duration: '65–85 days', duration_days: 75, expected_harvest_period: 'In ~75 days', moisture_min: 40, moisture_max: 72, optimal_temp_max: 35, ph_min: 5.8, ph_max: 6.8, water_demand: 'Moderate' },
  { name: 'Green Chilli', category: 'Spice / Fruiting', growing_duration: '75–90 days', duration_days: 82, expected_harvest_period: 'In ~82 days', moisture_min: 38, moisture_max: 68, optimal_temp_max: 35, ph_min: 6.0, ph_max: 7.0, water_demand: 'Moderate' },
  { name: 'Sweet Corn', category: 'Cereal / Sweet Grain', growing_duration: '70–85 days', duration_days: 78, expected_harvest_period: 'In ~78 days', moisture_min: 38, moisture_max: 72, optimal_temp_max: 34, ph_min: 5.8, ph_max: 7.0, water_demand: 'Moderate-High' },
  { name: 'Soybean', category: 'Legume / Oilseed', growing_duration: '85–105 days', duration_days: 95, expected_harvest_period: 'In ~95 days', moisture_min: 36, moisture_max: 70, optimal_temp_max: 33, ph_min: 6.0, ph_max: 7.0, water_demand: 'Moderate' },
  { name: 'Bell Pepper', category: 'Fruiting Vegetable', growing_duration: '65–80 days', duration_days: 72, expected_harvest_period: 'In ~72 days', moisture_min: 45, moisture_max: 78, optimal_temp_max: 31, ph_min: 6.0, ph_max: 6.8, water_demand: 'Moderate-High' },
  { name: 'Cucumber', category: 'Vine Cucurbit', growing_duration: '55–70 days', duration_days: 62, expected_harvest_period: 'In ~62 days', moisture_min: 48, moisture_max: 78, optimal_temp_max: 32, ph_min: 6.0, ph_max: 7.0, water_demand: 'High' },
  { name: 'Spinach', category: 'Leafy Green', growing_duration: '40–50 days', duration_days: 45, expected_harvest_period: 'In ~45 days', moisture_min: 46, moisture_max: 76, optimal_temp_max: 25, ph_min: 6.2, ph_max: 7.4, water_demand: 'Moderate-High' },
  { name: 'Lettuce', category: 'Leafy Green', growing_duration: '45–60 days', duration_days: 52, expected_harvest_period: 'In ~52 days', moisture_min: 48, moisture_max: 78, optimal_temp_max: 24, ph_min: 6.0, ph_max: 7.0, water_demand: 'High' },
  { name: 'Rice', category: 'Cereal / Paddy', growing_duration: '110–130 days', duration_days: 120, expected_harvest_period: 'In ~120 days', moisture_min: 62, moisture_max: 90, optimal_temp_max: 35, ph_min: 5.5, ph_max: 6.8, water_demand: 'Very High' },
  { name: 'Wheat', category: 'Cereal Grain', growing_duration: '110–130 days', duration_days: 120, expected_harvest_period: 'In ~120 days', moisture_min: 32, moisture_max: 64, optimal_temp_max: 30, ph_min: 6.0, ph_max: 7.2, water_demand: 'Low-Moderate' },
];

type TabId = 'dashboard' | 'twin' | 'sensors' | 'predictions' | 'irrigation';

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('agritwin-theme');
    return saved === 'dark';
  });
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [crops, setCrops] = useState<CropSpec[]>(FALLBACK_CROPS);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedTwinZone, setSelectedTwinZone] = useState('zone-a');
  const [busyZoneId, setBusyZoneId] = useState<string | null>(null);
  const [savingCropZoneId, setSavingCropZoneId] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('agritwin-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('agritwin-theme', 'light');
    }
  }, [isDark]);

  const fetchDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setDashboard(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to AgriTwin API');
    }
  }, []);

  // Initial fetch + WebSocket real-time telemetry stream
  useEffect(() => {
    fetchDashboard();
    api.getCrops().then(setCrops).catch(() => {});

    let closed = false;
    let reconnectTimer: number | undefined;

    const connectWs = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/telemetry`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'telemetry_update' && msg.data) {
            setDashboard(msg.data);
            setError(null);
          }
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connectWs, 3500);
        }
      };
      ws.onerror = () => {
        ws.close();
      };
    };

    const startTimer = window.setTimeout(connectWs, 60);
    return () => {
      closed = true;
      window.clearTimeout(startTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
    };
  }, [fetchDashboard]);

  const handleToggleIrrigation = async (
    zoneId: string,
    active: boolean,
    trigger = 'manual',
    durationMin = 20
  ) => {
    setBusyZoneId(zoneId);
    try {
      const res = await api.toggleIrrigation(zoneId, active, trigger, durationMin);
      if (res.dashboard) setDashboard(res.dashboard);
    } finally {
      setBusyZoneId(null);
    }
  };

  const handleUpdateZoneCrop = async (zoneId: string, cropType: string) => {
    setSavingCropZoneId(zoneId);
    try {
      const res = await api.updateZoneCrop(zoneId, cropType);
      if (res.dashboard) setDashboard(res.dashboard);
    } finally {
      setSavingCropZoneId(null);
    }
  };

  const handleAckAlert = async (alertId: number) => {
    await api.acknowledgeAlert(alertId);
    await fetchDashboard();
  };

  const handleScenarioChange = async (scenario: string) => {
    await api.updateSimulation({ scenario });
    const next = await api.triggerSimulationTick();
    setDashboard(next);
  };

  const handlePulseTick = async () => {
    const next = await api.triggerSimulationTick();
    setDashboard(next);
  };

  const handleInjectCondition = async (payload: {
    zone_id: string;
    soil_moisture: number;
    temperature: number;
    humidity: number;
    soil_ph: number;
    rainfall_mm: number;
  }) => {
    const res = await api.injectCondition(payload);
    if (res.dashboard) setDashboard(res.dashboard);
  };

  const navItems: { id: TabId; label: string; icon: React.ReactNode; desc: string }[] = [
    { id: 'dashboard', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" />, desc: 'KPIs & Live Charts' },
    { id: 'twin', label: '3D Digital Twin', icon: <Box className="h-4 w-4" />, desc: 'Three.js Virtual Farm' },
    { id: 'sensors', label: 'IoT Sensors', icon: <Cpu className="h-4 w-4" />, desc: 'ESP32, MQTT & Cam' },
    { id: 'predictions', label: 'AI Predictions', icon: <BrainCircuit className="h-4 w-4" />, desc: '6–24h Moisture ML' },
    { id: 'irrigation', label: 'Irrigation & Data', icon: <Droplets className="h-4 w-4" />, desc: 'Valves & Settings' },
  ];

  const unreadAlerts = dashboard?.alerts.filter((a) => !a.acknowledged).length ?? 0;

  return (
    <div className="flex min-h-screen bg-stone-50 text-slate-900 transition-colors duration-200 dark:bg-emerald-950 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-emerald-100 bg-white px-4 py-5 transition-transform duration-200 dark:border-emerald-800/60 dark:bg-emerald-950 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-green-700 text-white shadow-md shadow-emerald-600/25">
              <Sprout className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold tracking-tight text-emerald-950 dark:text-white">
                AgriTwin
              </h1>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Smart Farm AI Twin
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-500 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-7 flex-1 space-y-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                    : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-900 dark:text-emerald-100/80 dark:hover:bg-emerald-900/50 dark:hover:text-white'
                }`}
              >
                <span className={active ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}>
                  {item.icon}
                </span>
                <div>
                  <div className="text-xs font-bold">{item.label}</div>
                  <div className={`text-[10px] ${active ? 'text-emerald-100' : 'text-slate-400 dark:text-emerald-300/60'}`}>
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* System Status Card at Bottom of Sidebar */}
        <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-800/60 dark:bg-emerald-900/40">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-900 dark:text-emerald-100">Telemetry Link</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              <span className={`h-2 w-2 rounded-full ${wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              {wsConnected ? 'Live WS' : 'Syncing'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-emerald-200/75">
            Mode: <b className="uppercase">{dashboard?.simulation.mode || 'simulation'}</b>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-emerald-300/65">
            Scenario: {dashboard?.simulation.scenario.replace('_', ' ') || 'normal'}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-emerald-100 bg-white/85 px-4 py-3 backdrop-blur-md dark:border-emerald-800/60 dark:bg-emerald-950/85 md:px-7">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-emerald-200 p-2 text-slate-700 dark:border-emerald-800 dark:text-emerald-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white md:text-base">
                {navItems.find((i) => i.id === activeTab)?.label}
              </h2>
              <p className="hidden text-[11px] text-slate-500 dark:text-emerald-200/70 sm:block">
                AgriTwin – AI-Based Digital Twin for Smart Agriculture
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/40 dark:text-amber-200 sm:inline-flex">
              <Radio className="h-3 w-3" />
              {dashboard?.simulation.mode === 'hardware_only' ? 'HARDWARE FEED' : 'SIMULATED TELEMETRY'}
            </span>

            <button
              onClick={() => setActiveTab('dashboard')}
              title="Unread Alerts"
              className="relative rounded-xl border border-emerald-100 bg-stone-50 p-2 text-slate-700 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              <Bell className="h-4 w-4" />
              {unreadAlerts > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </button>

            <button
              onClick={() => setIsDark(!isDark)}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-100 bg-stone-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-100 dark:hover:bg-emerald-800"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-emerald-700" />}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 md:p-7">
          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              Backend connection issue: {error}. Ensure the FastAPI server is running on port 8000.
            </div>
          )}

          {!dashboard ? (
            <div className="flex h-72 items-center justify-center">
              <div className="text-center">
                <Sprout className="mx-auto h-10 w-10 animate-bounce text-emerald-600" />
                <p className="mt-2 text-sm font-semibold text-slate-600 dark:text-emerald-200">
                  Loading AgriTwin Digital Twin...
                </p>
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <OverviewDashboard
                  data={dashboard}
                  crops={crops}
                  isDark={isDark}
                  onToggleIrrigation={handleToggleIrrigation}
                  onUpdateZoneCrop={handleUpdateZoneCrop}
                  onAckAlert={handleAckAlert}
                  onSelectZoneInTwin={(zoneId) => {
                    setSelectedTwinZone(zoneId);
                    setActiveTab('twin');
                  }}
                  onScenarioChange={handleScenarioChange}
                  onPulseTick={handlePulseTick}
                  busyZoneId={busyZoneId}
                  savingCropZoneId={savingCropZoneId}
                />
              )}

              {activeTab === 'twin' && (
                <DigitalTwin3D
                  zones={dashboard.zones}
                  crops={crops}
                  selectedZoneId={selectedTwinZone}
                  onSelectZone={setSelectedTwinZone}
                  onToggleIrrigation={(zId, active) => handleToggleIrrigation(zId, active, 'digital_twin')}
                  onUpdateZoneCrop={handleUpdateZoneCrop}
                  onInjectCondition={handleInjectCondition}
                  isDark={isDark}
                  busyZoneId={busyZoneId}
                  savingCropZoneId={savingCropZoneId}
                />
              )}

              {activeTab === 'sensors' && (
                <SensorMonitoring
                  isDark={isDark}
                  onRefreshDashboard={fetchDashboard}
                />
              )}

              {activeTab === 'predictions' && (
                <AiPredictionView
                  zones={dashboard.zones}
                  isDark={isDark}
                  onToggleIrrigation={handleToggleIrrigation}
                />
              )}

              {activeTab === 'irrigation' && (
                <IrrigationAndDataView
                  data={dashboard}
                  onToggleIrrigation={handleToggleIrrigation}
                  onRefreshDashboard={fetchDashboard}
                  busyZoneId={busyZoneId}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
