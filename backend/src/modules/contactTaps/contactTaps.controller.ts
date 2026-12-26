import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { CreateTapBody, ListTapsQuery } from './contactTaps.schema';
import * as service from './contactTaps.service';

// The person always comes from the token, never from the body.
export async function createTap(req: Request, res: Response) {
  return sendSuccess(res, await service.createTap(req.user!.id, req.body as CreateTapBody));
}

export async function listTaps(req: Request, res: Response) {
  const { taps, meta } = await service.listTaps(req.validated?.query as ListTapsQuery);
  return sendSuccess(res, taps, 200, meta);
}
