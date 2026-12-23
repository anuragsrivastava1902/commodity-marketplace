# DR-01 — Repository assessment for deployment

**Status:** Done (waiting for the owner's review)
**Depends on:** nothing
**Result document:** [docs/deployment/repository-assessment.md](../../docs/deployment/repository-assessment.md)

## Objective

Find out, in plain words, what is ready and what is missing to put the app on Render (website + API) and Neon (database) for a small beta. Change nothing.

## Background

The app runs only on the owner's PC. The owner wants a **beta** for invited users, and maybe some real businesses. Budget is zero for now. The owner will move to paid plans later, and maybe to their own domain.

Owner's decisions (23 Dec 2026):

- Start with a **fresh, empty** database. Nothing is copied from the PC.
- The owner creates the Render and Neon accounts. We guide every click.
- The default `onrender.com` address is fine now. A move to an own domain must not break the app.
- A `pg_dump` backup script is planned, and a plan to move to a paid plan.
- Every push to `main` auto-deploys. Changes reach `main` only through pull requests that pass CI.
- Only this assessment now. The other stories are written later, one at a time.

## Scope

- Read the backend, the frontend, the scripts, the migrations and the CI file.
- List what is already good, what must change, and what only the owner can do.
- Explain the free-plan limits and what they mean for this app.
- Propose the order of the next steps.

## Out of scope

- Any code change, any account creation, any real deployment.
- Any database action on Neon.

## Files

- Created: `docs/deployment/repository-assessment.md`, this file.
- Read only: `backend/src/config/*`, `backend/src/server.ts`, `backend/src/app.ts`, `backend/package.json`, `backend/prisma.config.ts`, `backend/scripts/*`, `frontend/src/config/env.ts`, `.github/workflows/ci.yml`.

## Acceptance criteria

- [x] The document is in simple English, with no unexplained jargon.
- [x] It says clearly whether the plan is possible (yes, for a beta).
- [x] Every "must fix" item says why, and how big the work is.
- [x] It says which tasks only the owner can do.
- [x] It covers the free-plan limits (sleeping API, sleeping database, limited recovery).
- [x] It explains how to move to an own domain without breaking the app.
- [x] It lists open questions.

## Testing requirements

None (documents only). `npm run format:check` must pass.

## Definition of Done

The owner has read the document, answered the open questions, and approved the next step.

## Risks and rollback

No risk. Only two new text files. Rollback: delete them.
