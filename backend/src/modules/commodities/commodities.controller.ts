import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type {
  CreateCommodityBody,
  CreateUnitBody,
  ListQuery,
  UpdateCommodityBody,
  UpdateUnitBody,
} from './commodities.schema';
import * as service from './commodities.service';
import * as writeService from './commodities.write.service';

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

const idOf = (req: Request) => (req.validated?.params as { id: string }).id;

export async function createUnit(req: Request, res: Response) {
  return sendSuccess(res, await writeService.createUnit(req.body as CreateUnitBody), 201);
}

export async function updateUnit(req: Request, res: Response) {
  return sendSuccess(res, await writeService.updateUnit(idOf(req), req.body as UpdateUnitBody));
}

export async function createCommodity(req: Request, res: Response) {
  return sendSuccess(res, await writeService.createCommodity(req.body as CreateCommodityBody), 201);
}

export async function updateCommodity(req: Request, res: Response) {
  return sendSuccess(
    res,
    await writeService.updateCommodity(idOf(req), req.body as UpdateCommodityBody),
  );
}
