import { pageInfo, parsePage } from "@/lib/pagination";
import { Router, type RequestHandler } from "express";
import { SUBMITTER_ROLES } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { assertHasRole } from "@/lib/permissions";
import { getSubmission, getSubmissionFormContext, listSubmissions, countSubmissions } from "./queries";
import { createSubmission } from "./service";

/** Mounted at /api/projects/:id/submissions. Order: session, project access, role, input. */
export const submissionsRouter = Router({ mergeParams: true });

submissionsRouter.use(requireSession, requireProjectAccess);

/** The project id comes from the mount path, which TypeScript cannot see. */
const projectId = (params: object) => String((params as { id?: string }).id);

const requireSubmitter: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), SUBMITTER_ROLES);
  next();
};

submissionsRouter.get("/", async (req, res) => {
  const id = projectId(req.params);
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [submissions, total] = await Promise.all([listSubmissions(user, id, page), countSubmissions(user, id)]);
  res.json({ submissions, page: pageInfo(page, total, submissions.length) });
});

submissionsRouter.get("/form", requireSubmitter, async (req, res) => {
  const id = projectId(req.params);
  const corrects = typeof req.query.corrects === "string" ? req.query.corrects : undefined;
  res.json(await getSubmissionFormContext(currentUser(res), id, corrects));
});

submissionsRouter.get("/:submissionId", async (req, res) => {
  const id = projectId(req.params);
  const submission = await getSubmission(currentUser(res), id, String(req.params.submissionId));
  if (!submission) {
    throw new ApiError(404, "not_found", "Submission not found.");
  }
  res.json({ submission });
});

submissionsRouter.post("/", requireSubmitter, jsonBody, async (req, res) => {
  const id = projectId(req.params);
  res.status(201).json(await createSubmission(currentUser(res), id, req.body));
});
