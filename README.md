# Village Commodity Marketplace

A website where farmers, collection centres, traders and dairies can post what they have to sell, find buyers, and agree on prices. We start with **milk**, and the system is built so other commodities (wheat, garlic, potato...) can be added later.

## Tech stack

- Frontend: React, TypeScript, Tailwind CSS
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL with Prisma
- Login: phone number + password (JWT)
- Tests: Vitest + Supertest
- Quality: ESLint, Prettier, GitHub Actions

## Documents

- [Product Requirements (PRD)](docs/PRD.md) — what we are building and why
- [Implementation Plan](docs/IMPLEMENTATION_PLAN.md) — how we build it, step by step
- [Stories](stories/README.md) — small tasks that follow the plan

## Folders

| Folder | What is inside |
|---|---|
| `docs/` | PRD and implementation plan |
| `stories/` | Small work items (Jira-like) |
| `backend/` | API server (coming in story P0.1-S3) |
| `frontend/` | Website (coming in story P0.1-S4) |
| `postman/` | Postman collections for API testing |
| `.github/workflows/` | Automatic checks that run on GitHub |

## How to run

_Coming soon. We will fill this in as the backend and frontend become ready (stories P0.1-S3 to P0.1-S5)._
