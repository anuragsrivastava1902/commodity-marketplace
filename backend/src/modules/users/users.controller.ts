import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { ListUsersQuery, UpdateProfileBody } from './users.schema';
import * as service from './users.service';

export async function listUsers(req: Request, res: Response) {
  // The query was checked by the validate middleware.
  const { users, meta } = await service.listUsers(req.validated?.query as ListUsersQuery);
  return sendSuccess(res, users, 200, meta);
}

// The person always comes from the token (req.user), never from the body or the address.
export async function getMe(req: Request, res: Response) {
  const user = await service.getProfile(req.user!.id);
  return sendSuccess(res, { user });
}

export async function updateMe(req: Request, res: Response) {
  const user = await service.updateProfile(req.user!.id, req.body as UpdateProfileBody);
  return sendSuccess(res, { user });
}
