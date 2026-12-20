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

| Folder               | What is inside                      |
| -------------------- | ----------------------------------- |
| `docs/`              | PRD and implementation plan         |
| `stories/`           | Small work items (Jira-like)        |
| `backend/`           | API server (Express + TypeScript)   |
| `frontend/`          | Website (React + Vite + TypeScript) |
| `postman/`           | Postman collections for API testing |
| `.github/workflows/` | Automatic checks that run on GitHub |

## How to run

You need **Node.js 20 or newer** and **Git**. (PostgreSQL 16 is needed later, from Step 0.4.)

1. Get the code and go into the folder:
   ```bash
   git clone git@github-personal:anuragsrivastava1902/commodity-marketplace.git
   cd commodity-marketplace
   ```
2. Install everything (root, backend and frontend):
   ```bash
   npm run install:all
   ```
3. Make your own settings file for the backend:
   ```bash
   cp backend/.env.example backend/.env
   ```
4. Start both apps:
   ```bash
   npm run dev
   ```
5. Open them:
   - Backend health check: http://localhost:4000/api/v1/health (shows `"status": "ok"`)
   - Frontend: http://localhost:5173 (shows the heading `Village Commodity Marketplace`)

Other commands:

| Command               | What it does                          |
| --------------------- | ------------------------------------- |
| `npm run dev`         | Starts backend and frontend together  |
| `npm run build`       | Builds both apps                      |
| `npm run install:all` | Installs packages in all three places |

Note: `backend/.env` is for your own computer only. It is ignored by Git and must never be saved to GitHub.

## Code quality

| Command                | What it does                                           |
| ---------------------- | ------------------------------------------------------ |
| `npm run lint`         | Checks backend and frontend code for mistakes (ESLint) |
| `npm run format`       | Fixes the style of all files (Prettier)                |
| `npm run format:check` | Only checks the style, changes nothing                 |

Run `npm run lint` and `npm run format:check` before you commit.
