import { TEAM_ROLES, type InteractionDto } from "@nirman/shared";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { funderContacts, projectTeam } from "./recipients";
import { notifySafely } from "./service";

/*
 * What people are told, and when. Wording is plain and never carries money figures or other
 * people's details, because it can show on a lock screen or in an email preview. Every function
 * here runs after the action has been saved and never throws.
 */

const projectLabel = async (projectId: string) =>
  (await prisma.project.findUnique({ where: { id: projectId }, select: { code: true, name: true } })) ?? { code: "", name: "a project" };

/** A field agent sent an update: the project's operations managers need to check it. */
export function fieldUpdateReceived(projectId: string, submissionId: string, siteName: string | null) {
  return notifySafely(
    (async () => ({
      userIds: await projectTeam(prisma, projectId, ["OPS_MANAGER"]),
      kind: "field_update_received" as const,
      title: "New field update to check",
      body: `${siteName ?? "A site"} sent an update for ${(await projectLabel(projectId)).code}.`,
      url: `/projects/${projectId}/submissions/${submissionId}`,
      projectId,
      dedupeKey: `field-update:${submissionId}`,
    }))()
  );
}

/** The first check is done: either partnership reviews it, or the field agent is asked to fix it. */
export function firstCheckDone(input: { projectId: string; submissionId: string; submittedById: string; passed: boolean }) {
  return notifySafely(
    (async () =>
      input.passed
        ? {
            userIds: await projectTeam(prisma, input.projectId, ["PARTNERSHIP_MANAGER"]),
            kind: "update_ready_for_review" as const,
            title: "An update is ready for review",
            body: `A checked field update for ${(await projectLabel(input.projectId)).code} is waiting for your review.`,
            url: "/reviews",
            projectId: input.projectId,
            dedupeKey: `ready:${input.submissionId}`,
          }
        : {
            userIds: [input.submittedById],
            kind: "changes_requested" as const,
            title: "Changes asked for on your update",
            body: "Open your update to see what to fix, then send a corrected one.",
            url: "/field",
            projectId: input.projectId,
            dedupeKey: `changes:${input.submissionId}`,
          })()
  );
}

/** The final review: the person who sent the update is told how it went. */
export function reviewDone(input: { projectId: string; submissionId: string; submittedById: string; approved: boolean }) {
  return notifySafely({
    userIds: [input.submittedById],
    kind: input.approved ? "update_verified" : "changes_requested",
    title: input.approved ? "Your update was verified" : "Changes asked for on your update",
    body: input.approved ? "Thank you. It now counts towards the project." : "Open your update to see what to fix, then send a corrected one.",
    url: "/field",
    projectId: input.projectId,
    dedupeKey: `review:${input.submissionId}`,
  });
}

/** A field agent raised a problem: operations and partnership on the project should see it. */
export function blockerRaised(projectId: string, commentId: string, siteName: string | null) {
  return notifySafely(
    (async () => ({
      userIds: await projectTeam(prisma, projectId, ["OPS_MANAGER", "PARTNERSHIP_MANAGER"]),
      kind: "blocker_raised" as const,
      title: "A blocker was raised",
      body: `${siteName ?? "A site"} raised a problem on ${(await projectLabel(projectId)).code}.`,
      url: `/projects/${projectId}`,
      projectId,
      dedupeKey: `blocker:${commentId}`,
    }))()
  );
}

/** A blocker a field agent raised has been sorted. */
export function blockerResolved(projectId: string, commentId: string, authorId: string) {
  return notifySafely({
    userIds: [authorId],
    kind: "blocker_resolved",
    title: "Your blocker was sorted",
    body: "The team has marked your problem as resolved.",
    url: "/field",
    projectId,
    dedupeKey: `blocker-resolved:${commentId}`,
  });
}

/** Spending was queried: whoever recorded it needs to put it right. */
export function expenseQueried(projectId: string, expenseId: string, recordedById: string) {
  return notifySafely({
    userIds: [recordedById],
    kind: "expense_queried",
    title: "Spending was queried",
    body: "A spending entry needs a bill or an explanation. Open the project to see which one.",
    url: `/projects/${projectId}`,
    projectId,
    dedupeKey: `expense-queried:${expenseId}`,
  });
}

/** A report was issued: the funder contacts of every funder of the project. */
export function reportIssued(projectId: string, snapshotId: string) {
  return notifySafely(
    (async () => ({
      userIds: await funderContacts(prisma, projectId),
      kind: "report_issued" as const,
      title: "A new report is available",
      body: `A report for ${(await projectLabel(projectId)).name} has been shared with you.`,
      url: "/portal/reports",
      projectId,
      dedupeKey: `report-issued:${snapshotId}`,
    }))()
  );
}

/** A funder asked about a report: the project's partnership managers. */
export function funderQuestion(projectId: string, messageId: string, funderName: string) {
  return notifySafely(
    (async () => ({
      userIds: await projectTeam(prisma, projectId, ["PARTNERSHIP_MANAGER"]),
      kind: "funder_question" as const,
      title: "A funder asked about a report",
      body: `${funderName} wrote about a report for ${(await projectLabel(projectId)).code}.`,
      url: `/projects/${projectId}`,
      projectId,
      dedupeKey: `funder-question:${messageId}`,
    }))()
  );
}

/** Nirmaan answered a funder: that funder's contacts. */
export function funderReply(projectId: string, messageId: string, partnerId: string) {
  return notifySafely(
    (async () => ({
      userIds: await funderContacts(prisma, projectId, partnerId),
      kind: "funder_reply" as const,
      title: "Nirmaan replied about your report",
      body: "There is a new reply on a report you asked about.",
      url: "/portal/reports",
      projectId,
      dedupeKey: `funder-reply:${messageId}`,
    }))()
  );
}

export function interactionAckRequested(interaction: InteractionDto, meta: AuditRequestMeta) {
  const { id, projectId, authorId, acks } = interaction;
  return notifySafely({
    userIds: acks.map((ack) => ack.userId),
    kind: "interaction_ack_required",
    title: "An interaction needs your acknowledgement",
    body: "Review the new entry and acknowledge that you have read it.",
    url: projectId ? `/projects/${encodeURIComponent(projectId)}` : "/dashboard",
    projectId,
    dedupeKey: `interaction-ack:${id}`,
    audit: { ...meta, actorId: authorId },
  });
}

const escalationTitles = {
  raised: "A project escalation was raised",
  commented: "An administrator commented on an escalation",
  resolved: "A project escalation was resolved",
} as const;

export function escalationChanged(interaction: InteractionDto, step: keyof typeof escalationTitles, meta: AuditRequestMeta) {
  const { id, projectId, authorId } = interaction;
  if (!projectId) return;
  return notifySafely((async () => {
    const recipients = await prisma.user.findMany({
      where: {
        disabledAt: null,
        OR: [
          { role: "admin" },
          { role: { in: [...TEAM_ROLES] }, projectMemberships: { some: { projectId, role: { not: "VIEWER" } } } },
        ],
      },
      select: { id: true },
    });
    return {
      userIds: recipients.map((user) => user.id),
      kind: `escalation_${step}` as const,
      title: escalationTitles[step],
      body: "Open the project to see the update in its communication log.",
      url: `/projects/${encodeURIComponent(projectId)}`,
      projectId,
      dedupeKey: `escalation-step:${id}`,
      audit: { ...meta, actorId: authorId },
    };
  })());
}
