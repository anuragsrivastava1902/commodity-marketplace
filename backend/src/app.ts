import express from 'express';
import pinoHttp from 'pino-http';
import { logger } from './config/logger';

const app = express();

app.use(pinoHttp({ logger }));
app.use(express.json());

app.get('/', (_req, res) => {
  res.send('Commodity Marketplace API is running');
});

export default app;
