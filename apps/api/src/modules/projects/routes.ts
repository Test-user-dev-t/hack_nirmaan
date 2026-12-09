import express, { Router, type Request, type RequestHandler } from "express";
import { pageInfo, parsePage } from "@/lib/pagination";
import { ApiError } from "@/http/errors";
import { currentUser, jsonBody, requireProjectAccess, requireSession } from "@/http/middleware";
import { auditMeta } from "@/lib/audit";
import { assertHasRole } from "@/lib/permissions";
import { importProjectPlan, inspectProjectPlanFile, previewProjectPlanImport } from "@/modules/imports/service";
import { FIELD_SETUP_ROLES, MANAGER_ROLES } from "@nirman/shared";
import { addProjectMember, listProjectMembers, removeProjectMember } from "./members";
import { getCreateProjectOptions, getProjectDetail, listProjects, countProjects } from "./queries";
import { addKpi, addMilestone, changeKpiTarget, createProject, updateActivity } from "./service";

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

const importFile = express.raw({ type: "application/octet-stream", limit: "8mb" });

function importRequest(req: Request): { fileName: string; bytes: Buffer; mapping: string | undefined } {
  const name = req.header("x-import-filename");
  if (!name) throw new ApiError(400, "invalid_input", "Include the spreadsheet filename.");
  let fileName: string;
  try { fileName = decodeURIComponent(name); }
  catch { throw new ApiError(400, "invalid_input", "The spreadsheet filename is invalid."); }
  if (fileName.length > 255) throw new ApiError(400, "invalid_input", "The spreadsheet filename is too long.");
  if (!Buffer.isBuffer(req.body)) throw new ApiError(415, "unsupported_media_type", "Send the spreadsheet as an application/octet-stream body.");
  return { fileName, bytes: req.body, mapping: req.header("x-import-mapping") };
}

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

projectsRouter.post("/:id/import/columns", requireProjectAccess, requireManager, importFile, async (req, res) => {
  const { fileName, bytes } = importRequest(req);
  res.json(await inspectProjectPlanFile(currentUser(res), String(req.params.id), fileName, bytes));
});

projectsRouter.post("/:id/import/preview", requireProjectAccess, requireManager, importFile, async (req, res) => {
  const { fileName, bytes, mapping } = importRequest(req);
  res.json(await previewProjectPlanImport(currentUser(res), String(req.params.id), fileName, bytes, mapping));
});

projectsRouter.post("/:id/import/commit", requireProjectAccess, requireManager, importFile, async (req, res) => {
  const { fileName, bytes, mapping } = importRequest(req);
  res.status(201).json(await importProjectPlan(currentUser(res), String(req.params.id), fileName, bytes, mapping));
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

projectsRouter.put(
  "/:id/activities/:activityId",
  requireProjectAccess,
  requireFieldSetup,
  jsonBody,
  async (req, res) => {
    res.json(await updateActivity(currentUser(res), String(req.params.id), String(req.params.activityId), req.body));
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
