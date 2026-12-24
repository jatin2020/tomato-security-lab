# Tomato — Full-Stack Food Delivery Application

Tomato is a Zomato-inspired food delivery web application built with **Next.js (TypeScript + Tailwind CSS)**, **FastAPI**, **PostgreSQL**, **Docker**, and **Razorpay** payments. This clean, fully functional baseline is ready for Phase 2 OWASP Top 10 security lab scenarios.

## Features
- **20 Restaurant Brands**:
  - 7 brands populated directly from `Menu/Menu.xlsx` (**Homely**, **Istah**, **Khichdi In A Bowl**, **Mealy**, **Sassy Indian**, **The Bowl Company**, **Yum Biryani Bowls**) using logos from `Brand logos /`.
  - 2 additional local logo brands (**MOPP - Mad Over Parathas & Pakodas**, **Navaras Foods**) with curated menus.
  - 11 popular brands (**Domino's Pizza**, **KFC**, **Burger King**, **Taco Bell**, **Dunkin' Donuts**, **Popeyes**, **Haldiram's**, **Subway**, **Chaayos**, **Baskin Robbins**, **Behrouz Biryani**) with curated menus.
  - All item prices are denominated in Indian Rupees (**₹99 – ₹699**).
- **Customer Auth & Persistence**: Sign up, 2-step **Password + Email OTP** login (`HMAC-SHA256` hashed 6-digit OTPs with expiry, attempt limits, and resend cooldown), update profile/address, and inspect past & active orders persisted in PostgreSQL.
  - Pre-seeded demo account: `demo@tomato.in` / `Tomato@123` (includes 3 historical `DELIVERED` orders; retrieve the login OTP from Mailpit or your configured SMTP inbox).
- **Dynamic Location Detection**: Uses browser Geolocation + reverse geocoding (`/api/location/reverse`) to detect the user's current city and locality, syncs across navbar, signup, profile, and checkout, with manual city selection fallback.
- **Cart & Razorpay Checkout**: Multi-item cart with single-restaurant guard, promo code `TOMATO50` (₹50 off orders ₹249+), **Razorpay Test Checkout** with server-side order creation and HMAC-SHA256 verification, plus Cash on Delivery (COD).
- **5-Minute Live Order Tracking & Delivery Notification**:
  - Live route map SVG, 1-second countdown timer, and 5-stage progress stepper (`CONFIRMED` → `PREPARING` → `PICKED_UP` → `OUT_FOR_DELIVERY` → `DELIVERED`).
  - Backend background worker automatically marks active orders `DELIVERED` after 5 minutes (300 seconds) and emits a persistent `ORDER_DELIVERED` notification (displayed as an in-app toast, navbar bell badge, and optional browser notification).

## Quick Start with Docker

```bash
docker compose up --build -d
```

- **Frontend (Tomato App)**: http://localhost:3000
- **Backend API & Swagger Docs**: http://localhost:8000/docs
- **Mailpit Email OTP Inbox (local SMTP test UI)**: http://localhost:8025
- **PostgreSQL**: `localhost:5433` (host port) / `db:5432` (Docker network, db: `tomato`, user: `tomato`)

> To use a real SMTP provider (Gmail, Outlook, etc.) instead of Mailpit, update `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_USE_TLS=true` in `.env` and recreate the backend container.

## Running Automated Backend Tests

```bash
cd backend
.venv/bin/python -m pytest -v
```

## License

This project is licensed under the [MIT License](LICENSE).
