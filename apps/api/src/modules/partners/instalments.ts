import { Prisma } from "@prisma/client";
import {
  MANAGER_ROLES,
  PARTNERSHIP_VIEW_ROLES,
  cancelPlanSchema,
  idSchema,
  instalmentSchema,
  toDateOnly,
  type GrantInstalments,
  type InstalmentRow,
  type InstalmentStatus,
} from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertHasRole, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";
import { today } from "@/modules/projects/today";

const DAY_MS = 86_400_000;

/** Status is read, never stored: it depends on today's date and on the receipts recorded so far. */
export function instalmentStatus(input: {
  amount: Prisma.Decimal;
  received: Prisma.Decimal;
  dueOn: Date;
  cancelledAt: Date | null;
  asOf: Date;
}): { status: InstalmentStatus; daysOverdue: number | null } {
  if (input.cancelledAt) return { status: "cancelled", daysOverdue: null };
  if (input.received.gte(input.amount)) return { status: "received", daysOverdue: null };
  if (input.dueOn.getTime() < input.asOf.getTime()) {
    return { status: "overdue", daysOverdue: Math.round((input.asOf.getTime() - input.dueOn.getTime()) / DAY_MS) };
  }
  return { status: input.received.gt(0) ? "partly_received" : "upcoming", daysOverdue: null };
}

/** Money recorded against each instalment. Reversals carry the same link, so they net off. */
export async function receivedByInstalment(instalmentIds: string[]): Promise<Map<string, Prisma.Decimal>> {
  if (!instalmentIds.length) return new Map();
  const sums = await prisma.fundReceipt.groupBy({
    by: ["instalmentId"],
    where: { instalmentId: { in: instalmentIds } },
    _sum: { amount: true },
  });
  return new Map(sums.flatMap((row) => (row.instalmentId ? [[row.instalmentId, row._sum.amount ?? new Prisma.Decimal(0)] as const] : [])));
}

/** A receipt may only settle an open instalment of its own grant. */
export async function assertInstalmentOpen(
  db: Prisma.TransactionClient | typeof prisma,
  instalmentId: string,
  grantId: string
): Promise<void> {
  const row = await db.grantInstalment.findUnique({
    where: { id: instalmentId },
    select: { grantId: true, cancelledAt: true },
  });
  if (!row || row.grantId !== grantId) {
    throw new ProjectInputError("That instalment does not belong to this grant.", "instalmentId");
  }
  if (row.cancelledAt) throw new ProjectInputError("That instalment was cancelled.", "instalmentId");
}

function manager(user: AuthenticatedUser | null | undefined): AuthenticatedUser {
  assertHasRole(user, MANAGER_ROLES);
  return user;
}

async function loadGrant(grantId: string) {
  const grant = await prisma.donorGrant.findUnique({
    where: { id: grantId },
    select: { id: true, title: true, currency: true, totalAmount: true, partner: { select: { name: true } } },
  });
  if (!grant) throw new ApiError(404, "not_found", "Grant not found.");
  return grant;
}

/** The expected payments under a grant, with what has arrived against each. */
export async function listGrantInstalments(
  user: AuthenticatedUser | null | undefined,
  grantId: string
): Promise<GrantInstalments> {
  assertHasRole(user, PARTNERSHIP_VIEW_ROLES);
  const grant = await loadGrant(idSchema.parse(grantId));
  const rows = await prisma.grantInstalment.findMany({
    where: { grantId: grant.id },
    orderBy: [{ dueOn: "asc" }, { createdAt: "asc" }],
  });
  const received = await receivedByInstalment(rows.map((row) => row.id));
  const asOf = today();

  const instalments: InstalmentRow[] = rows.map((row) => {
    const got = received.get(row.id) ?? new Prisma.Decimal(0);
    const { status, daysOverdue } = instalmentStatus({
      amount: row.amount,
      received: got,
      dueOn: row.dueOn,
      cancelledAt: row.cancelledAt,
      asOf,
    });
    return {
      id: row.id,
      grantId: row.grantId,
      label: row.label,
      dueOn: toDateOnly(row.dueOn),
      amount: row.amount.toFixed(2),
      received: got.toFixed(2),
      outstanding: Prisma.Decimal.max(row.amount.sub(got), 0).toFixed(2),
      status,
      daysOverdue,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      cancelReason: row.cancelReason,
      createdAt: row.createdAt.toISOString(),
    };
  });
  const scheduled = rows.filter((r) => !r.cancelledAt).reduce((sum, r) => sum.add(r.amount), new Prisma.Decimal(0));
  return {
    grantId: grant.id,
    grantTitle: grant.title,
    partnerName: grant.partner.name,
    currency: grant.currency,
    totalAmount: grant.totalAmount.toFixed(2),
    scheduled: scheduled.toFixed(2),
    unscheduled: grant.totalAmount.sub(scheduled).toFixed(2),
    instalments,
  };
}

/** Add an expected payment. The schedule can never promise more than the grant. */
export async function addInstalment(
  user: AuthenticatedUser | null | undefined,
  grantId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string }> {
  const actor = manager(user);
  const id = idSchema.parse(grantId);
  const data = instalmentSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    // One schedule change at a time per grant, so two requests cannot together overshoot the total.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant-schedule:${id}`}))`;
    const grant = await tx.donorGrant.findUnique({ where: { id }, select: { totalAmount: true } });
    if (!grant) throw new ApiError(404, "not_found", "Grant not found.");
    const existing = await tx.grantInstalment.aggregate({
      where: { grantId: id, cancelledAt: null },
      _sum: { amount: true },
    });
    const scheduled = (existing._sum.amount ?? new Prisma.Decimal(0)).add(data.amount);
    if (scheduled.gt(grant.totalAmount)) {
      throw new ProjectInputError(
        `The schedule would add up to ${scheduled.toFixed(2)}, which is more than the grant (${grant.totalAmount.toFixed(2)}).`,
        "amount"
      );
    }
    const row = await tx.grantInstalment.create({ data: { ...data, grantId: id, createdById: actor.id } });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "grant_instalment",
      entityId: row.id,
      action: "create",
      after: { grantId: id, label: data.label, dueOn: toDateOnly(data.dueOn), amount: data.amount },
      ...meta,
    });
    return { id: row.id };
  });
}

/** Cancel a planned payment. Refused once money has been recorded against it. */
export async function cancelInstalment(
  user: AuthenticatedUser | null | undefined,
  grantId: string,
  instalmentId: string,
  input: unknown,
  meta: AuditRequestMeta = {}
): Promise<{ id: string; cancelledAt: string }> {
  const actor = manager(user);
  const gid = idSchema.parse(grantId);
  const id = idSchema.parse(instalmentId);
  const data = cancelPlanSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant-schedule:${gid}`}))`;
    const row = await tx.grantInstalment.findFirst({ where: { id, grantId: gid } });
    if (!row) throw new ApiError(404, "not_found", "Instalment not found.");
    if (row.cancelledAt) throw new ApiError(409, "conflict", "This instalment is already cancelled.");
    const linked = await tx.fundReceipt.count({ where: { instalmentId: id } });
    if (linked) {
      throw new ApiError(409, "conflict", "Money has been recorded against this instalment, so it cannot be cancelled.");
    }
    const now = new Date();
    await tx.grantInstalment.update({
      where: { id },
      data: { cancelledAt: now, cancelReason: data.reason, cancelledById: actor.id },
    });
    await writeAudit(tx, {
      actorId: actor.id,
      entityType: "grant_instalment",
      entityId: id,
      action: "cancel",
      before: { label: row.label, dueOn: toDateOnly(row.dueOn), amount: row.amount.toFixed(2) },
      after: { cancelledAt: now.toISOString(), reason: data.reason },
      ...meta,
    });
    return { id, cancelledAt: now.toISOString() };
  });
}
