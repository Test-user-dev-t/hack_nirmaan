import type { SubmissionFormContext } from "@nirman/shared";
import type { ActivityDraft } from "@/lib/submission-form";

export interface OperationsFormOptions {
  userId: string;
  taskId?: string;
  initialMilestoneId?: string;
  taskActivityId?: string;
  milestones: { id: string; title: string }[];
  activityMilestones: Record<string, string>;
  approvedTotals: Record<string, string>;
  targets: Record<string, string | null>;
}

const CHALLENGES_HEADING = "Challenges or blockers:\n";

export function splitProgressNotes(notes: string) {
  if (notes.startsWith(CHALLENGES_HEADING)) {
    return { notes: "", challenges: notes.slice(CHALLENGES_HEADING.length) };
  }
  const divider = `\n\n${CHALLENGES_HEADING}`;
  const index = notes.lastIndexOf(divider);
  return index === -1
    ? { notes, challenges: "" }
    : { notes: notes.slice(0, index), challenges: notes.slice(index + divider.length) };
}

export function joinProgressNotes(notes: string, challenges: string) {
  if (!challenges) return notes;
  return `${notes ? `${notes}\n\n` : ""}${CHALLENGES_HEADING}${challenges}`;
}

export function focusActivities(
  activities: SubmissionFormContext["activities"],
  options: OperationsFormOptions | undefined,
  milestoneId: string,
  draft: Record<string, ActivityDraft>,
  errors: Record<string, string>,
) {
  if (!options) return activities;
  const visible = activities.filter(({ id }) => !milestoneId || options.activityMilestones[id] === milestoneId
    || id === options.taskActivityId || draft[id]?.state || draft[id]?.note || errors[`state:${id}`] || errors[`note:${id}`]);
  return [
    ...visible.filter(({ id }) => id === options.taskActivityId),
    ...visible.filter(({ id }) => id !== options.taskActivityId),
  ];
}
