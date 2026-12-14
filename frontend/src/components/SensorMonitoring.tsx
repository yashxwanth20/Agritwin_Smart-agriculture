import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Camera,
  Check,
  CloudRain,
  Code2,
  Copy,
  Cpu,
  Download,
  Droplets,
  FlaskConical,
  Radio,
  RefreshCw,
  Send,
  Thermometer,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import type { LeafInspection, MqttStatus, SensorNodeBundle, SensorReading } from '../types';

interface SensorMonitoringProps {
  isDark: boolean;
  onRefreshDashboard: () => void;
}

export const SensorMonitoring: React.FC<SensorMonitoringProps> = ({
  isDark,
  onRefreshDashboard,
}) => {
  const [sensors, setSensors] = useState<SensorNodeBundle[]>([]);
  const [mqttStatus, setMqttStatus] = useState<MqttStatus | null>(null);
  const [mode, setMode] = useState('simulation');
  const [selectedZoneId, setSelectedZoneId] = useState('zone-a');
  const [history, setHistory] = useState<SensorReading[]>([]);
  const [historySourceFilter, setHistorySourceFilter] = useState('all');
  const [inspections, setInspections] = useState<LeafInspection[]>([]);
  const [firmware, setFirmware] = useState<{ mqtt_topic: string; http_endpoint: string; sketch: string } | null>(null);
  const [copiedSketch, setCopiedSketch] = useState(false);

  // MQTT form
  const [brokerHost, setBrokerHost] = useState('');
  const [brokerPort, setBrokerPort] = useState(1883);
  const [topicPrefix, setTopicPrefix] = useState('agritwin/farm1');
  const [hwMessage, setHwMessage] = useState<string | null>(null);
  const [analyzingLeaf, setAnalyzingLeaf] = useState(false);

  const loadAll = async () => {
    try {
      const [sRes, hRes, lRes, fwRes] = await Promise.all([
        api.getSensors(),
        api.getSensorHistory(selectedZoneId, historySourceFilter, 35),
        api.getLeafInspections(),
        api.getEsp32Firmware(selectedZoneId),
      ]);
      setSensors(sRes.sensors);
      setMqttStatus(sRes.mqtt);
      setMode(sRes.mode);
      if (sRes.mqtt?.broker_host && !brokerHost) {
        setBrokerHost(sRes.mqtt.broker_host);
        setBrokerPort(sRes.mqtt.broker_port);
        setTopicPrefix(sRes.mqtt.topic_prefix);
      }
      setHistory(hRes);
      setInspections(lRes);
      setFirmware(fwRes);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 6000);
    return () => clearInterval(timer);
  }, [selectedZoneId, historySourceFilter]);

  const activeNode = sensors.find((s) => s.zone_id === selectedZoneId) || sensors[0];

  const handleSaveMqtt = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = await api.configureMqtt(brokerHost, brokerPort, topicPrefix);
    setMqttStatus(st);
    setHwMessage(st.last_error ? `MQTT notice: ${st.last_error}` : `MQTT bridge configured (${st.subscribe_topic})`);
  };

  const handleSimulateRealEsp32Packet = async () => {
    await api.ingestTestEsp32({
      zone_id: selectedZoneId,
      node_id: activeNode?.esp32.node_id || 'ESP32-AGRI-01',
      soil_moisture: 52.4,
      temperature: 25.8,
      humidity: 63.2,
      soil_ph: 6.65,
      rainfall_mm: 0.4,
      battery_v: 4.12,
      wifi_rssi: -54,
    });
    setHwMessage('Ingested sample ESP32 hardware packet via POST /api/iot/ingest (marked as Hardware / Non-Simulated).');
    await loadAll();
    onRefreshDashboard();
  };

  const handleAnalyzeCamera = async (file?: File) => {
    setAnalyzingLeaf(true);
    try {
      await api.analyzeLeaf(selectedZoneId, file);
      await loadAll();
    } finally {
      setAnalyzingLeaf(false);
    }
  };

  const handleCopySketch = () => {
    if (!firmware) return;
    navigator.clipboard.writeText(firmware.sketch);
    setCopiedSketch(true);
    setTimeout(() => setCopiedSketch(false), 2000);
  };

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
      {/* Header & Architecture Banner */}
      <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <img
            src="/images/iot-field-node.jpg"
            alt="ESP32 Field IoT Station"
            className="hidden h-20 w-28 rounded-xl object-cover ring-1 ring-emerald-200 dark:ring-emerald-700 sm:block"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                {mode === 'hardware_only' ? 'HARDWARE ONLY' : 'SIMULATION + HARDWARE READY'}
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200">
                ESP32 • Wi-Fi • MQTT • FastAPI • SQL/PostgreSQL
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
              IoT Sensor Network &amp; ESP32 Hardware Hub
            </h2>
            <p className="text-xs text-slate-500 dark:text-emerald-200/75">
              Monitor live ESP32 microcontroller nodes, Soil Moisture, DHT22, Soil pH, Rainfall &amp; ESP32-CAM crop vision. Simulated readings are explicitly tagged.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedZoneId}
            onChange={(e) => setSelectedZoneId(e.target.value)}
            className="rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100"
          >
            {sensors.map((s) => (
              <option key={s.zone_id} value={s.zone_id}>
                {s.zone_name} ({s.esp32.node_id})
              </option>
            ))}
          </select>
          <button
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Hardware Sensor Suite Cards for Selected Zone */}
      {activeNode && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <SensorHardwareCard
            icon={<Cpu className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
            name="ESP32 MCU"
            value={activeNode.esp32.node_id}
            sub={`RSSI ${activeNode.esp32.wifi_rssi} dBm • ${activeNode.esp32.battery_v}V`}
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
          <SensorHardwareCard
            icon={<Droplets className="h-5 w-5 text-sky-600 dark:text-sky-400" />}
            name="Soil Moisture"
            value={`${activeNode.readings?.soil_moisture ?? '--'}%`}
            sub="Capacitive Probe v1.2"
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
          <SensorHardwareCard
            icon={<Thermometer className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
            name="DHT22 Temp"
            value={`${activeNode.readings?.temperature ?? '--'}°C`}
            sub="Digital Air Probe"
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
          <SensorHardwareCard
            icon={<Wifi className="h-5 w-5 text-teal-600 dark:text-teal-400" />}
            name="DHT22 Humidity"
            value={`${activeNode.readings?.humidity ?? '--'}%`}
            sub="Relative Air RH"
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
          <SensorHardwareCard
            icon={<FlaskConical className="h-5 w-5 text-violet-600 dark:text-violet-400" />}
            name="Soil pH Probe"
            value={`${activeNode.readings?.soil_ph ?? '--'} pH`}
            sub="Analog BNC Electrode"
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
          <SensorHardwareCard
            icon={<CloudRain className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
            name="Rainfall Gauge"
            value={`${activeNode.readings?.rainfall_mm ?? 0} mm`}
            sub="Tipping Bucket IRQ"
            status={activeNode.esp32.status}
            isSimulated={activeNode.esp32.is_simulated}
            updated={activeNode.esp32.last_updated}
          />
        </div>
      )}

      {/* Sensor-Wise Charts + ESP32-CAM Crop Leaf Vision */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-7">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Sensor-Wise Telemetry History ({activeNode?.zone_name})
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-emerald-200/75">
            Combined Soil Moisture, DHT22 Temperature/Humidity &amp; Soil pH trend
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeNode?.history || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="time" tick={{ fill: axisTick, fontSize: 11 }} />
                <YAxis tick={{ fill: axisTick, fontSize: 11 }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="soil_moisture" name="Soil Moisture (%)" stroke="#0ea5e9" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="temperature" name="Temp (°C)" stroke="#f97316" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="soil_ph" name="Soil pH" stroke="#8b5cf6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ESP32-CAM Crop Leaf Vision */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
                <Camera className="h-4 w-4 text-emerald-500" />
                ESP32-CAM Crop Leaf Inspection
              </h3>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200">
                CV Health Analyzer
              </span>
            </div>
            <div className="mt-3 overflow-hidden rounded-xl border border-emerald-100 dark:border-emerald-800">
              <img
                src={activeNode?.camera_image || '/images/leaf-healthy.jpg'}
                alt="Crop Leaf Camera Feed"
                className="h-40 w-full object-cover"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                disabled={analyzingLeaf}
                onClick={() => handleAnalyzeCamera()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                <Camera className="h-3.5 w-3.5" />
                {analyzingLeaf ? 'Analyzing...' : 'Capture & Analyze Feed'}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100">
                <Upload className="h-3.5 w-3.5" />
                Upload Leaf Photo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAnalyzeCamera(f);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="mt-4 max-h-36 space-y-2 overflow-y-auto pr-1">
            {inspections.slice(0, 4).map((insp) => (
              <div
                key={insp.id}
                className="rounded-xl bg-stone-50 p-2.5 text-xs dark:bg-emerald-950/60"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span className="text-slate-800 dark:text-emerald-100">{insp.diagnosis}</span>
                  <span className={insp.health_score >= 80 ? 'text-emerald-600' : 'text-amber-500'}>
                    {insp.health_score}% ({insp.confidence}% conf)
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-emerald-200/75">{insp.notes}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ESP32 Hardware Integration: MQTT + HTTP Ingest + Firmware */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
              <Radio className="h-4 w-4 text-emerald-500" />
              Connect Real ESP32 Hardware (MQTT / HTTP)
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                mqttStatus?.connected
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-100 text-slate-600 dark:bg-emerald-800 dark:text-emerald-200'
              }`}
            >
              {mqttStatus?.connected ? 'MQTT Connected' : 'MQTT Standby'}
            </span>
          </div>

          <form onSubmit={handleSaveMqtt} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700 dark:text-emerald-100">
                MQTT Broker Host (e.g. broker.hivemq.com or local Mosquitto IP)
              </label>
              <input
                type="text"
                placeholder="broker.hivemq.com"
                value={brokerHost}
                onChange={(e) => setBrokerHost(e.target.value)}
                className="w-full rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 text-slate-900 outline-none focus:border-emerald-500 dark:border-emerald-700 dark:bg-emerald-950 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-emerald-100">Port</label>
                <input
                  type="number"
                  value={brokerPort}
                  onChange={(e) => setBrokerPort(Number(e.target.value))}
                  className="w-full rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 dark:border-emerald-700 dark:bg-emerald-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-emerald-100">Topic Prefix</label>
                <input
                  type="text"
                  value={topicPrefix}
                  onChange={(e) => setTopicPrefix(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 dark:border-emerald-700 dark:bg-emerald-950 dark:text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-500"
              >
                Save &amp; Connect MQTT
              </button>
              <button
                type="button"
                onClick={handleSimulateRealEsp32Packet}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-800/50 dark:text-emerald-100"
              >
                <Send className="h-3.5 w-3.5" />
                Test Hardware HTTP Ingest
              </button>
            </div>
          </form>

          {hwMessage && (
            <p className="rounded-xl bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
              {hwMessage}
            </p>
          )}
        </div>

        {/* ESP32 Arduino C++ Sketch */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-900 dark:text-white">
                <Code2 className="h-4 w-4 text-emerald-500" />
                ESP32 Arduino C++ Firmware ({selectedZoneId.toUpperCase()})
              </h3>
              <p className="text-xs text-slate-500 dark:text-emerald-200/75">
                Topic: <code className="font-mono text-emerald-700 dark:text-emerald-300">{firmware?.mqtt_topic}</code> • Fallback: <code className="font-mono">POST {firmware?.http_endpoint}</code>
              </p>
            </div>
            <button
              onClick={handleCopySketch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-600"
            >
              {copiedSketch ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSketch ? 'Copied!' : 'Copy Sketch'}
            </button>
          </div>
          <pre className="max-h-60 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] leading-relaxed text-emerald-300">
            <code>{firmware?.sketch || 'Loading firmware...'}</code>
          </pre>
        </div>
      </div>

      {/* Historical Readings Table + CSV Export */}
      <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Historical Sensor Telemetry Log
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-200/75">
              Stored in backend SQL database (PostgreSQL-compatible schema)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={historySourceFilter}
              onChange={(e) => setHistorySourceFilter(e.target.value)}
              className="rounded-xl border border-emerald-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100"
            >
              <option value="all">All Sources</option>
              <option value="simulation">Simulated Only</option>
              <option value="http_esp32">ESP32 HTTP Hardware</option>
              <option value="mqtt">MQTT Hardware</option>
            </select>
            <a
              href={`/api/sensors/export?zone_id=${selectedZoneId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-emerald-100 text-slate-500 dark:border-emerald-800 dark:text-emerald-200/70">
                <th className="py-2.5 pr-3">Timestamp</th>
                <th className="py-2.5 pr-3">Node</th>
                <th className="py-2.5 pr-3">Moisture</th>
                <th className="py-2.5 pr-3">Temp</th>
                <th className="py-2.5 pr-3">Humidity</th>
                <th className="py-2.5 pr-3">pH</th>
                <th className="py-2.5 pr-3">Rain</th>
                <th className="py-2.5">Source Tag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-50 dark:divide-emerald-800/40">
              {history.slice(0, 14).map((row) => (
                <tr key={row.id} className="hover:bg-emerald-50/40 dark:hover:bg-emerald-950/40">
                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 dark:text-emerald-200">
                    {new Date(row.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3 font-semibold">{row.node_id}</td>
                  <td className="py-2 pr-3 font-semibold text-sky-600 dark:text-sky-400">{row.soil_moisture}%</td>
                  <td className="py-2 pr-3">{row.temperature}°C</td>
                  <td className="py-2 pr-3">{row.humidity}%</td>
                  <td className="py-2 pr-3">{row.soil_ph}</td>
                  <td className="py-2 pr-3">{row.rainfall_mm} mm</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        row.is_simulated
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      {row.is_simulated ? 'SIMULATED' : `HARDWARE (${row.source})`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const SensorHardwareCard: React.FC<{
  icon: React.ReactNode;
  name: string;
  value: string;
  sub: string;
  status: string;
  isSimulated: boolean;
  updated: string | null;
}> = ({ icon, name, value, sub, status, isSimulated, updated }) => (
  <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm dark:border-emerald-800/60 dark:bg-emerald-900/30">
    <div className="flex items-center justify-between">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-800/60">
        {icon}
      </div>
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
          isSimulated
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200'
        }`}
      >
        {isSimulated ? 'SIMULATED' : 'LIVE HW'}
      </span>
    </div>
    <p className="mt-3 text-xs font-medium text-slate-500 dark:text-emerald-200/75">{name}</p>
    <p className="font-display text-lg font-bold text-slate-900 dark:text-white">{value}</p>
    <p className="text-[11px] text-slate-500 dark:text-emerald-300/70">{sub}</p>
    <div className="mt-2 flex items-center justify-between border-t border-emerald-50 pt-2 text-[10px] text-slate-400 dark:border-emerald-800/50">
      <span className="inline-flex items-center gap-1">
        <BatteryCharging className="h-3 w-3 text-emerald-500" />
        {status}
      </span>
      <span>{updated ? new Date(updated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--'}</span>
    </div>
  </div>
);
