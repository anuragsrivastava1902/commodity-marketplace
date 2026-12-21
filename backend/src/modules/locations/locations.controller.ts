import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type {
  CreateLocationBody,
  ListLocationsQuery,
  UpdateLocationBody,
} from './locations.schema';
import * as service from './locations.service';
import * as writeService from './locations.write.service';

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

export async function createLocation(req: Request, res: Response) {
  const result = await writeService.createLocation(req.body as CreateLocationBody);
  return sendSuccess(res, result, 201);
}

export async function updateLocation(req: Request, res: Response) {
  const { id } = req.validated?.params as { id: string };
  return sendSuccess(res, await writeService.updateLocation(id, req.body as UpdateLocationBody));
}
