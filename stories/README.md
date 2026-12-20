# Stories

Small, Jira-like stories. Each story is one small piece of work that can be finished and checked on its own.
They follow the build steps in `docs/IMPLEMENTATION_PLAN.md` (Section 7).

## Story ID format

`P<phase>.<step>-S<number>` — example: `P0.1-S2` means Phase 0, Step 0.1, Story 2.

## Story file format

Each story has:

- **Story:** "As a ..., I want ..., so that ..." (why it matters)
- **Tasks:** what to do
- **Done when:** how we check it is finished
- **Depends on:** which story must be done first

## Status values

`To Do` → `In Progress` → `Done`

## Index

| Step                   | File                                                     | Stories            | Status                   |
| ---------------------- | -------------------------------------------------------- | ------------------ | ------------------------ |
| 0.1 Project setup      | [P0.1-project-setup.md](P0.1-project-setup.md)           | P0.1-S1 to P0.1-S5 | Done                     |
| 0.2 Code quality tools | [P0.2-code-quality-tools.md](P0.2-code-quality-tools.md) | P0.2-S1            | Done                     |
| 0.3 Backend skeleton   | [P0.3-backend-skeleton.md](P0.3-backend-skeleton.md)     | P0.3-S1 to P0.3-S6 | In Progress (S1–S3 done) |
| 0.4 Database + Prisma  | _not written yet_                                        |                    |                          |
| 0.5 Test setup         | _not written yet_                                        |                    |                          |
| 0.6 Swagger            | _not written yet_                                        |                    |                          |
| 0.7 GitHub Actions     | _not written yet_                                        |                    |                          |
| 0.8 Frontend skeleton  | _not written yet_                                        |                    |                          |

Rule: do the stories in order. Do not start the next story until "Done when" of the current one is true.
