import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { ListQuery } from './commodities.schema';
import * as service from './commodities.service';

const isAdmin = (req: Request) => req.user?.systemRole === 'ADMIN';

export async function listUnits(req: Request, res: Response) {
  const { includeInactive } = req.validated?.query as ListQuery;
  return sendSuccess(
    res,
    await service.listUnits({ wantsInactive: includeInactive, isAdmin: isAdmin(req) }),
  );
}

export async function listCommodities(req: Request, res: Response) {
  const { includeInactive } = req.validated?.query as ListQuery;
  return sendSuccess(
    res,
    await service.listCommodities({ wantsInactive: includeInactive, isAdmin: isAdmin(req) }),
  );
}

export async function getCommodity(req: Request, res: Response) {
  const { id } = req.validated?.params as { id: string };
  return sendSuccess(res, await service.getCommodity(id, isAdmin(req)));
}
