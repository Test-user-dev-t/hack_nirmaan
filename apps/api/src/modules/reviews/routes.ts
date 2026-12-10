import { pageInfo, parsePage } from "@/lib/pagination";
import { REVIEWER_ROLES } from "@nirman/shared";
import { assertHasRole } from "@/lib/permissions";
import { Router } from "express";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { countCheckQueue, createSubmissionCheck, listCheckQueue } from "./checks";
import { createComment, listComments, resolveComment } from "./comments";
import { getReviewComparison } from "./comparison";
import { countReviewQueue, createReview, listReviewQueue, queueFiltersSchema, reviewQueueProjects } from "./service";

const projectId = (params: object) => String((params as { id?: string }).id);

/** /api/submissions/:id/reviews. Project access and role are checked once the project is known. */
export const reviewsRouter = Router();

reviewsRouter.post("/submissions/:id/reviews", requireSession, jsonBody, async (req, res) => {
  res.status(201).json(await createReview(currentUser(res), String(req.params.id), req.body));
});

reviewsRouter.post("/submissions/:id/checks", requireSession, jsonBody, async (req, res) => {
  res.status(201).json(await createSubmissionCheck(currentUser(res), String(req.params.id), req.body, auditMeta(req)));
});

reviewsRouter.get("/checks/queue", requireSession, async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [queue, total] = await Promise.all([listCheckQueue(user, page), countCheckQueue(user)]);
  res.json({ queue, page: pageInfo(page, total, queue.length) });
});

reviewsRouter.get("/reviews/queue", requireSession, async (req, res) => {
  const user = currentUser(res);
  assertHasRole(user, REVIEWER_ROLES);
  const page = parsePage(req.query);
  const filters = queueFiltersSchema.parse(req.query);
  const now = Date.now();
  const [queue, total, projects] = await Promise.all([
    listReviewQueue(user, page, filters, now), countReviewQueue(user, filters, now), reviewQueueProjects(user),
  ]);
  res.json({ queue, page: pageInfo(page, total, queue.length), projects });
});

reviewsRouter.get("/reviews/:submissionId/comparison", requireSession, async (req, res) => {
  res.json(await getReviewComparison(currentUser(res), String(req.params.submissionId)));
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

commentsRouter.post("/", jsonBody, async (req, res) => {
  res.status(201).json(await createComment(currentUser(res), projectId(req.params), req.body));
});

commentsRouter.post("/:commentId/resolve", async (req, res) => {
  res.json(await resolveComment(currentUser(res), projectId(req.params), String(req.params.commentId)));
});
