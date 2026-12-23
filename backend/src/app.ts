import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { createDocsRouter } from './docs/docs.routes';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import routes from './routes';

const app = express();

// Only when the API runs behind a proxy. Without this, every person would look like one IP.
if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

app.use(pinoHttp({ logger }));
// The docs page has its own security headers, so it is added before the strict ones below.
if (env.DOCS_ENABLED) {
  app.use('/api', createDocsRouter());
}

app.use(helmet());
// Only the frontend address(es) get the CORS allow header. Other websites get none.
app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, origin !== undefined && env.CORS_ORIGINS.includes(origin)),
  }),
);
app.use(express.json({ limit: '100kb' }));

app.use('/api/v1', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
