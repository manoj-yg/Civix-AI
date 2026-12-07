# CIVIX AI — Infrastructure Intelligence Platform

CIVIX AI is an end-to-end **Multi-Asset Infrastructure Intelligence Platform** for automated defect detection, pixel-level segmentation, severity scoring, predictive maintenance forecasting, GIS spatial mapping, and tamper-evident blockchain audit logging.

---

## Key Capabilities

- **Multi-Asset Vision & Detection** — Supports road damage (potholes, longitudinal/transverse/alligator cracks), bridges/corrosion, streetlights, and pedestrian/pavement defects using YOLO-family models (`YOLOv8`, `YOLOv11`, `YOLOE`, `YOLOR`).
- **Pixel-Level Defect Segmentation** — PyTorch ResNet18-UNet segmentation (`UNet_Defect_Segmentation.pth`) for damaged area estimation.
- **Multimodal Severity & Predictive Maintenance** — XGBoost severity classification (`xgboost_severity.json`) and PyTorch LSTM Remaining Useful Life (RUL) / maintenance window forecasting (`lstm_maintenance.pt`).
- **Engineering Recommendations & Budget Estimation** — Automated remediation guidance and CPWD/BBMP-aligned cost estimation (`backend/app/services/budget_service.py`).
- **GIS & Spatial Analytics** — PostGIS-backed spatial queries (`/api/v1/gis/nearby-defects`, `/api/v1/gis/severity-heatmap`) with automatic local SQLite fallback when offline.
- **Blockchain Audit Trail** — SHA-256 canonical inspection hashing with Web3 / Polygon Amoy testnet support or local mock mode.
- **Federated Learning** — Flower (`flwr`) decentralized municipal node training support without transmitting raw image datasets.
- **Real-Time & Async Processing** — WebSocket live camera scanning (`/ws/realtime`) and background AI inspection jobs (`/api/v1/jobs/{job_id}`).
- **Reporting & Exports** — PDF engineering reports (`/api/v1/reports/pdf/{inspection_id}`), CSV, and JSON exports.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, SQLAlchemy 2.0, GeoAlchemy2, Alembic, Pydantic v2 |
| **AI / ML** | PyTorch, Ultralytics (YOLOv8/v11/YOLOE), OpenCV, XGBoost, Flower (`flwr`) |
| **Database & Cache** | PostgreSQL 15+ with PostGIS 3+ (Neon Cloud or local, with SQLite fallback), Redis |
| **Frontend** | React 18, Vite 5, Tailwind CSS, React Router v6, TanStack Query, Leaflet / React-Leaflet, Recharts, Axios |
| **Blockchain** | Web3.py, Solidity (`InspectionAudit.sol`), Polygon Amoy Testnet / Mock provider |

---

## Project Structure

```text
Civix-AI/
├── backend/
│   ├── app/
│   │   ├── ai/                 # Detection, segmentation, severity, prediction & unified pipeline
│   │   ├── api/                # REST & WebSocket routers (/api/v1/* and legacy compatibility)
│   │   ├── blockchain/         # Web3 & SHA-256 audit logging services
│   │   ├── core/               # Config, security, exceptions
│   │   ├── db/                 # SQLAlchemy session, PostGIS/SQLite fallback, seeders
│   │   ├── middleware/         # Security headers, rate limiting, correlation IDs
│   │   ├── models/             # ORM models
│   │   ├── repositories/       # Data access layer
│   │   ├── schemas/            # Pydantic request/response schemas
│   │   ├── services/           # AI, GIS, budget, report, notification services
│   │   └── workers/            # Background AI inspection pipeline tasks
│   ├── alembic/                # Database migrations
│   ├── tests/                  # Automated pytest suite
│   ├── docker-compose.yml      # Containerized stack (Backend, Worker, Redis, PostGIS)
│   └── requirements.txt
├── frontend/
│   ├── src/                    # React pages (Admin, Field, Auth), API clients, components
│   ├── package.json
│   └── vite.config.js          # Vite dev server (proxies /api and /ws to :8000)
├── models/                     # Trained weights (.pt, .pth, .json) and evaluation metrics
├── training/                   # Training scripts for UNet, XGBoost, LSTM, YOLOE embeddings
├── run_app.py                  # Unified local launcher (FastAPI + Vite)
├── server.py                   # Root FastAPI ASGI entrypoint
├── package.json                # Root scripts (dev, start, build)
└── SETUP_GUIDE.md              # Detailed environment & database setup guide
```

---

## Quick Start

### Prerequisites

- **Python 3.11+** (3.12 supported)
- **Node.js 20+** and **npm**
- *(Optional)* **PostgreSQL 15+ with PostGIS 3+** and **Redis** (the backend automatically falls back to a local SQLite database in `temp/civix_ai.db` if PostgreSQL is unreachable)

### 1. Configure Environment

Create or update `backend/.env` (see [SETUP_GUIDE.md](SETUP_GUIDE.md) for the full environment variable reference).

### 2. Install Dependencies

```powershell
# Backend
pip install -r backend/requirements.txt

# Frontend
npm --prefix frontend install
```

### 3. Run the Application

Start the backend and frontend servers from the repository root:

```powershell
# Terminal 1 — FastAPI Backend (http://127.0.0.1:8000)
python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — Vite React Frontend (http://localhost:5173)
npm --prefix frontend run dev
```

Or use the root launcher:

```powershell
python run_app.py
```

### 4. Access the Platform

- **Frontend UI:** http://localhost:5173
- **Interactive API Docs (Swagger):** http://127.0.0.1:8000/docs
- **ReDoc:** http://127.0.0.1:8000/redoc
- **Health / Readiness:** http://127.0.0.1:8000/api/v1/health/ready

---

## Key API Endpoints (`/api/v1`)

| Category | Endpoint | Method | Description |
| :--- | :--- | :--- | :--- |
| **Health** | `/api/v1/health` | `GET` | Service & model status |
| **Health** | `/api/v1/health/ready` | `GET` | Readiness probe (DB & AI pipeline) |
| **Auth** | `/api/v1/auth/register` | `POST` | Register a new user |
| **Auth** | `/api/v1/auth/login` | `POST` | JWT authentication |
| **Inspections** | `/api/v1/inspections` | `POST` | Create inspection with GPS coordinates |
| **Inspections** | `/api/v1/inspections/{id}/media` | `POST` | Upload media & trigger AI pipeline |
| **Jobs** | `/api/v1/jobs/{job_id}` | `GET` | Poll background AI job status |
| **GIS** | `/api/v1/gis/nearby-defects` | `GET` | Spatial radius query |
| **GIS** | `/api/v1/gis/severity-heatmap` | `GET` | Weighted GIS heatmap data |
| **Reports** | `/api/v1/reports/pdf/{inspection_id}` | `GET` | Download PDF engineering report |
| **Blockchain** | `/api/v1/blockchain/verify/{inspection_id}` | `GET` | Verify SHA-256 on-chain audit hash |
| **Admin** | `/api/v1/admin/stats` | `GET` | Platform analytics & metrics |

---

## Running Tests

```powershell
cd backend
pytest
```

---

## Docker Deployment

```powershell
cd backend
docker-compose up --build -d
```
