import { OPERATIONAL_STAFF_ROLES, REVIEWER_ROLES } from "@nirman/shared";
import { pageInfo, parsePage } from "@/lib/pagination";
import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireRoles, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { CHECK_ROLES, countCheckQueue, createSubmissionCheck, listCheckQueue } from "./checks";
import { createComment, listComments, resolveComment } from "./comments";
import { countReviewQueue, createReview, listReviewQueue } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** /api/submissions/:id/reviews. Project access and role are checked once the project is known. */
export const reviewsRouter = Router();

reviewsRouter.post("/submissions/:id/reviews", requireSession, requireRoles(REVIEWER_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createReview(currentUser(res), String(req.params.id), req.body));
});

reviewsRouter.post("/submissions/:id/checks", requireSession, requireRoles(CHECK_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createSubmissionCheck(currentUser(res), String(req.params.id), req.body, auditMeta(req)));
});

reviewsRouter.get("/checks/queue", requireSession, async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [queue, total] = await Promise.all([listCheckQueue(user, page), countCheckQueue(user)]);
  res.json({ queue, page: pageInfo(page, total, queue.length) });
});

reviewsRouter.get("/reviews/queue", requireSession, async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [queue, total] = await Promise.all([listReviewQueue(user, page), countReviewQueue(user)]);
  res.json({ queue, page: pageInfo(page, total, queue.length) });
});

/** Mounted at /api/projects/:id/comments. */
export const commentsRouter = Router({ mergeParams: true });
commentsRouter.use(requireSession, requireProjectAccess);

commentsRouter.get("/", async (req, res) => {
  const submissionId = typeof req.query.submissionId === "string" ? req.query.submissionId : undefined;
  const page = parsePage(req.query);
  const { total, ...list } = await listComments(currentUser(res), projectId(req.params), submissionId, page);
  res.json({ ...list, page: pageInfo(page, total, list.comments.length) });
});

commentsRouter.post("/", requireRoles(OPERATIONAL_STAFF_ROLES), jsonBody, async (req, res) => {
  res.status(201).json(await createComment(currentUser(res), projectId(req.params), req.body));
});

commentsRouter.post("/:commentId/resolve", async (req, res) => {
  res.json(await resolveComment(currentUser(res), projectId(req.params), String(req.params.commentId)));
});
