import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type { CreateEnquiryBody, ListEnquiriesQuery, RespondBody } from './enquiries.schema';
import * as service from './enquiries.service';

const idOf = (req: Request) => (req.validated?.params as { id: string }).id;

// The person always comes from the token, never from the body.
export async function createEnquiry(req: Request, res: Response) {
  const enquiry = await service.createEnquiry(req.user!.id, req.body as CreateEnquiryBody);
  return sendSuccess(res, { enquiry }, 201);
}

export async function listEnquiries(req: Request, res: Response) {
  const { enquiries, meta } = await service.listEnquiries(
    req.user!.id,
    req.validated?.query as ListEnquiriesQuery,
  );
  return sendSuccess(res, enquiries, 200, meta);
}

export async function getAttention(req: Request, res: Response) {
  return sendSuccess(res, await service.attention(req.user!.id));
}

export async function getEnquiry(req: Request, res: Response) {
  return sendSuccess(res, { enquiry: await service.getEnquiry(req.user!.id, idOf(req)) });
}

export async function respond(req: Request, res: Response) {
  const enquiry = await service.respond(req.user!.id, idOf(req), req.body as RespondBody);
  return sendSuccess(res, { enquiry });
}

export async function close(req: Request, res: Response) {
  return sendSuccess(res, { enquiry: await service.close(req.user!.id, idOf(req)) });
}
