import { Router } from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './openapi';

// Serves the API documentation:
//   GET /api/docs       the Swagger page
//   GET /api/docs.json  the raw OpenAPI document (Postman can import it)
export function createDocsRouter() {
  const document = buildOpenApiDocument();
  const router = Router();

  // The Swagger page needs a looser Content Security Policy than the API.
  // This applies to the docs URLs only. Everything else keeps the strict settings.
  const docsSecurity = helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'script-src': ["'self'", "'unsafe-inline'"],
        'upgrade-insecure-requests': null,
      },
    },
  });

  router.get('/docs.json', docsSecurity, (_req, res) => {
    res.json(document);
  });
  router.use('/docs', docsSecurity, swaggerUi.serve, swaggerUi.setup(document));

  return router;
}
