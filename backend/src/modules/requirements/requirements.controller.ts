import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import * as publicService from './requirements.public.service';
import type {
  BrowseRequirementsQuery,
  CreateRequirementBody,
  MyRequirementsQuery,
  RenewRequirementBody,
  UpdateRequirementBody,
} from './requirements.schema';
import * as service from './requirements.service';
import * as status from './requirements.status.service';

const idOf = (req: Request) => (req.validated?.params as { id: string }).id;
const userOf = (req: Request) => req.user!.id;

export async function createRequirement(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.createRequirement(userOf(req), req.body as CreateRequirementBody),
    201,
  );
}

export async function updateRequirement(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.updateRequirement(userOf(req), idOf(req), req.body as UpdateRequirementBody),
  );
}

export async function pauseRequirement(req: Request, res: Response) {
  return sendSuccess(res, await status.pauseRequirement(userOf(req), idOf(req)));
}

export async function resumeRequirement(req: Request, res: Response) {
  return sendSuccess(res, await status.resumeRequirement(userOf(req), idOf(req)));
}

export async function closeRequirement(req: Request, res: Response) {
  return sendSuccess(res, await status.closeRequirement(userOf(req), idOf(req)));
}

export async function renewRequirement(req: Request, res: Response) {
  return sendSuccess(
    res,
    await status.renewRequirement(userOf(req), idOf(req), req.body as RenewRequirementBody),
  );
}

export async function getHistory(req: Request, res: Response) {
  return sendSuccess(res, await status.getRequirementHistory(userOf(req), idOf(req)));
}

export async function listMyRequirements(req: Request, res: Response) {
  const { requirements, meta } = await service.listMyRequirements(
    userOf(req),
    req.validated?.query as MyRequirementsQuery,
  );
  return sendSuccess(res, requirements, 200, meta);
}

// Public: `req.user` is empty for a visitor.
export async function browseRequirements(req: Request, res: Response) {
  const { requirements, meta } = await publicService.browseRequirements(
    req.user?.id,
    req.validated?.query as BrowseRequirementsQuery,
  );
  return sendSuccess(res, requirements, 200, meta);
}

export async function getRequirement(req: Request, res: Response) {
  return sendSuccess(res, await publicService.getRequirement(req.user?.id, idOf(req)));
}
