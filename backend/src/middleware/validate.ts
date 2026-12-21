import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../utils/errors';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

// Each problem sent to the client. The website shows text in the chosen language from `code`.
export interface FieldProblem {
  field: string;
  code: string;
}

// Our schemas put a CODE in capital letters as the message (for example "TOO_SHORT").
// Any other message (for example from a built-in Zod rule) becomes the general code "INVALID".
function toCode(message: string): string {
  return /^[A-Z][A-Z0-9_]*$/.test(message) ? message : 'INVALID';
}

// Checks body, query and params with Zod. On a problem it sends the standard
// 400 VALIDATION_ERROR with the list of fields. On success:
// - req.body is replaced by the cleaned body (unknown fields are removed),
// - query and params go to req.validated (Express does not let us replace them).
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const problems: FieldProblem[] = [];

    function check(part: 'body' | 'query' | 'params', schema: ZodType | undefined, value: unknown) {
      if (!schema) return undefined;
      const result = schema.safeParse(value);
      if (result.success) return result.data;
      for (const issue of result.error.issues) {
        problems.push({ field: issue.path.join('.'), code: toCode(issue.message) });
      }
      return undefined;
    }

    // With no body, Express leaves req.body empty. We treat it as an empty object.
    const body = check('body', schemas.body, req.body ?? {});
    const query = check('query', schemas.query, req.query);
    const params = check('params', schemas.params, req.params);

    if (problems.length > 0) {
      return next(new ValidationError('Some values are not valid', problems));
    }

    if (schemas.body) req.body = body;
    req.validated = { query, params };
    next();
  };
}
