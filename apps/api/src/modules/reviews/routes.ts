import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { createSubmissionCheck, listCheckQueue } from "./checks";
import { createComment, listComments, resolveComment } from "./comments";
import { createReview, listReviewQueue } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** /api/submissions/:id/reviews. Project access and role are checked once the project is known. */
export const reviewsRouter = Router();

reviewsRouter.post("/submissions/:id/reviews", requireSession, jsonBody, async (req, res) => {
  res.status(201).json(await createReview(currentUser(res), String(req.params.id), req.body));
});

reviewsRouter.post("/submissions/:id/checks", requireSession, jsonBody, async (req, res) => {
  res.status(201).json(await createSubmissionCheck(currentUser(res), String(req.params.id), req.body, auditMeta(req)));
});

reviewsRouter.get("/checks/queue", requireSession, async (_req, res) => {
  res.json({ queue: await listCheckQueue(currentUser(res)) });
});

reviewsRouter.get("/reviews/queue", requireSession, async (_req, res) => {
  res.json({ queue: await listReviewQueue(currentUser(res)) });
});

/** Mounted at /api/projects/:id/comments. */
export const commentsRouter = Router({ mergeParams: true });
commentsRouter.use(requireSession, requireProjectAccess);

commentsRouter.get("/", async (req, res) => {
  const submissionId = typeof req.query.submissionId === "string" ? req.query.submissionId : undefined;
  res.json(await listComments(currentUser(res), projectId(req.params), submissionId));
});

commentsRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createComment(currentUser(res), projectId(req.params), req.body));
});

commentsRouter.post("/:commentId/resolve", async (req, res) => {
  res.json(await resolveComment(currentUser(res), projectId(req.params), String(req.params.commentId)));
});
