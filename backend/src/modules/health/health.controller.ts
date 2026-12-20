import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import { getHealth } from './health.service';

export function checkHealth(_req: Request, res: Response) {
  return sendSuccess(res, getHealth());
}
