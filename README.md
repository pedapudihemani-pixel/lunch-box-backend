# Lunch Box Vizag — Backend (NestJS) & Admin Panel

Complete A-to-Z implementation for **Lunch Box Vizag** (`dabbawala_customer` & `dabbawala_delivery`) with a NestJS REST API and a React Admin Panel styled with brand color `#22244A` (`Color(0xFF22244A)`).

## Project Structure

- `backend/` — NestJS API (`/api/v1`) + Swagger Docs (`/api/docs`) + Persistent JSON DB (`backend/data/lunchbox-db.json`)
- `admin-panel/` — React + Vite + TypeScript Admin Dashboard (`#22244A` theme)

## Quick Start

### 1. Start the NestJS Backend
```powershell
cd backend
npm install
npm run start:dev
```
- API Base URL: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/api/docs`

### 2. Start the Admin Panel
```powershell
cd admin-panel
npm install
npm run dev
```
- Admin Panel URL: `http://localhost:5173`
- Default Admin Login: `admin@lunchboxvizag.in` / `admin123`

## Demo Auth Credentials (Flutter Apps)
- **Customer App (`dabbawala_customer`)**: Phone `+91 98765 43210`, OTP `1234`
- **Delivery Partner App (`dabbawala_delivery`)**: Phone `+91 98765 43210`, OTP `1234`
