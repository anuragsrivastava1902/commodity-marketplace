import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import * as service from './auth.service';

export async function register(req: Request, res: Response) {
  // req.body was checked and cleaned by the validate middleware.
  const result = await service.register(req.body);
  return sendSuccess(res, result, 201);
}

export async function login(req: Request, res: Response) {
  const result = await service.login(req.body);
  return sendSuccess(res, result);
}

export function me(req: Request, res: Response) {
  // req.user was set by requireAuth.
  return sendSuccess(res, { user: req.user });
}
