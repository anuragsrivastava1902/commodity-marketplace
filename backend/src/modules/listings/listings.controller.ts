import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import * as service from './listings.service';
import type {
  BrowseQuery,
  CreateListingBody,
  MyListingsQuery,
  RenewListingBody,
  UpdateListingBody,
} from './listings.schema';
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

export async function renewListing(req: Request, res: Response) {
  return sendSuccess(
    res,
    await status.renewListing(userOf(req), idOf(req), req.body as RenewListingBody),
  );
}

export async function cancelListing(req: Request, res: Response) {
  return sendSuccess(res, await status.cancelListing(userOf(req), idOf(req)));
}

export async function getHistory(req: Request, res: Response) {
  return sendSuccess(res, await status.getHistory(userOf(req), idOf(req)));
}

export async function listMyListings(req: Request, res: Response) {
  const { listings, meta } = await service.listMyListings(
    userOf(req),
    req.validated?.query as MyListingsQuery,
  );
  return sendSuccess(res, listings, 200, meta);
}

export async function countMyListings(req: Request, res: Response) {
  return sendSuccess(res, await service.countMyListings(userOf(req)));
}

// Public: `req.user` is empty for a visitor.
export async function getListing(req: Request, res: Response) {
  return sendSuccess(res, await service.getListing(req.user?.id, idOf(req)));
}

export async function browseListings(req: Request, res: Response) {
  const { listings, meta } = await service.browseListings(
    req.user?.id,
    req.validated?.query as BrowseQuery,
  );
  return sendSuccess(res, listings, 200, meta);
}
