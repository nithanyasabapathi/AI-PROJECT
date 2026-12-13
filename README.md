# BUSMIND AI — Rathinam Technical Campus Bus Management System

A full-stack, role-based college transportation management platform built for **Rathinam Technical Campus, Coimbatore, Tamil Nadu, India**.

## Tech Stack
- **Frontend**: React 18, TypeScript, Tailwind CSS, Leaflet (OpenStreetMap), Recharts, Lucide Icons, `qrcode.react`, `html5-qrcode`
- **Backend**: Node.js, Express, TypeScript, JWT + bcryptjs RBAC, Server-Sent Events (SSE) for real-time updates
- **Database**: SQLite (`better-sqlite3`, zero-config local persistence) + Production PostgreSQL/Supabase schema with Row Level Security (`database/supabase_schema.sql`)

## Quick Start

```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000`

## Demo Credentials
| Role | Email | Password |
|---|---|---|
| **Student** | `721824104001@rathinam.in` | `Student@123` |
| **Admin** | `transport.admin@rathinam.in` | `Admin@123` |
| **Driver** | `driver1@rathinam.in` | `Driver@123` |

> **Demo Data Notice**: Demo students are marked `is_demo = 1`. Administrators can click **Clear Demo Data** in the Admin Console to replace sample data with actual college records.

## Optional Configuration (`server/.env`)
Copy `server/.env.example` to `server/.env`:
1. **AI Assistant**: Set `GEMINI_API_KEY` or `OPENAI_API_KEY`. Without a key, the assistant clearly reports that configuration is required instead of faking responses.
2. **Supabase / PostgreSQL**: Run `database/supabase_schema.sql` in your Supabase SQL Editor (includes all 16 tables, indexes, and RLS policies).
