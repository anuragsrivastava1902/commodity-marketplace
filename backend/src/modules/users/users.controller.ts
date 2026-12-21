import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { ListUsersQuery } from './users.schema';
import * as service from './users.service';

export async function listUsers(req: Request, res: Response) {
  // The query was checked by the validate middleware.
  const { users, meta } = await service.listUsers(req.validated?.query as ListUsersQuery);
  return sendSuccess(res, users, 200, meta);
}
