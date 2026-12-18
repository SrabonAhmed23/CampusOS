# CampusOS

An AI-powered, modular **Campus Management Operating System** built first for the **Department of CSE**, designed with OOP/OOAD principles and permission-aware Agentic AI.

## Team & Ownership
| Member | Role | Primary Folder |
|---|---|---|
| **Srabon** | Team Lead, AI Agents & Infrastructure | `ai-service/`, `docker-compose.yml`, `docs/` |
| **Rashni** | Backend & Database Lead (Django + DRF) | `backend/` |
| **Rafiu** | Frontend & UX Lead (Next.js + TypeScript) | `frontend/` |

## Architecture
- **Frontend (`http://localhost:3000`):** Next.js 15 + TypeScript + Tailwind CSS
- **Core Backend (`http://localhost:8000`):** Django 5 + Django REST Framework + SimpleJWT
- **AI Agent Service (`http://localhost:8001`):** FastAPI + LangGraph + Gemini API (calls Django with the user's JWT so agents respect RBAC)
- **Database & Queue:** PostgreSQL 16 + `pgvector` + Redis 7 (via `docker-compose.yml`, with SQLite fallback for quick local dev)

## Quick Start (All 3 Services)
See `docs/IMPLEMENTATION_GUIDE.md` for full installation, environment setup, and API connection instructions.