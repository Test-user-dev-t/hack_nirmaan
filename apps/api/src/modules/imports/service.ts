import {
  KPI_AGGREGATIONS,
  KPI_TYPES,
  MANAGER_ROLES,
  PROJECT_PLAN_IMPORT_FIELDS,
  REPORTING_FREQUENCIES,
  type ProjectPlanImportField,
  type ProjectPlanImportMapping,
  type ProjectPlanImportPreview,
  type ProjectPlanImportResult,
  toDateOnly,
} from "@nirman/shared";
import { randomUUID } from "node:crypto";
import { ApiError } from "@/http/errors";
import { writeAudit } from "@/lib/audit";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { prisma } from "@/lib/db";
import { notifyUsers } from "@/modules/notifications/service";
import { ProjectInputError } from "@/modules/projects/errors";
import { readImportWorkbook, type ParsedWorkbook } from "./workbook";

type ImportField = ProjectPlanImportField;
type NormalizedRow = ProjectPlanImportPreview["rows"][number];

function normalized(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function key(value: string): string {
  return normalized(value).toLocaleLowerCase("en-IN");
}

function normalizeDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const excelSerial = /^\d{4,5}(?:\.\d+)?$/.test(value) ? Number(value) : null;
  let date: Date;
  if (excelSerial !== null && excelSerial >= 20000 && excelSerial <= 80000) {
    date = new Date(Date.UTC(1899, 11, 30) + Math.floor(excelSerial) * 86_400_000);
  } else {
    const localDate = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (localDate) {
      const [, day, month, year] = localDate;
      date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
      if (date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCFullYear() !== Number(year)) return null;
    } else if (iso) {
      const [, year, month, day] = iso;
      date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
      if (date.getUTCDate() !== Number(day) || date.getUTCMonth() + 1 !== Number(month) || date.getUTCFullYear() !== Number(year)) return null;
    } else {
      const parsed = Date.parse(value);
      if (!Number.isFinite(parsed)) return null;
      date = new Date(parsed);
    }
  }
  const result = date.toISOString().slice(0, 10);
  return Number.isNaN(date.getTime()) || new Date(`${result}T00:00:00.000Z`).getTime() !== Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    ? null
    : result;
}

function enumValue<T extends readonly string[]>(raw: string, allowed: T): T[number] | null {
  const value = normalized(raw).toUpperCase().replace(/[\s-]+/g, "_");
  return allowed.find((candidate) => candidate === value) ?? null;
}

function decimalValue(raw: string): string | null {
  const value = raw.trim().replace(/,/g, "");
  return /^\d{1,14}(?:\.\d{1,4})?$/.test(value) ? value : null;
}

function parseMapping(raw: unknown, headers: string[]): ProjectPlanImportMapping {
  let value = raw;
  if (typeof raw === "string") {
    try { value = JSON.parse(raw) as unknown; }
    catch { throw new ApiError(400, "invalid_input", "The column mapping is not valid JSON."); }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, "invalid_input", "Choose spreadsheet columns before previewing the import.");
  }
  const source = value as Record<string, unknown>;
  const mapping = Object.fromEntries(PROJECT_PLAN_IMPORT_FIELDS.map(({ key: field }) => {
    const column = source[field];
    if (column === null || column === undefined || column === "") return [field, null];
    if (typeof column !== "string" || !headers.includes(column)) {
      throw new ApiError(400, "invalid_input", `Choose a valid spreadsheet column for ${field}.`);
    }
    return [field, column];
  })) as ProjectPlanImportMapping;
  if (!mapping.milestoneTitle && !mapping.activityTitle && !mapping.kpiName) {
    throw new ApiError(400, "invalid_input", "Map at least one of milestone title, activity title, or indicator name.");
  }
  return mapping;
}

function extractRows(workbook: ParsedWorkbook, mapping: ProjectPlanImportMapping): NormalizedRow[] {
  const indexFor = (field: ImportField) => mapping[field] === null ? -1 : workbook.headers.indexOf(mapping[field]!);
  return workbook.rows.map(({ rowNumber, cells }) => {
    const values = Object.fromEntries(PROJECT_PLAN_IMPORT_FIELDS.map(({ key: field }) => {
      const index = indexFor(field);
      return [field, index < 0 ? "" : normalized(cells[index] ?? "")];
    })) as Record<ImportField, string>;
    const errors: string[] = [];
    const warnings: string[] = [];
    values.milestoneDueDate = values.milestoneDueDate ? normalizeDate(values.milestoneDueDate) ?? "" : "";
    values.activityDueDate = values.activityDueDate ? normalizeDate(values.activityDueDate) ?? "" : "";
    values.kpiDeadline = values.kpiDeadline ? normalizeDate(values.kpiDeadline) ?? "" : "";
    values.kpiType = values.kpiType ? enumValue(values.kpiType, KPI_TYPES) ?? "" : "";
    values.kpiAggregation = values.kpiAggregation ? enumValue(values.kpiAggregation, KPI_AGGREGATIONS) ?? "" : "";
    values.kpiFrequency = values.kpiFrequency ? enumValue(values.kpiFrequency, REPORTING_FREQUENCIES) ?? "" : "";
    values.kpiTarget = values.kpiTarget ? decimalValue(values.kpiTarget) ?? "" : "";

    const hasMilestone = Boolean(values.milestoneTitle);
    const hasActivity = Boolean(values.activityTitle);
    const hasKpi = Boolean(values.kpiName);
    if (!hasMilestone && !hasActivity && !hasKpi) errors.push("Add a milestone, activity, or indicator name.");
    if (hasActivity && !values.milestoneTitle) errors.push("An activity needs a milestone title.");
    if (hasMilestone && mapping.milestoneDueDate && cells[indexFor("milestoneDueDate")] && !values.milestoneDueDate) errors.push("Milestone due date is invalid.");
    if (hasActivity && mapping.activityDueDate && cells[indexFor("activityDueDate")] && !values.activityDueDate) errors.push("Activity due date is invalid.");
    if (hasKpi) {
      if (!values.kpiUnit) errors.push("Indicator unit is required.");
      if (!values.kpiType) errors.push("Choose Activity, Output, or Outcome for indicator type.");
      if (!values.kpiAggregation) errors.push("Choose Cumulative or Incremental for indicator aggregation.");
      if (!values.kpiTarget) errors.push("Indicator target must be a non-negative number with up to four decimal places.");
      if (!values.kpiDeadline) errors.push("Indicator deadline is required and must be a valid date.");
      if (!values.kpiFrequency) values.kpiFrequency = "MONTHLY";
    }
    if (values.kpiMilestone && !hasMilestone) warnings.push("Indicator will be linked to the named milestone if it exists in this project or file.");
    return { rowNumber, values, errors, warnings };
  });
}

async function preview(
  projectId: string,
  workbook: ParsedWorkbook,
  mappingRaw: unknown,
  fileName: string
): Promise<ProjectPlanImportPreview> {
  const mapping = parseMapping(mappingRaw, workbook.headers);
  const rows = extractRows(workbook, mapping);
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      milestones: { select: { id: true, title: true, targetDate: true, activities: { select: { title: true } } } },
      kpis: { select: { name: true } },
      sites: { select: { name: true } },
      members: { select: { user: { select: { id: true, email: true } } } },
    },
  });
  if (!project) throw new ProjectInputError("Project not found.");

  const existingMilestones = new Map(project.milestones.map((milestone) => [key(milestone.title), milestone]));
  const existingKpis = new Set(project.kpis.map(({ name }) => key(name)));
  const existingSites = new Set(project.sites.map(({ name }) => key(name)));
  const memberByEmail = new Map(project.members.map(({ user }) => [user.email.toLocaleLowerCase("en-US"), user.id]));
  const importedMilestones = new Map<string, string>();
  const importedKpis = new Set<string>();
  const importedActivities = new Set<string>();

  for (const row of rows) {
    if (row.values.milestoneTitle && row.values.milestoneDueDate) {
      const name = key(row.values.milestoneTitle);
      const previous = importedMilestones.get(name);
      if (previous && previous !== row.values.milestoneDueDate) row.errors.push("This milestone has conflicting due dates elsewhere in the file.");
      else importedMilestones.set(name, row.values.milestoneDueDate);
    }
  }
  for (const row of rows) {
    const value = row.values;
    if (value.milestoneTitle && !existingMilestones.has(key(value.milestoneTitle)) && !value.milestoneDueDate) {
      row.errors.push("A due date is required for a new milestone.");
    }
    if (value.activityOwnerEmail && !memberByEmail.has(value.activityOwnerEmail.toLocaleLowerCase("en-US"))) {
      row.errors.push("Activity owner must be a member of this project.");
    }
    if (value.kpiMilestone && !existingMilestones.has(key(value.kpiMilestone)) && !importedMilestones.has(key(value.kpiMilestone))) {
      row.errors.push("Indicator milestone is not in this project or the valid rows in this file.");
    }
    if (value.activitySite && !existingSites.has(key(value.activitySite))) {
      // New sites are created from the import, so they are valid and deduplicated by name.
      existingSites.add(key(value.activitySite));
    }
    if (value.milestoneTitle && existingMilestones.has(key(value.milestoneTitle))) {
      row.warnings.push("Milestone already exists; the existing plan will be kept.");
    }
    if (value.kpiName && existingKpis.has(key(value.kpiName))) {
      row.warnings.push("Indicator already exists; the existing commitment will be kept.");
    }
    if (value.milestoneTitle && value.activityTitle) {
      const activityKey = `${key(value.milestoneTitle)}|${key(value.activityTitle)}`;
      const existing = existingMilestones.get(key(value.milestoneTitle));
      if (existing?.activities.some((activity) => key(activity.title) === key(value.activityTitle))) {
        row.warnings.push("Activity already exists under this milestone; it will be skipped.");
      } else if (importedActivities.has(activityKey)) {
        row.warnings.push("Duplicate activity row; the first occurrence will be imported.");
      } else {
        importedActivities.add(activityKey);
      }
    }
    if (value.kpiName && !existingKpis.has(key(value.kpiName))) {
      if (importedKpis.has(key(value.kpiName))) row.warnings.push("Duplicate indicator row; the first occurrence will be imported.");
      else importedKpis.add(key(value.kpiName));
    }
  }
  return {
    fileName,
    headers: workbook.headers,
    rowCount: rows.length,
    validCount: rows.filter((row) => row.errors.length === 0).length,
    invalidCount: rows.filter((row) => row.errors.length > 0).length,
    rows,
  };
}

export async function previewProjectPlanImport(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  fileName: string,
  bytes: Buffer,
  mapping: unknown
): Promise<ProjectPlanImportPreview> {
  await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const workbook = await readImportWorkbook(fileName, bytes);
  return preview(projectId, workbook, mapping, fileName);
}

export async function importProjectPlan(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  fileName: string,
  bytes: Buffer,
  mapping: unknown
): Promise<ProjectPlanImportResult> {
  const actor = await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const workbook = await readImportWorkbook(fileName, bytes);
  const report = await preview(projectId, workbook, mapping, fileName);
  const validRows = report.rows.filter((row) => row.errors.length === 0);

  return prisma.$transaction(async (tx) => {
    const [milestoneRows, kpiRows, siteRows, memberRows] = await Promise.all([
      tx.milestone.findMany({ where: { projectId }, include: { activities: { select: { title: true } } } }),
      tx.kpi.findMany({ where: { projectId }, select: { id: true, name: true } }),
      tx.site.findMany({ where: { projectId }, select: { id: true, name: true } }),
      tx.projectMember.findMany({ where: { projectId }, select: { user: { select: { id: true, email: true } } } }),
    ]);
    const milestones = new Map(milestoneRows.map((row) => [key(row.title), row]));
    const kpis = new Set(kpiRows.map(({ name }) => key(name)));
    const sites = new Map(siteRows.map(({ id, name }) => [key(name), { id, name }]));
    const members = new Map(memberRows.map(({ user }) => [user.email.toLocaleLowerCase("en-US"), user.id]));
    const activities = new Set(milestoneRows.flatMap((milestone) => milestone.activities.map((activity) => `${key(milestone.title)}|${key(activity.title)}`)));
    const importedKpiNames = new Set<string>();
    const importedActivityNames = new Set<string>();
    const createdRows = new Set<number>();
    let milestonesCreated = 0;
    let activitiesCreated = 0;
    let indicatorsCreated = 0;
    let sitesCreated = 0;

    for (const row of validRows) {
      const value = row.values;
      if (value.milestoneTitle && !milestones.has(key(value.milestoneTitle))) {
        const milestone = await tx.milestone.create({
          data: {
            projectId,
            title: value.milestoneTitle,
            description: value.milestoneDescription || null,
            targetDate: new Date(`${value.milestoneDueDate}T00:00:00.000Z`),
            sortOrder: (await tx.milestone.count({ where: { projectId } })) + 1,
          },
          include: { activities: { select: { title: true } } },
        });
        milestones.set(key(value.milestoneTitle), milestone);
        milestonesCreated += 1;
        createdRows.add(row.rowNumber);
        await writeAudit(tx, { actorId: actor.id, entityType: "milestone", entityId: milestone.id, action: "import_create", after: { projectId, title: milestone.title, targetDate: toDateOnly(milestone.targetDate), source: fileName } });
      }
    }

    for (const row of validRows) {
      const value = row.values;
      const milestone = value.milestoneTitle ? milestones.get(key(value.milestoneTitle)) : undefined;
      if (value.activityTitle && value.milestoneTitle && milestone) {
        const activityKey = `${key(value.milestoneTitle)}|${key(value.activityTitle)}`;
        if (!activities.has(activityKey) && !importedActivityNames.has(activityKey)) {
          let siteId: string | null = null;
          if (value.activitySite) {
            const siteKey = key(value.activitySite);
            let site = sites.get(siteKey);
            if (!site) {
              site = await tx.site.create({ data: { projectId, name: value.activitySite }, select: { id: true, name: true } });
              sites.set(siteKey, site);
              sitesCreated += 1;
              await writeAudit(tx, { actorId: actor.id, entityType: "site", entityId: site.id, action: "import_create", after: { projectId, name: site.name, source: fileName } });
            }
            siteId = site.id;
          }
          const ownerId = value.activityOwnerEmail ? members.get(value.activityOwnerEmail.toLocaleLowerCase("en-US")) ?? null : null;
          const activity = await tx.activity.create({
            data: {
              milestoneId: milestone.id,
              title: value.activityTitle,
              ownerId,
              dueDate: value.activityDueDate ? new Date(`${value.activityDueDate}T00:00:00.000Z`) : null,
              siteId,
              expectedEvidence: value.expectedEvidence || null,
              sortOrder: (await tx.activity.count({ where: { milestoneId: milestone.id } })) + 1,
            },
          });
          activities.add(activityKey);
          importedActivityNames.add(activityKey);
          activitiesCreated += 1;
          createdRows.add(row.rowNumber);
          await writeAudit(tx, { actorId: actor.id, entityType: "activity", entityId: activity.id, action: "import_create", after: { projectId, milestoneId: milestone.id, title: activity.title, ownerId, dueDate: activity.dueDate ? toDateOnly(activity.dueDate) : null, siteId, source: fileName } });
          if (ownerId && ownerId !== actor.id) {
            await notifyUsers(tx, [ownerId], { projectId, kind: "PLAN", title: "You were assigned an activity", body: activity.title, href: `/projects/${projectId}?tab=milestones` });
          }
        }
      }

      if (value.kpiName && !kpis.has(key(value.kpiName)) && !importedKpiNames.has(key(value.kpiName))) {
        let milestoneId: string | null = null;
        const kpiMilestoneName = value.kpiMilestone || value.milestoneTitle;
        if (kpiMilestoneName) milestoneId = milestones.get(key(kpiMilestoneName))?.id ?? null;
        const kpi = await tx.kpi.create({
          data: {
            projectId,
            milestoneId,
            name: value.kpiName,
            unit: value.kpiUnit,
            type: value.kpiType as (typeof KPI_TYPES)[number],
            aggregation: value.kpiAggregation as (typeof KPI_AGGREGATIONS)[number],
            frequency: value.kpiFrequency as (typeof REPORTING_FREQUENCIES)[number],
          },
        });
        const commitment = await tx.commitmentVersion.create({
          data: { kpiId: kpi.id, version: 1, targetValue: value.kpiTarget, deadline: new Date(`${value.kpiDeadline}T00:00:00.000Z`), reason: `Imported from ${fileName}`, changedById: actor.id },
        });
        kpis.add(key(value.kpiName));
        importedKpiNames.add(key(value.kpiName));
        indicatorsCreated += 1;
        createdRows.add(row.rowNumber);
        await writeAudit(tx, { actorId: actor.id, entityType: "kpi", entityId: kpi.id, action: "import_create", after: { projectId, name: kpi.name, unit: kpi.unit, type: kpi.type, aggregation: kpi.aggregation, commitment: { version: commitment.version, targetValue: commitment.targetValue.toString(), deadline: toDateOnly(commitment.deadline), reason: commitment.reason }, source: fileName } });
      }
    }

    const importId = randomUUID();
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "spreadsheet_import",
      entityId: importId,
      action: "import_project_plan",
      after: { projectId, fileName, rowsRead: report.rowCount, rowsImported: createdRows.size, rowsSkipped: report.rowCount - createdRows.size, invalidRows: report.invalidCount, milestonesCreated, activitiesCreated, indicatorsCreated, sitesCreated },
    });
    return {
      importId,
      rowsRead: report.rowCount,
      rowsImported: createdRows.size,
      rowsSkipped: report.rowCount - createdRows.size,
      milestonesCreated,
      activitiesCreated,
      indicatorsCreated,
      sitesCreated,
    };
  });
}

export async function inspectProjectPlanFile(
  user: AuthenticatedUser | null | undefined,
  projectId: string,
  fileName: string,
  bytes: Buffer
) {
  await assertProjectAccess(user, projectId, MANAGER_ROLES);
  const workbook = await readImportWorkbook(fileName, bytes);
  return { headers: workbook.headers, sampleRows: workbook.rows.slice(0, 6).map(({ rowNumber, cells }) => ({ rowNumber, cells })) };
}
