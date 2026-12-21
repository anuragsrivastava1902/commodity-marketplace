import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { ListLocationsQuery } from './locations.schema';
import * as service from './locations.service';

export async function listLocations(req: Request, res: Response) {
  const { parentId, includeInactive } = req.validated?.query as ListLocationsQuery;
  const places = await service.listChildren({
    parentId,
    wantsInactive: includeInactive,
    isAdmin: req.user?.systemRole === 'ADMIN',
  });
  return sendSuccess(res, places);
}

export async function getLocation(req: Request, res: Response) {
  const { id } = req.validated?.params as { id: string };
  return sendSuccess(res, await service.getLocation(id));
}
