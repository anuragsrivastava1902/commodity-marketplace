import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import * as service from './sellers.service';

// Public: `req.user` is empty for a visitor.
export async function getSeller(req: Request, res: Response) {
  const { id } = req.validated?.params as { id: string };
  return sendSuccess(res, await service.getSeller(req.user?.id, id));
}
