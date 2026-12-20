import SwaggerParser from '@apidevtools/swagger-parser';
import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from './openapi';

describe('OpenAPI document', () => {
  it('is a valid OpenAPI 3 document', async () => {
    const doc = buildOpenApiDocument();

    // validate() also checks that every $ref points to something that exists.
    await expect(SwaggerParser.validate(structuredClone(doc) as never)).resolves.toBeDefined();
  });

  it('has the shared building blocks', () => {
    const doc = buildOpenApiDocument();

    expect(doc.info.title).toBe('Commodity Marketplace API');
    expect(Object.keys(doc.components?.responses ?? {})).toEqual(
      expect.arrayContaining([
        'ValidationError',
        'Unauthorized',
        'Forbidden',
        'NotFound',
        'Conflict',
        'TooManyRequests',
        'InternalError',
      ]),
    );
    expect(doc.components?.securitySchemes).toHaveProperty('bearerAuth');
    expect(doc.components?.schemas).toHaveProperty('ErrorResponse');
    expect(doc.components?.schemas).toHaveProperty('PaginationMeta');
  });
});
