import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { CheckBody, SubscribeBody, UnsubscribeBody } from './push.schema';
import * as service from './push.service';

export function getConfig(_req: Request, res: Response) {
  return sendSuccess(res, service.getConfig());
}

// The person always comes from the token, never from the body.
export async function subscribe(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.subscribe(req.user!.id, req.body as SubscribeBody, req.get('user-agent')),
  );
}

export async function unsubscribe(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.unsubscribe(req.user!.id, (req.body as UnsubscribeBody).endpoint),
  );
}

export async function sendTest(req: Request, res: Response) {
  return sendSuccess(res, await service.sendTest(req.user!.id));
}

export async function checkDevice(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.checkDevice(req.user!.id, (req.body as CheckBody).endpoint),
  );
}
