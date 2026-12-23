import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/response';
import type {
  CreateFeedbackBody,
  ListFeedbackQuery,
  UpdateFeedbackStatusBody,
} from './feedback.schema';
import * as service from './feedback.service';

// The sender always comes from the token, never from the body.
export async function createFeedback(req: Request, res: Response) {
  const created = await service.createFeedback(
    req.user!.id,
    req.body as CreateFeedbackBody,
    req.get('user-agent'),
  );
  return sendSuccess(res, created, 201);
}

export async function listFeedback(req: Request, res: Response) {
  const { feedback, meta } = await service.listFeedback(req.validated?.query as ListFeedbackQuery);
  return sendSuccess(res, feedback, 200, meta);
}

export async function updateStatus(req: Request, res: Response) {
  const feedback = await service.setStatus(
    (req.validated?.params as { id: string }).id,
    (req.body as UpdateFeedbackStatusBody).status,
  );
  return sendSuccess(res, { feedback });
}
