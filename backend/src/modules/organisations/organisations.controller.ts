import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { CreateOrganisationBody, UpdateOrganisationBody } from './organisations.schema';
import * as service from './organisations.service';

// The person always comes from the token (req.user), never from the body or the address.
export async function createOrganisation(req: Request, res: Response) {
  const result = await service.createOrganisation(req.user!.id, req.body as CreateOrganisationBody);
  return sendSuccess(res, result, 201);
}

export async function getMyOrganisation(req: Request, res: Response) {
  return sendSuccess(res, await service.getMyOrganisation(req.user!.id));
}

export async function updateOrganisation(req: Request, res: Response) {
  const { id } = req.validated?.params as { id: string };
  const result = await service.updateOrganisation(
    req.user!.id,
    id,
    req.body as UpdateOrganisationBody,
  );
  return sendSuccess(res, result);
}
