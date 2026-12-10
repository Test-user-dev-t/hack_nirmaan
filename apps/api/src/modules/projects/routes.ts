import { pageInfo, parsePage } from "@/lib/pagination";
import { Router, type RequestHandler } from "express";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { FIELD_SETUP_ROLES, MANAGER_ROLES } from "@nirman/shared";
import { addProjectMember, listProjectMemberCandidates, listProjectMembers, removeProjectMember } from "./members";
import { getCreateProjectOptions, getProjectDetail, listProjects, countProjects } from "./queries";
import { addKpi, addMilestone, changeKpiTarget, createProject } from "./service";

/*
 * Order on every route: session, then role and project access, then input validation.
 * The services repeat the access check, so they stay safe if called from somewhere else.
 */
export const projectsRouter = Router();

projectsRouter.use(requireSession);

const requireManager: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), MANAGER_ROLES);
  next();
};

/** Sites, activities and who works at them are set up by operations as well as managers. */
const requireFieldSetup: RequestHandler = (_req, res, next) => {
  assertHasRole(currentUser(res), FIELD_SETUP_ROLES);
  next();
};

projectsRouter.get("/", async (req, res) => {
  const page = parsePage(req.query);
  const user = currentUser(res);
  const [projects, total] = await Promise.all([listProjects(user, undefined, page), countProjects(user, page.q)]);
  res.json({ projects, page: pageInfo(page, total, projects.length) });
});

projectsRouter.get("/options", async (_req, res) => {
  res.json(await getCreateProjectOptions(currentUser(res)));
});

projectsRouter.post("/", requireManager, jsonBody, async (req, res) => {
  res.status(201).json(await createProject(currentUser(res), req.body));
});

projectsRouter.get("/:id", requireProjectAccess, async (req, res) => {
  const project = await getProjectDetail(currentUser(res), String(req.params.id));
  if (!project) {
    throw new ApiError(404, "not_found", "Project not found.");
  }
  res.json({ project });
});

projectsRouter.post(
  "/:id/milestones",
  requireProjectAccess,
  requireManager,
  jsonBody,
  async (req, res) => {
    res.status(201).json(await addMilestone(currentUser(res), String(req.params.id), req.body));
  }
);

projectsRouter.post(
  "/:id/kpis",
  requireProjectAccess,
  requireManager,
  jsonBody,
  async (req, res) => {
    res.status(201).json(await addKpi(currentUser(res), String(req.params.id), req.body));
  }
);

projectsRouter.post(
  "/:id/kpis/:kpiId/target",
  requireProjectAccess,
  requireManager,
  jsonBody,
  async (req, res) => {
    const { id, kpiId } = req.params;
    res
      .status(201)
      .json(await changeKpiTarget(currentUser(res), String(id), String(kpiId), req.body));
  }
);

projectsRouter.get("/:id/members", requireProjectAccess, async (req, res) => {
  res.json({ members: await listProjectMembers(currentUser(res), String(req.params.id)) });
});

projectsRouter.get("/:id/members/candidates", async (req, res) => {
  res.json(await listProjectMemberCandidates(currentUser(res), String(req.params.id), req.query));
});

projectsRouter.post(
  "/:id/members",
  requireProjectAccess,
  requireFieldSetup,
  jsonBody,
  async (req, res) => {
    res
      .status(201)
      .json(
        await addProjectMember(
          currentUser(res),
          String(req.params.id),
          req.body,
          auditMeta(req)
        )
      );
  }
);

projectsRouter.delete(
  "/:id/members/:memberId",
  requireProjectAccess,
  requireFieldSetup,
  async (req, res) => {
    res.json(
      await removeProjectMember(
        currentUser(res),
        String(req.params.id),
        String(req.params.memberId),
        auditMeta(req)
      )
    );
  }
);
