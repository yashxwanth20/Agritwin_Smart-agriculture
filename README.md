# AgriTwin – AI-Based Digital Twin for Smart Agriculture

Full-stack smart farming management platform combining **IoT telemetry (ESP32 + Wi-Fi + MQTT/HTTP)**, **3D Virtual Farm Digital Twin (Three.js)**, **Automated Irrigation Control**, and **AI Soil Moisture Forecasting (Random Forest Regressor)**.

## Architecture
- **Frontend (`frontend/`)**: React 18, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Three.js (`OrbitControls`).
- **Backend (`backend/`)**: FastAPI, SQLAlchemy (SQLite by default, PostgreSQL-ready via `DATABASE_URL`), WebSocket live stream (`/ws/telemetry`), `paho-mqtt` bridge, NumPy 24-tree Random Forest Regressor.

## Running Locally

### 1. Start FastAPI Backend
```powershell
cd backend
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Optional PostgreSQL & MQTT environment variables:
- `DATABASE_URL=postgresql://user:pass@localhost:5432/agritwin`

### 2. Start Frontend Dev Server
```powershell
cd frontend
npm run dev
```
Open `http://localhost:5173`.

## Connecting Real ESP32 Hardware
1. Navigate to **IoT Sensors** in the sidebar.
2. Configure your MQTT broker host/port (subscribes to `agritwin/farm1/+/telemetry`) or point your ESP32 HTTP client to `POST /api/iot/ingest`.
3. Copy the generated **ESP32 Arduino C++ Sketch** directly from the UI.
4. Hardware packets are automatically tagged `is_simulated=false` to distinguish them from simulated telemetry.
