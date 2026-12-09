import {
  addKpiSchema,
  addMilestoneSchema,
  createProjectSchema,
  idSchema,
  kpiTargetSchema,
} from "@nirman/shared";
import { z } from "zod";

export const SETUP_STEPS = ["Project info", "Funding", "Commitments", "Milestones", "Indicators", "Handover"] as const;

export type MilestoneInput = z.input<typeof addMilestoneSchema>;
export type IndicatorInput = z.input<typeof addKpiSchema>;
export type ProjectInput = z.input<typeof createProjectSchema>;
type TemplateTarget = z.input<typeof kpiTargetSchema>;

export interface SetupDraft {
  info: Pick<ProjectInput, "code" | "name" | "description" | "startDate" | "endDate">;
  funding: Pick<ProjectInput, "grantId" | "fundingAmount">;
  milestones: (MilestoneInput & { key: string })[];
  indicators: (IndicatorInput & { key: string; milestoneKey: string })[];
  templateId: string;
  templateTargets: Record<string, { targetValue: string; deadline: string }>;
  partnershipId: string;
  opsId: string;
}

export interface SetupProgress {
  projectId: string | null;
  milestones: Record<string, string>;
  indicators: string[];
}

export interface SetupFieldError {
  step: number;
  field: string;
  message: string;
}

const { code, name, description, startDate, endDate, grantId, fundingAmount } = createProjectSchema.shape;
const information = z.object({ code, name, description, startDate, endDate });
const funding = z.object({ grantId, fundingAmount });
const commitment = addKpiSchema.pick({ name: true, unit: true, targetValue: true, deadline: true });
const indicator = addKpiSchema.pick({ type: true, aggregation: true, frequency: true });

export function projectInput(draft: SetupDraft): ProjectInput {
  const kpiTargets: TemplateTarget[] = Object.entries(draft.templateTargets)
    .filter(([, value]) => value.targetValue.trim() !== "")
    .map(([templateKpiId, value]) => ({
      templateKpiId,
      targetValue: value.targetValue,
      ...(value.deadline ? { deadline: value.deadline } : {}),
    }));
  return {
    ...draft.info,
    ...draft.funding,
    memberIds: [draft.partnershipId, draft.opsId],
    programTemplateId: draft.templateId,
    kpiTargets,
  };
}

export function validateSetupStep(draft: SetupDraft, step: number): SetupFieldError | undefined {
  function issue(result: z.ZodSafeParseResult<unknown>, prefix = "") {
    if (result.success) return undefined;
    const first = result.error.issues[0];
    return first ? { step, field: prefix + first.path.join("."), message: first.message } : undefined;
  }

  switch (step) {
    case 0: {
      const invalid = issue(information.safeParse(draft.info));
      if (invalid) return invalid;
      if (draft.info.endDate < draft.info.startDate) return { step, field: "endDate", message: "End date cannot be before the start date." };
      return undefined;
    }
    case 1:
      return issue(funding.safeParse(draft.funding));
    case 2: {
      for (const [id, value] of Object.entries(draft.templateTargets)) {
        if (!value.targetValue.trim() && value.deadline) return { step, field: `${id}.targetValue`, message: "Enter a target for this deadline." };
      }
      for (const target of projectInput(draft).kpiTargets ?? []) {
        const invalid = issue(kpiTargetSchema.safeParse(target), `${target.templateKpiId}.`);
        if (invalid) return invalid;
      }
      const names = new Set<string>();
      for (const item of draft.indicators) {
        const invalid = issue(commitment.safeParse(item), `${item.key}.`);
        if (invalid) return invalid;
        const name = item.name.trim().toLowerCase();
        if (names.has(name)) return { step, field: `${item.key}.name`, message: "Use a different name for each indicator." };
        names.add(name);
      }
      return undefined;
    }
    case 3:
      for (const item of draft.milestones) {
        const invalid = issue(addMilestoneSchema.safeParse(item), `${item.key}.`);
        if (invalid) return invalid;
      }
      return undefined;
    case 4:
      for (const item of draft.indicators) {
        const invalid = issue(indicator.safeParse(item), `${item.key}.`);
        if (invalid) return invalid;
      }
      return undefined;
    case 5:
      if (!idSchema.safeParse(draft.partnershipId).success) return { step, field: "partnershipId", message: "Choose a Partnership Manager." };
      if (!idSchema.safeParse(draft.opsId).success) return { step, field: "opsId", message: "Choose an Operations Manager." };
      return undefined;
  }
}

type SetupPost = (path: string, body: ProjectInput | IndicatorInput | MilestoneInput) => Promise<{ id: string }>;

/** Record each successful append locally so a retry starts at the first unfinished item. */
export async function saveProjectSetup(draft: SetupDraft, existing: SetupProgress, post: SetupPost, onProgress: (progress: SetupProgress) => void) {
  const projectId = existing.projectId ?? (await post("/api/projects", projectInput(draft))).id;
  const projectPath = `/api/projects/${encodeURIComponent(projectId)}`;
  let progress = { ...existing, projectId };
  onProgress(progress);
  for (const { key, ...item } of draft.milestones) {
    if (progress.milestones[key]) continue;
    const { id } = await post(`${projectPath}/milestones`, item);
    progress = { ...progress, milestones: { ...progress.milestones, [key]: id } };
    onProgress(progress);
  }
  for (const { key, milestoneKey, ...item } of draft.indicators) {
    if (progress.indicators.includes(key)) continue;
    await post(`${projectPath}/kpis`, { ...item, milestoneId: progress.milestones[milestoneKey] });
    progress = { ...progress, indicators: [...progress.indicators, key] };
    onProgress(progress);
  }
  return projectId;
}
