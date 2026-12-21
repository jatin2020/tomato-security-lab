# Tomato — Researcher Setup Guide

Follow these steps to clone and run **Tomato** locally for security research and testing.

---

## 1. Prerequisites

Ensure the following tools are installed on your machine:

- **Git**
- **Docker** and **Docker Compose (v2+)** (`docker compose`)
- *(Optional, for running without Docker or running local tests)*: **Python 3.12+** and **Node.js 22+ / npm**

Ensure these local ports are available before starting:

| Port | Service |
|---|---|
| `3000` | Next.js Web Storefront |
| `8000` | FastAPI Backend API |
| `5433` | PostgreSQL Database (host mapping to container port `5432`) |
| `8025` | Mailpit Web UI (Email OTP Inbox) |
| `1025` | Mailpit SMTP Server |

---

## 2. Clone the Repository

```bash
git clone <REPOSITORY_URL>
cd <REPOSITORY_DIRECTORY>
```

> Replace `<REPOSITORY_URL>` and `<REPOSITORY_DIRECTORY>` with the Git remote URL and folder name provided to you.

---

## 3. Start the Application with Docker Compose (Recommended)

`docker-compose.yml` already ships with working defaults for PostgreSQL, backend API, frontend storefront, and Mailpit. You do **not** need to create or edit a `.env` file to get started.

Build and start all containers in the background:

```bash
docker compose up --build -d
```

Wait until all containers are running and healthy:

```bash
docker compose ps
```

You should see four services:
- `tomato-db` (`healthy`)
- `tomato-backend` (`healthy`)
- `tomato-frontend` (`running` / `started`)
- `tomato-mailpit` (`running`)

---

## 4. Access Services

Once the stack is up, open:

- **Tomato Web App**: http://localhost:3000
- **Backend API Root & Health**: http://localhost:8000/health
- **API Documentation (Swagger UI)**: http://localhost:8000/docs
- **Mailpit Inbox (Email OTPs)**: http://localhost:8025
- **PostgreSQL (Host Connection)**: `localhost:5433` (Database: `tomato`, User: `tomato`, Password: `tomato_pass`)

---

## 5. Logging In & Retrieving Email OTPs

Tomato uses 2-step authentication (**Password + 6-Digit Email OTP**):

1. Open **http://localhost:3000/login**.
2. Sign in either with a newly created account from **http://localhost:3000/signup** or the pre-seeded demo account:
   - **Email**: `demo@tomato.in`
   - **Password**: `Tomato@123`
3. When prompted for the verification code, open **Mailpit** at **http://localhost:8025** to view the email containing your 6-digit OTP and enter it to complete sign-in.

> **Tip**: You can also inspect Mailpit emails programmatically via its HTTP API at `http://localhost:8025/api/v1/messages`.

---

## 6. Optional: Local Development Without Docker

If you prefer running the backend or frontend directly on your host:

### Backend (FastAPI)

Start PostgreSQL (or run just the DB + Mailpit containers via `docker compose up -d db mailpit`), then set up a Python virtual environment:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Run the API server (adjust `DATABASE_URL` and `SMTP_HOST` if connecting from the host to Dockerized Postgres/Mailpit):

```bash
DATABASE_URL=postgresql+psycopg://tomato:tomato_pass@localhost:5433/tomato \
SMTP_HOST=localhost \
SMTP_PORT=1025 \
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Run the backend functional test suite:

```bash
cd backend
.venv/bin/python -m pytest -v
```

### Frontend (Next.js)

```bash
cd frontend
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev
```

---

## 7. Useful Management Commands

- **Stream service logs**:
  ```bash
  docker compose logs -f
  ```
- **Stop all containers (keeps database data)**:
  ```bash
  docker compose down
  ```
- **Full reset (wipes PostgreSQL data and re-seeds fresh on next startup)**:
  ```bash
  docker compose down -v
  docker compose up --build -d
  ```

---

## 8. Troubleshooting

- **Port already in use**: Stop any conflicting local service on ports `3000`, `8000`, `5433`, `8025`, or `1025`, or override `POSTGRES_HOST_PORT` before starting Compose.
- **OTP email not arriving**: Check `docker compose logs backend` and confirm `tomato-mailpit` is running on port `1025` / `8025`.
- **Stale container state during testing**: Run `docker compose down -v && docker compose up --build -d` to restore a clean seeded PostgreSQL database.
