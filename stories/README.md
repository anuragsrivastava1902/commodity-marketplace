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

| Step                      | File                                                     | Stories            | Status |
| ------------------------- | -------------------------------------------------------- | ------------------ | ------ |
| 0.1 Project setup         | [P0.1-project-setup.md](P0.1-project-setup.md)           | P0.1-S1 to P0.1-S5 | Done   |
| 0.2 Code quality tools    | [P0.2-code-quality-tools.md](P0.2-code-quality-tools.md) | P0.2-S1            | Done   |
| 0.3 Backend skeleton      | [P0.3-backend-skeleton.md](P0.3-backend-skeleton.md)     | P0.3-S1 to P0.3-S6 | Done   |
| 0.4 Database + Prisma     | [P0.4-database-prisma.md](P0.4-database-prisma.md)       | P0.4-S1 to P0.4-S4 | Done   |
| 0.5 Test setup            | [P0.5-test-setup.md](P0.5-test-setup.md)                 | P0.5-S1 to P0.5-S3 | Done   |
| 0.6 Swagger               | [P0.6-swagger.md](P0.6-swagger.md)                       | P0.6-S1 to P0.6-S3 | Done   |
| 0.7 GitHub Actions        | [P0.7-github-actions.md](P0.7-github-actions.md)         | P0.7-S1 to P0.7-S3 | Done   |
| 0.8 Frontend skeleton     | [P0.8-frontend-skeleton.md](P0.8-frontend-skeleton.md)   | P0.8-S1 to P0.8-S5 | Done   |
| 1.1 Auth                  | [P1.1-auth.md](P1.1-auth.md)                             | P1.1-S1 to P1.1-S9 | Done   |
| 1.2 Users and roles       | [P1.2-users-and-roles.md](P1.2-users-and-roles.md)       | P1.2-S1 to P1.2-S5 | Done   |
| 1.3 Locations             | [P1.3-locations.md](P1.3-locations.md)                   | P1.3-S1 to P1.3-S6 | Done   |
| 1.4 My business           | [P1.4-organisations.md](P1.4-organisations.md)           | P1.4-S1 to P1.4-S4 | Done   |
| 1.5 Units and commodities | [P1.5-commodities.md](P1.5-commodities.md)               | P1.5-S1 to P1.5-S6 | Done   |
| 1.6 Listings              | [P1.6-listings.md](P1.6-listings.md)                     | P1.6-S1 to P1.6-S9 | Done   |
| 1.7 Marketplace browse    | [P1.7-marketplace.md](P1.7-marketplace.md)               | P1.7-S1 to P1.7-S6 | Done   |

| 2.1 Price filter | [P2.1-price-filter.md](P2.1-price-filter.md) | P2.1-S1 to P2.1-S3 | To Do |
| 2.2 Seller profile | [P2.2-seller-profile.md](P2.2-seller-profile.md) | P2.2-S1 to P2.2-S3 | Done |
| 2.3 Listing expiry | [P2.3-expiry.md](P2.3-expiry.md) | P2.3-S1 to P2.3-S5 | Done |
| 2.4 Closed listings | [P2.4-history.md](P2.4-history.md) | P2.4-S1 to P2.4-S2 | Done |
| 2.5 Buyer requirements | [P2.5-buyer-requirements.md](P2.5-buyer-requirements.md) | P2.5-S1 to P2.5-S5 | Done |
| 2.6 Requirements website | [P2.6-buyer-requirements-website.md](P2.6-buyer-requirements-website.md) | P2.6-S1 to P2.6-S5 | Done |
| UI refresh | [UI-ui-refresh.md](UI-ui-refresh.md) | UI-S1 to UI-S15 | Part 1 (S1 to S4) Done, waiting for the owner to check on a phone; S5, S7, S8, S9, S10, S11, S12, S13, S14 and S15 (detail pages, owner pages, forms, list pages, My business, My account, Marketplace, Home, Filters sheet) done in code (browser check open); S6: counts per status done, the other items not wanted for now |

Rule: every story that adds or changes behaviour must include its tests (from Step 0.6 on; the frontend has its own tests since Step 0.8).

Rule: a story that adds or changes an endpoint is not done until Swagger and the Postman collection are updated (see `docs/HOW_TO_DOCUMENT_AN_API.md`).

Rule: do the stories in order. Do not start the next story until "Done when" of the current one is true.
