import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import * as service from './listings.service';
import type { CreateListingBody, UpdateListingBody } from './listings.schema';
import * as status from './listings.status.service';

const idOf = (req: Request) => (req.validated?.params as { id: string }).id;
const userOf = (req: Request) => req.user!.id;

export async function createListing(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.createListing(userOf(req), req.body as CreateListingBody),
    201,
  );
}

export async function updateListing(req: Request, res: Response) {
  return sendSuccess(
    res,
    await service.updateListing(userOf(req), idOf(req), req.body as UpdateListingBody),
  );
}

export async function publishListing(req: Request, res: Response) {
  return sendSuccess(res, await status.publishListing(userOf(req), idOf(req)));
}

export async function cancelListing(req: Request, res: Response) {
  return sendSuccess(res, await status.cancelListing(userOf(req), idOf(req)));
}

export async function getHistory(req: Request, res: Response) {
  return sendSuccess(res, await status.getHistory(userOf(req), idOf(req)));
}
