import { extendZodWithOpenApi, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

// Lets us write `.openapi('Name')` on Zod schemas. Import `z` from here (or import this
// file first) in any file that documents an endpoint.
extendZodWithOpenApi(z);

// Every module adds its endpoints to this one registry.
export const registry = new OpenAPIRegistry();

export { z };
