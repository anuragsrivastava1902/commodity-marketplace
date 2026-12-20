# How to Document an API Endpoint

Every endpoint must be documented in the same story that creates or changes it.
The documentation page is at **http://localhost:4000/api/docs** (start the backend with `npm run dev`).

**Rule:** a story that adds or changes an endpoint is **not done** until:

1. Swagger is updated, and
2. the Postman collection (`postman/commodity-marketplace.postman_collection.json`) is updated, and
3. a test checks that the real response matches the documentation.

## The idea

- The documentation is built from the same **Zod schemas** that check the requests. So the docs and the real rules stay the same.
- Each module has its own documentation file: `<module>.openapi.ts`.
- Shared parts (the standard success and error shapes, login, pagination) are in `backend/src/docs/shared.ts`. Do not copy them. Use them.

## 4 steps to document a new endpoint

Example: the health endpoint. Look at the real files in `backend/src/modules/health/`.

### Step 1 — Describe the data with a Zod schema (`<module>.schema.ts`)

```ts
import { z } from '../../docs/registry'; // import z from here, not from 'zod'
import { successResponseSchema } from '../../docs/shared';

export const healthDataSchema = z
  .object({
    status: z.literal('ok'),
    uptimeSeconds: z.number().int().min(0).openapi({ example: 12 }),
  })
  .openapi('HealthData'); // the name shown in Swagger

// The standard shape: { success: true, data: ... }
export const healthResponseSchema = successResponseSchema('HealthResponse', healthDataSchema);
```

- Use `.openapi({ example: ... })` to give an example value.
- For a list, use `listResponseSchema('ListingListResponse', listingSchema)`. It adds `meta` for pages.
- For a request body, make another schema (for example `createListingSchema`) and use it for both **checking the request** and **the docs**.

### Step 2 — Describe the endpoint (`<module>.openapi.ts`)

```ts
import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import { healthResponseSchema } from './health.schema';

registry.registerPath({
  method: 'get',
  path: '/api/v1/health',
  tags: ['Health'],
  summary: 'Check that the API is alive',
  description: 'Returns "ok" with the server time. Needs no login.',
  responses: {
    200: {
      description: 'The API is working',
      content: { 'application/json': { schema: healthResponseSchema } },
    },
    500: errorRef('InternalError'),
  },
});
```

- Endpoints that need login: add `security: [{ bearerAuth: [] }]` and the `401` and `403` responses (`errorRef('Unauthorized')`, `errorRef('Forbidden')`).
- Endpoints with a body: add `request: { body: { content: { 'application/json': { schema: yourSchema } } } }` and the `400` response (`errorRef('ValidationError')`).
- Endpoints with an id in the URL: use `/api/v1/listings/{id}` in `path` and add `request: { params: z.object({ id: z.string().uuid() }) }`.
- Lists: add `request: { query: paginationQuerySchema }` (from `shared.ts`).

### Step 3 — Register the module

In `backend/src/docs/modules.ts` add one line:

```ts
import '../modules/health/health.openapi';
```

If it is a new module, also add a tag in `backend/src/docs/openapi.ts` (the `tags` list).

### Step 4 — Check it

1. Open http://localhost:4000/api/docs. Find your endpoint. Press **Try it out → Execute**.
2. Add the request to the Postman collection.
3. Write a test that checks the real response with your schema:

```ts
const res = await request(app).get('/api/v1/health');
const result = healthResponseSchema.safeParse(res.body);
expect(result.error?.issues ?? []).toEqual([]);
```

4. Run `npm run lint`, `npm run typecheck` and `npm test`. A test (`openapi.test.ts`) also checks that the whole document is valid.

## Useful to know

- `http://localhost:4000/api/docs.json` is the raw document. In Postman: **Import → Link** with this URL.
- The page is on by default in development. It is **off in production** unless you set `DOCS_ENABLED=true`.
- Error codes (like `NOT_FOUND`) are part of the documentation. The website uses them to show messages in English or Hindi.
