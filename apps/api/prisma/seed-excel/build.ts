/**
 * Turns the tracker's rows into the records the app stores: partners, grants, projects, sites,
 * people, line items (milestones and activities), KPIs, approved monthly updates, blockers, notes
 * and report due dates. Pure: no database. The caller writes the plan in one transaction.
 *
 * Every date is moved forward by `shiftMonths`, so the tracker's "as of" month becomes this month
 * and the portfolio reads as live. Nothing is dated after today.
 */
import { randomUUID } from "node:crypto";
import type { ActivityState, PartnerKind, Prisma, ProjectRole, ProjectStatus } from "@prisma/client";
import {
  addDays,
  canonicalState,
  displayCase,
  emailSlug,
  firstNameKey,
  isBlank,
  isoDay,
  lineItemState,
  levenshtein,
  lineItemTitle,
  monthCell,
  monthEnd,
  monthStart,
  parseDay,
  parsePeriod,
  personDisplay,
  personKey,
  pickDisplay,
  samePlace,
  shiftMonths,
  similarity,
  soundKey,
  textKey,
  utcDate,
} from "./parse";
import {
  VERTICALS,
  type DashboardRow,
  type DetailedRow,
  type ReportRow,
  type SkillsRow,
  type Tracker,
  type Vertical,
  type VerticalKey,
} from "./workbook";

export const EMAIL_DOMAIN = "nirmaan.example";

export interface BuildContext {
  shiftMonths: number;
  today: Date;
  /** The tracker's own "as of" date, before the shift. */
  asOf: Date;
  importerId: string;
  templateIds: Record<VerticalKey, string>;
  reportKindIds: { progress: string; annual: string };
  /** Demo logins from the base seed that should see a real portfolio. */
  demo: { partnershipId: string | null; opsId: string | null };
  /** Emails already taken in the database. */
  takenEmails: ReadonlySet<string>;
}

export interface PlannedUser {
  id: string;
  name: string;
  email: string;
  role: "partnership" | "ops" | "field";
}

export interface ImportPlan {
  users: PlannedUser[];
  partners: Prisma.PartnerCreateManyInput[];
  grants: Prisma.DonorGrantCreateManyInput[];
  funding: Prisma.ProjectFundingCreateManyInput[];
  projects: Prisma.ProjectCreateManyInput[];
  sites: Prisma.SiteCreateManyInput[];
  members: Prisma.ProjectMemberCreateManyInput[];
  milestones: Prisma.MilestoneCreateManyInput[];
  activities: Prisma.ActivityCreateManyInput[];
  kpis: Prisma.KpiCreateManyInput[];
  commitments: Prisma.CommitmentVersionCreateManyInput[];
  planned: Prisma.PlannedValueCreateManyInput[];
  submissions: Prisma.SubmissionCreateManyInput[];
  kpiValues: Prisma.SubmissionKpiValueCreateManyInput[];
  activityStates: Prisma.SubmissionActivityStatusCreateManyInput[];
  reviews: Prisma.ReviewCreateManyInput[];
  comments: Prisma.CommentCreateManyInput[];
  dues: Prisma.ReportDueCreateManyInput[];
  audits: Prisma.AuditLogCreateManyInput[];
  /** Merges, conflicts and rows that could not be placed, for the person running the import. */
  log: string[];
}

// ---------------------------------------------------------------- projects and sites

interface SiteDraft {
  id: string;
  key: string;
  name: string;
  district: string | null;
  state: string | null;
  beneficiaries: number | null;
  started: boolean;
}

interface ProjectDraft {
  id: string;
  vertical: Vertical;
  donorKey: string;
  donorNames: string[];
  projectNames: string[];
  dashboards: DashboardRow[];
  detailed: DetailedRow[];
  skills: SkillsRow[];
  reports: ReportRow[];
  sites: Map<string, SiteDraft>;
  /** People by role on this project: person key → role words seen. */
  people: Map<string, Set<PersonRole>>;
  /** Field people: person key → site id. */
  centreSites: Map<string, string>;
}

type PersonRole = "partnership" | "lead" | "verticalLead" | "centre" | "finance";

function vertical(key: VerticalKey): Vertical {
  return VERTICALS.find((v) => v.key === key)!;
}

function projectLabel(draft: ProjectDraft): string {
  const named = draft.projectNames.filter((name) => !isBlank(name));
  return named.length ? pickDisplay(named) : `${pickDisplay(draft.donorNames)} ${draft.vertical.name}`;
}

class Portfolio {
  readonly drafts: ProjectDraft[] = [];
  private readonly byKey = new Map<string, ProjectDraft>();

  constructor(
    private readonly log: string[],
    private readonly donorKey: (donor: string) => string
  ) {}

  private key(vertical: VerticalKey, donor: string, project: string): string {
    return `${vertical}|${this.donorKey(donor)}|${textKey(project || donor)}`;
  }

  add(verticalKey: VerticalKey, donor: string, project: string): ProjectDraft {
    const key = this.key(verticalKey, donor, project);
    let draft = this.byKey.get(key);
    if (!draft) {
      draft = {
        id: randomUUID(),
        vertical: vertical(verticalKey),
        donorKey: this.donorKey(donor),
        donorNames: [],
        projectNames: [],
        dashboards: [],
        detailed: [],
        skills: [],
        reports: [],
        sites: new Map(),
        people: new Map(),
        centreSites: new Map(),
      };
      this.byKey.set(key, draft);
      this.drafts.push(draft);
    }
    draft.donorNames.push(donor);
    if (!isBlank(project)) draft.projectNames.push(project);
    return draft;
  }

  /**
   * The project a detail, skills or report row belongs to: the same donor and project name, or
   * the closest name from the same donor in the same vertical. Null when nothing is close.
   */
  match(verticalKey: VerticalKey, donor: string, project: string): ProjectDraft | null {
    const exact = this.byKey.get(this.key(verticalKey, donor, project));
    if (exact) return exact;
    const sameDonor = this.drafts.filter(
      (d) => d.vertical.key === verticalKey && d.dashboards.length > 0 && similarity(pickDisplay(d.donorNames), donor) >= 0.85
    );
    if (!sameDonor.length) return null;
    const scored = sameDonor
      .map((d) => ({ draft: d, score: isBlank(project) ? 0 : similarity(projectLabel(d), project) }))
      .sort((a, b) => b.score - a.score);
    if (scored[0]!.score >= 0.7) return scored[0]!.draft;
    if (sameDonor.length === 1) {
      this.log.push(`Matched "${donor} / ${project}" (${verticalKey}) to the donor's only project "${projectLabel(sameDonor[0]!)}".`);
      return sameDonor[0]!;
    }
    return null;
  }
}

function siteFor(draft: ProjectDraft, name: string, district: string, state: string, log: string[]): SiteDraft {
  const label = isBlank(name) ? (isBlank(district) ? "Main site" : displayCase(district)) : displayCase(name);
  const key = textKey(label);
  const existing =
    draft.sites.get(key) ??
    [...draft.sites.values()].find((site) => samePlace(site.name, label));
  if (existing) {
    if (existing.key !== key && !existing.name.includes(label)) {
      log.push(`Treated site "${label}" as "${existing.name}" in ${projectLabel(draft)}.`);
    }
    return existing;
  }
  const site: SiteDraft = {
    id: randomUUID(),
    key,
    name: label.slice(0, 120),
    district: isBlank(district) ? null : displayCase(district),
    state: canonicalState(state),
    beneficiaries: null,
    started: false,
  };
  draft.sites.set(key, site);
  return site;
}

// ---------------------------------------------------------------- people

interface Person {
  key: string;
  names: string[];
  roles: Map<PersonRole, number>;
}

class People {
  readonly byKey = new Map<string, Person>();

  note(name: string, role: PersonRole): string {
    const key = personKey(name);
    const person: Person = this.byKey.get(key) ?? { key, names: [], roles: new Map() };
    person.names.push(name);
    person.roles.set(role, (person.roles.get(role) ?? 0) + 1);
    this.byKey.set(key, person);
    return key;
  }

  /**
   * Merge spellings of the same person: "Sashidhar" and "Sasidhar", or a first name on its own
   * ("Ravichandra") when exactly one full name starts with it ("Ravichandra Battani").
   * Returns old key → surviving key.
   */
  merge(log: string[]): Map<string, string> {
    const into = new Map<string, string>();
    const absorb = (from: Person, to: Person, why: string) => {
      log.push(`Merged "${pickDisplay(from.names)}" into "${preferredName(to)}" (${why}).`);
      to.names.push(...from.names);
      for (const [role, count] of from.roles) to.roles.set(role, (to.roles.get(role) ?? 0) + count);
      this.byKey.delete(from.key);
      into.set(from.key, to.key);
    };
    const bySound = new Map<string, Person>();
    for (const person of [...this.byKey.values()].sort((a, b) => b.names.length - a.names.length)) {
      const sound = soundKey(person.key);
      const twin = bySound.get(sound);
      if (twin) absorb(person, twin, "same name, different spelling");
      else bySound.set(sound, person);
    }
    const people = [...this.byKey.values()];
    for (const person of people) {
      if (!this.byKey.has(person.key)) continue;
      const single = pickDisplay(person.names).split(" ").length === 1;
      if (!single) continue;
      const first = firstNameKey(person.names[0]!);
      const fuller = people.filter(
        (other) => other !== person && this.byKey.has(other.key) && pickDisplay(other.names).split(" ").length > 1 && firstNameKey(other.names[0]!) === first
      );
      if (fuller.length === 1) absorb(person, fuller[0]!, "first name only");
    }
    // Follow chains (a → b → c) so every old key points at a survivor.
    for (const [from, to] of into) {
      let target = to;
      while (into.has(target)) target = into.get(target)!;
      into.set(from, target);
    }
    return into;
  }
}

function accountRole(person: Person): PlannedUser["role"] | null {
  const count = (role: PersonRole) => person.roles.get(role) ?? 0;
  const managing = count("partnership");
  const leading = count("lead") + count("verticalLead");
  if (managing === 0 && leading === 0) return count("centre") > 0 ? "field" : null;
  return managing > leading ? "partnership" : "ops";
}

function preferredName(person: Person): string {
  const shown = person.names.map(personDisplay);
  const most = Math.max(...shown.map((name) => name.split(" ").length));
  return pickDisplay(shown.filter((name) => name.split(" ").length === most));
}

// ---------------------------------------------------------------- dates

interface Dated {
  start: Date | null;
  end: Date | null;
}

function agreementPeriod(rows: readonly DashboardRow[], lineItems: readonly Dated[]): Dated & { months: number | null } {
  let months: number | null = null;
  for (const row of rows) {
    const period = parsePeriod(row.agreementPeriod);
    if (period.start && period.end) return { start: period.start, end: period.end, months: null };
    months ??= period.months;
  }
  const starts = lineItems.map((item) => item.start).filter((d): d is Date => d !== null);
  const ends = lineItems.map((item) => item.end).filter((d): d is Date => d !== null);
  for (const row of rows) {
    const fy = parsePeriod(row.financialYear);
    if (fy.start && fy.end) {
      const start = starts.length ? new Date(Math.min(fy.start.getTime(), ...starts.map((d) => d.getTime()))) : fy.start;
      const fallbackEnd = months ? addDays(shiftMonths(start, months), -1) : fy.end;
      const end = ends.length ? new Date(Math.max(fallbackEnd.getTime(), ...ends.map((d) => d.getTime()))) : fallbackEnd;
      return { start, end, months };
    }
  }
  if (starts.length && ends.length) {
    return {
      start: new Date(Math.min(...starts.map((d) => d.getTime()))),
      end: new Date(Math.max(...ends.map((d) => d.getTime()))),
      months,
    };
  }
  return { start: utcDate(2025, 3, 1), end: utcDate(2026, 2, 31), months };
}

// ---------------------------------------------------------------- donors

/**
 * One key per donor across every sheet. Spellings one letter apart ("CapitaLand", "Capital land")
 * are the same donor; names that only share words ("PepsiCo", "PepsiCo India") are not merged.
 */
function donorKeys(tracker: Tracker, log: string[]): (donor: string) => string {
  const counts = new Map<string, { count: number; names: string[] }>();
  const rows = [...tracker.dashboards, ...tracker.detailed, ...tracker.skills, ...tracker.reports];
  for (const row of rows) {
    const key = textKey(row.donor);
    if (!key) continue;
    const entry = counts.get(key) ?? { count: 0, names: [] };
    entry.count += 1;
    entry.names.push(row.donor);
    counts.set(key, entry);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
  const canonical = new Map<string, string>();
  for (const [key, entry] of ranked) {
    const twin = ranked.find(
      ([other]) => other !== key && canonical.get(other) === other && Math.min(key.length, other.length) >= 6 && levenshtein(key, other) <= 1
    );
    if (twin) {
      canonical.set(key, twin[0]);
      log.push(`Treated donor "${pickDisplay(entry.names)}" as "${pickDisplay(twin[1].names)}" (spelling).`);
    } else {
      canonical.set(key, key);
    }
  }
  return (donor) => canonical.get(textKey(donor)) ?? textKey(donor);
}

// ---------------------------------------------------------------- the plan

export function buildPlan(tracker: Tracker, context: BuildContext): ImportPlan {
  const log: string[] = [];
  // A month's last day stays its month's last day (30 June + 9 months = 31 March).
  const shift = (date: Date) =>
    date.getTime() === monthEnd(date).getTime() ? monthEnd(shiftMonths(monthStart(date), context.shiftMonths)) : shiftMonths(date, context.shiftMonths);
  const today = context.today;
  const asOf = shift(context.asOf);
  const reportedAt = asOf.getTime() > today.getTime() ? today : asOf;
  const plan: ImportPlan = {
    users: [], partners: [], grants: [], funding: [], projects: [], sites: [], members: [], milestones: [],
    activities: [], kpis: [], commitments: [], planned: [], submissions: [], kpiValues: [], activityStates: [],
    reviews: [], comments: [], dues: [], audits: [], log,
  };

  // 1. Projects and sites from the dashboards; people by role.
  const portfolio = new Portfolio(log, donorKeys(tracker, log));
  const people = new People();
  const noteOn = (draft: ProjectDraft, name: string, role: PersonRole, siteId?: string) => {
    const key = people.note(name, role);
    const roles = draft.people.get(key) ?? new Set<PersonRole>();
    roles.add(role);
    draft.people.set(key, roles);
    if (role === "centre" && siteId && !draft.centreSites.has(key)) draft.centreSites.set(key, siteId);
  };
  for (const row of tracker.dashboards) {
    const draft = portfolio.add(row.vertical, row.donor, row.project);
    draft.dashboards.push(row);
    const site = siteFor(draft, row.site, row.district, row.state, log);
    if (row.beneficiaries) site.beneficiaries = (site.beneficiaries ?? 0) + row.beneficiaries;
    if (!/not started/i.test(row.status)) site.started = true;
    row.partnershipManagers.forEach((name) => noteOn(draft, name, "partnership"));
    row.projectLeads.forEach((name) => noteOn(draft, name, "lead"));
    row.verticalLeads.forEach((name) => noteOn(draft, name, "verticalLead"));
    row.financeContacts.forEach((name) => noteOn(draft, name, "finance"));
    row.centreManagers.forEach((name) => noteOn(draft, name, "centre", site.id));
  }

  // 2. Line items and skills rows join their project (or start one when no dashboard row matches).
  let unmatchedDetail = 0;
  for (const row of tracker.detailed) {
    let draft = portfolio.match(row.vertical, row.donor, row.project);
    if (!draft) {
      unmatchedDetail += 1;
      draft = portfolio.add(row.vertical, row.donor, row.project);
    }
    draft.detailed.push(row);
    row.projectLeads.forEach((name) => noteOn(draft!, name, "lead"));
  }
  for (const row of tracker.skills) {
    let draft = portfolio.match("skills", row.donor, row.project);
    if (!draft) {
      unmatchedDetail += 1;
      draft = portfolio.add("skills", row.donor, row.project);
    }
    draft.skills.push(row);
    const site = siteFor(draft, row.site, row.district, row.state, log);
    row.projectLeads.forEach((name) => noteOn(draft!, name, "lead"));
    row.centreManagers.forEach((name) => noteOn(draft!, name, "centre", site.id));
  }
  if (unmatchedDetail) log.push(`${unmatchedDetail} detail rows had no dashboard row; their projects were made from the detail rows alone.`);

  let unmatchedReports = 0;
  for (const row of tracker.reports) {
    const verticalKey = VERTICALS.find((v) => v.reportsLabel.test(row.verticalLabel))?.key;
    const draft = verticalKey ? portfolio.match(verticalKey, row.donor, row.project) : null;
    if (draft) draft.reports.push(row);
    else unmatchedReports += 1;
  }
  if (unmatchedReports) log.push(`${unmatchedReports} "Reports Status" rows matched no project and were left out.`);

  // 3. People: merge spellings, give each one account role, create logins.
  const merged = people.merge(log);
  const resolve = (key: string) => merged.get(key) ?? key;
  const userIdByKey = new Map<string, string>();
  const roleByKey = new Map<string, PlannedUser["role"]>();
  const takenEmails = new Set(context.takenEmails);
  for (const person of [...people.byKey.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    const role = accountRole(person);
    if (!role) continue;
    const name = preferredName(person);
    const managing = person.roles.get("partnership") ?? 0;
    const leading = (person.roles.get("lead") ?? 0) + (person.roles.get("verticalLead") ?? 0);
    if (managing > 0 && leading > 0) {
      log.push(`${name} is a partnership manager on ${managing} rows and a lead on ${leading}; their account is "${role}".`);
    }
    let email = `${emailSlug(name)}@${EMAIL_DOMAIN}`;
    for (let n = 2; takenEmails.has(email); n += 1) email = `${emailSlug(name)}.${n}@${EMAIL_DOMAIN}`;
    takenEmails.add(email);
    const id = randomUUID();
    plan.users.push({ id, name, email, role });
    userIdByKey.set(person.key, id);
    roleByKey.set(person.key, role);
  }

  // 4. Partners.
  const partnerIdByDonor = new Map<string, string>();
  const donorNames = new Map<string, string[]>();
  for (const draft of portfolio.drafts) {
    donorNames.set(draft.donorKey, [...(donorNames.get(draft.donorKey) ?? []), ...draft.donorNames]);
  }
  const partnerNames: string[] = [];
  for (const [key, names] of donorNames) {
    const name = pickDisplay(names);
    const kind: PartnerKind = /foundation|trust/i.test(name) ? "FOUNDATION" : "CORPORATE";
    const id = randomUUID();
    partnerIdByDonor.set(key, id);
    plan.partners.push({ id, name, kind });
    partnerNames.push(name);
  }
  for (let i = 0; i < partnerNames.length; i += 1) {
    for (let j = i + 1; j < partnerNames.length; j += 1) {
      if (similarity(partnerNames[i]!, partnerNames[j]!) >= 0.85) {
        log.push(`Partners "${partnerNames[i]}" and "${partnerNames[j]}" look alike; kept apart. Merge them in the app if they are the same.`);
      }
    }
  }

  // 5. Each project with its sites, team, line items, KPIs, updates and report dues.
  const codeCounters = new Map<string, number>();
  const membersByUser = new Map<string, string[]>();
  for (const draft of portfolio.drafts.sort((a, b) => VERTICALS.indexOf(a.vertical) - VERTICALS.indexOf(b.vertical))) {
    const counter = (codeCounters.get(draft.vertical.code) ?? 0) + 1;
    codeCounters.set(draft.vertical.code, counter);
    const code = `NIR-${draft.vertical.code}-${String(counter).padStart(3, "0")}`;
    const name = projectLabel(draft).slice(0, 160);
    const donorName = pickDisplay(draft.donorNames);

    for (const row of draft.detailed) siteFor(draft, row.site, row.district, row.state, log);
    const lineItems = draft.detailed.map((row) => ({ row, start: parseDay(row.start), end: parseDay(row.end) }));
    const period = agreementPeriod(draft.dashboards, lineItems);
    const startDate = shift(period.start!);
    const endDate = shift(period.end!);
    const statuses = draft.dashboards.map((row) => row.status).filter((s) => !isBlank(s));
    const closed = draft.reports.some((row) => /closed/i.test(row.remarks));
    let status: ProjectStatus = "ACTIVE";
    if (closed || (statuses.length > 0 && statuses.every((s) => /complet/i.test(s)))) status = "COMPLETED";
    else if (statuses.length > 0 && statuses.every((s) => /hold|paused/i.test(s))) status = "ON_HOLD";

    const fyLabel = draft.dashboards.map((row) => row.financialYear).find((text) => !isBlank(text)) ?? "";
    plan.projects.push({
      id: draft.id,
      code,
      name,
      description: [
        `${draft.vertical.name} project with ${donorName}, imported from Nirmaan's Excel tracker.`,
        fyLabel ? `The tracker lists it under "${fyLabel}".` : "",
        context.shiftMonths ? `Dates are moved forward ${context.shiftMonths} months so this sample reads as current.` : "",
      ].filter(Boolean).join(" "),
      status,
      programTemplateId: context.templateIds[draft.vertical.key],
      startDate,
      endDate,
      siteLabel: draft.vertical.siteLabel,
      createdById: context.importerId,
      createdAt: startDate.getTime() < today.getTime() ? startDate : today,
    });
    for (const site of draft.sites.values()) {
      plan.sites.push({ id: site.id, projectId: draft.id, name: site.name, district: site.district, state: site.state });
    }

    // Money is not in the tracker: one grant per project with no amount, so the funder link exists.
    const grantId = randomUUID();
    plan.grants.push({
      id: grantId,
      partnerId: partnerIdByDonor.get(draft.donorKey)!,
      title: `${name}: amount not in the tracker`,
      agreementRef: null,
      totalAmount: "0",
      startDate,
      endDate,
    });
    plan.funding.push({ projectId: draft.id, grantId, amount: "0" });

    // Team: memberships follow each person's account role (the app only lets a partnership
    // account manage a project and an ops account run one).
    const teamIds = new Set<string>();
    const addMember = (userId: string, role: ProjectRole, siteId: string | null) => {
      if (teamIds.has(userId)) return;
      teamIds.add(userId);
      plan.members.push({ id: randomUUID(), projectId: draft.id, userId, role, siteId });
      membersByUser.set(userId, [...(membersByUser.get(userId) ?? []), draft.id]);
    };
    const leads: string[] = [];
    let managers = 0;
    for (const [rawKey, roles] of draft.people) {
      const key = resolve(rawKey);
      const userId = userIdByKey.get(key);
      const role = roleByKey.get(key);
      if (!userId || !role) continue;
      if (role === "partnership") {
        addMember(userId, "PARTNERSHIP_MANAGER", null);
        managers += 1;
      } else if (role === "ops") {
        addMember(userId, "OPS_MANAGER", null);
        if (roles.has("lead")) leads.unshift(userId);
        else leads.push(userId);
      } else {
        const siteId = draft.centreSites.get(rawKey) ?? [...draft.sites.values()][0]?.id ?? null;
        if (siteId) addMember(userId, "FIELD", siteId);
      }
    }
    if (managers === 0 && context.demo.partnershipId) addMember(context.demo.partnershipId, "PARTNERSHIP_MANAGER", null);
    if (leads.length === 0 && context.demo.opsId) {
      addMember(context.demo.opsId, "OPS_MANAGER", null);
      leads.push(context.demo.opsId);
    }
    const leadId = leads[0] ?? context.importerId;

    // Line items: one milestone per line item title, one activity per line item and site.
    const milestones = new Map<string, { id: string; title: string; target: Date | null; first: number }>();
    const activityByRow = new Map<DetailedRow, { id: string; finalState: ActivityState }>();
    lineItems.forEach(({ row, end }, index) => {
      const title = lineItemTitle(row.lineItem);
      const key = textKey(title);
      const shiftedEnd = end ? shift(end) : null;
      const milestone = milestones.get(key) ?? { id: randomUUID(), title, target: null, first: index };
      if (shiftedEnd && (!milestone.target || shiftedEnd.getTime() > milestone.target.getTime())) milestone.target = shiftedEnd;
      milestones.set(key, milestone);
      const site = siteFor(draft, row.site, row.district, row.state, log);
      const leadKey = row.projectLeads[0] ? resolve(personKey(row.projectLeads[0])) : null;
      const owner = leadKey && roleByKey.get(leadKey) === "ops" ? userIdByKey.get(leadKey)! : leadId;
      const activityId = randomUUID();
      plan.activities.push({
        id: activityId,
        milestoneId: milestone.id,
        title: title,
        ownerId: owner,
        dueDate: shiftedEnd,
        siteId: site.id,
        sortOrder: index,
      });
      activityByRow.set(row, { id: activityId, finalState: lineItemState(row.primaryStatus, row.secondaryStatus, row.rag) });
      if (/red|amber/i.test(row.rag) && !isBlank(row.reason)) {
        plan.comments.push({
          id: randomUUID(),
          projectId: draft.id,
          activityId,
          authorId: context.importerId,
          body: `${displayCase(row.rag)} in the tracker: ${row.reason}`.slice(0, 2000),
          isBlocker: true,
          createdAt: reportedAt,
        });
      }
    });
    let sortOrder = 0;
    for (const milestone of [...milestones.values()].sort((a, b) => a.first - b.first)) {
      plan.milestones.push({
        id: milestone.id,
        projectId: draft.id,
        title: milestone.title,
        targetDate: milestone.target ?? endDate,
        sortOrder: sortOrder++,
      });
    }

    // KPIs.
    const kpis = buildKpis(draft, plan, context, shift, startDate, endDate);

    // Updates: one approved update per month the tracker has something for, then the tracker's
    // latest statuses in the "as of" month. Months after today are left out.
    type MonthUpdate = { start: Date; notes: string[]; states: Map<string, { state: ActivityState; note: string | null }>; values: { kpiId: string; siteId: string | null; value: number }[] };
    const months = new Map<number, MonthUpdate>();
    const monthFor = (date: Date) => {
      const start = monthStart(date);
      const entry: MonthUpdate = months.get(start.getTime()) ?? { start, notes: [], states: new Map(), values: [] };
      months.set(start.getTime(), entry);
      return entry;
    };
    for (const { row } of lineItems) {
      const activity = activityByRow.get(row)!;
      let last: ActivityState | null = null;
      const cells = [...row.months].sort((a, b) => a.year * 12 + a.month0 - (b.year * 12 + b.month0));
      for (const cell of cells) {
        const parsed = monthCell(cell.text);
        if (!parsed) continue;
        const when = shift(utcDate(cell.year, cell.month0, 1));
        if (when.getTime() > today.getTime()) continue;
        // A note after the work was done ("Monitoring", "100") does not reopen it.
        const state: ActivityState = last === "COMPLETED" && !parsed.explicit ? "COMPLETED" : parsed.state;
        monthFor(when).states.set(activity.id, { state, note: parsed.note });
        last = state;
      }
    }
    const current = monthFor(reportedAt);
    for (const { row } of lineItems) {
      const activity = activityByRow.get(row)!;
      const earlier = current.states.get(activity.id);
      current.states.set(activity.id, { state: activity.finalState, note: earlier?.note ?? null });
    }
    for (const site of draft.sites.values()) {
      if (kpis.reached && site.beneficiaries && site.started) {
        current.values.push({ kpiId: kpis.reached, siteId: site.id, value: site.beneficiaries });
      }
    }
    for (const value of kpis.monthly) {
      if (value.month.getTime() > today.getTime()) continue;
      monthFor(value.month).values.push(value);
    }

    const submitter = leadId;
    for (const update of [...months.values()].sort((a, b) => a.start.getTime() - b.start.getTime())) {
      if (update.states.size === 0 && update.values.length === 0) continue;
      const end = monthEnd(update.start);
      const periodEnd = end.getTime() > today.getTime() ? today : end;
      const submittedAt = addDays(periodEnd, update === current ? 0 : 3);
      const submissionId = randomUUID();
      plan.submissions.push({
        id: submissionId,
        projectId: draft.id,
        periodStart: update.start,
        periodEnd,
        submittedById: submitter,
        submittedAt: submittedAt.getTime() > today.getTime() ? today : submittedAt,
        notes: update === current ? "Latest line item statuses from the Excel tracker." : "Monthly update from the Excel tracker.",
      });
      for (const [activityId, { state, note }] of update.states) {
        plan.activityStates.push({ id: randomUUID(), submissionId, activityId, state, note });
      }
      // One value per KPI and site in an update: two tracker rows for the same centre add up.
      const values = new Map<string, { kpiId: string; siteId: string | null; value: number }>();
      for (const value of update.values) {
        const key = `${value.kpiId}|${value.siteId ?? ""}`;
        const total = values.get(key);
        if (total) total.value += value.value;
        else values.set(key, { ...value });
      }
      for (const value of values.values()) {
        plan.kpiValues.push({ id: randomUUID(), submissionId, kpiId: value.kpiId, siteId: value.siteId, value: String(value.value) });
      }
      plan.reviews.push({
        id: randomUUID(),
        submissionId,
        reviewerId: context.importerId,
        decision: "APPROVED",
        comment: "Imported from the Excel tracker.",
        decidedAt: submittedAt.getTime() > today.getTime() ? today : submittedAt,
      });
    }

    // Notes from the dashboards become comments on the project.
    const seenNotes = new Set<string>();
    for (const row of draft.dashboards) {
      const site = siteFor(draft, row.site, row.district, row.state, log);
      const notes = [
        ...(isBlank(row.remarks) ? [] : [{ label: "Remarks", text: row.remarks }]),
        ...row.otherNotes.map((note) => ({ label: note.label || "Note", text: note.text })),
      ];
      for (const note of notes) {
        const key = `${site.id}|${textKey(note.text)}`;
        if (seenNotes.has(key)) continue;
        seenNotes.add(key);
        plan.comments.push({
          id: randomUUID(),
          projectId: draft.id,
          siteId: site.id,
          authorId: context.importerId,
          body: `From the tracker (${note.label}): ${note.text}`.slice(0, 2000),
          createdAt: reportedAt,
        });
      }
    }

    buildDues(draft, plan, context, shift, grantId);

    plan.audits.push({
      id: randomUUID(),
      actorId: context.importerId,
      entityType: "project",
      entityId: draft.id,
      action: "imported",
      afterJson: {
        source: "Nirmaan Excel tracker",
        sheets: [...new Set([...draft.dashboards, ...draft.detailed, ...draft.skills].map((row) => row.sheet))],
        rows: [...draft.dashboards, ...draft.detailed, ...draft.skills].map((row) => `${row.sheet}!${row.rowNumber}`).slice(0, 200),
        shiftMonths: context.shiftMonths,
        agreementPeriod: [...new Set(draft.dashboards.map((row) => row.agreementPeriod || (row.agreementPeriodDate ? isoDay(row.agreementPeriodDate) : "")).filter(Boolean))],
        financialYear: [...new Set(draft.dashboards.map((row) => row.financialYear).filter(Boolean))],
        type: [...new Set(draft.dashboards.map((row) => row.type).filter(Boolean))],
        agreementCheck: [...new Set(draft.dashboards.map((row) => row.agreementCheck).filter(Boolean))],
        renewalStatus: [...new Set(draft.dashboards.map((row) => row.renewalStatus).filter(Boolean))],
        financeContacts: [...new Set(draft.dashboards.flatMap((row) => row.financeContacts))],
        verticalLeads: [...new Set(draft.dashboards.flatMap((row) => row.verticalLeads))],
      },
      createdAt: reportedAt,
    });
  }

  // 6. Demo logins see a real portfolio: the busiest partnership manager's and project lead's.
  const busiest = (role: PlannedUser["role"]) =>
    plan.users
      .filter((user) => user.role === role)
      .sort((a, b) => (membersByUser.get(b.id)?.length ?? 0) - (membersByUser.get(a.id)?.length ?? 0))[0];
  const shadow = (demoId: string | null, real: PlannedUser | undefined, role: ProjectRole) => {
    if (!demoId || !real) return;
    const already = new Set(plan.members.filter((m) => m.userId === demoId).map((m) => m.projectId));
    for (const projectId of membersByUser.get(real.id) ?? []) {
      if (already.has(projectId)) continue;
      plan.members.push({ id: randomUUID(), projectId, userId: demoId, role, siteId: null });
    }
    log.push(`The demo ${role === "PARTNERSHIP_MANAGER" ? "partnership" : "ops"} login also sees ${real.name}'s projects.`);
  };
  shadow(context.demo.partnershipId, busiest("partnership"), "PARTNERSHIP_MANAGER");
  shadow(context.demo.opsId, busiest("ops"), "OPS_MANAGER");

  plan.log = [...new Set(log)];
  return plan;
}

// ---------------------------------------------------------------- KPIs

interface BuiltKpis {
  reached: string | null;
  monthly: { kpiId: string; siteId: string | null; value: number; month: Date }[];
}

function addKpi(
  plan: ImportPlan,
  context: BuildContext,
  input: { projectId: string; name: string; unit: string; type: Prisma.KpiCreateManyInput["type"]; aggregation: Prisma.KpiCreateManyInput["aggregation"]; target: number; deadline: Date; reason: string; createdAt: Date }
): string {
  const id = randomUUID();
  plan.kpis.push({ id, projectId: input.projectId, name: input.name, unit: input.unit, type: input.type, aggregation: input.aggregation, frequency: "MONTHLY", createdAt: input.createdAt });
  plan.commitments.push({
    id: randomUUID(),
    kpiId: id,
    version: 1,
    targetValue: String(input.target),
    deadline: input.deadline,
    reason: input.reason,
    changedById: context.importerId,
    createdAt: input.createdAt,
  });
  return id;
}

function buildKpis(
  draft: ProjectDraft,
  plan: ImportPlan,
  context: BuildContext,
  shift: (date: Date) => Date,
  startDate: Date,
  endDate: Date
): BuiltKpis {
  const result: BuiltKpis = { reached: null, monthly: [] };
  const createdAt = startDate.getTime() < context.today.getTime() ? startDate : context.today;
  const beneficiaries = [...draft.sites.values()].reduce((sum, site) => sum + (site.beneficiaries ?? 0), 0);
  if (beneficiaries > 0) {
    result.reached = addKpi(plan, context, {
      projectId: draft.id,
      name: `${displayCase(draft.vertical.unit)} reached`,
      unit: draft.vertical.unit,
      type: "OUTPUT",
      aggregation: "CUMULATIVE",
      target: beneficiaries,
      deadline: endDate,
      reason: "Beneficiaries listed per site in the Excel tracker.",
      createdAt,
    });
  }
  if (!draft.skills.length) return result;

  for (const metric of ["training", "placement"] as const) {
    const target = draft.skills.reduce((sum, row) => sum + ((metric === "training" ? row.trainingTarget : row.placementTarget) ?? 0), 0);
    if (target <= 0) continue;
    const kpiId = addKpi(plan, context, {
      projectId: draft.id,
      name: metric === "training" ? "People trained" : "People placed in jobs",
      unit: "people",
      type: metric === "training" ? "OUTPUT" : "OUTCOME",
      aggregation: "INCREMENTAL",
      target,
      deadline: endDate,
      reason: "Year target from the Excel tracker (Skills sheet).",
      createdAt,
    });
    // Planned values are running totals of the monthly targets.
    const monthlyTargets = new Map<number, number>();
    for (const row of draft.skills) {
      const site = siteFor(draft, row.site, row.district, row.state, plan.log);
      const covered = new Set<number>();
      for (const month of row.months) {
        const when = shift(utcDate(month.year, month.month0, 1));
        const planned = metric === "training" ? month.trainingTarget : month.placementTarget;
        if (planned) monthlyTargets.set(when.getTime(), (monthlyTargets.get(when.getTime()) ?? 0) + planned);
        const achieved = metric === "training" ? month.trainingAchieved : month.placementAchieved;
        if (achieved !== null && achieved > 0) {
          result.monthly.push({ kpiId, siteId: site.id, value: achieved, month: when });
        }
        if (achieved !== null) covered.add(month.month0);
      }
      // A quarter total stands in for a quarter whose months were left empty; it is dated to the
      // quarter's last month. Quarter 1 is April to June.
      for (const quarter of row.quarters) {
        const value = metric === "training" ? quarter.trainingAchieved : quarter.placementAchieved;
        const monthsOf = [0, 1, 2].map((i) => (3 + (quarter.quarter - 1) * 3 + i) % 12);
        if (!value || monthsOf.some((m) => covered.has(m))) continue;
        const lastMonth0 = monthsOf[2]!;
        const year = lastMonth0 >= 3 ? context.asOf.getUTCFullYear() - 1 : context.asOf.getUTCFullYear();
        result.monthly.push({ kpiId, siteId: site.id, value, month: shift(utcDate(year, lastMonth0, 1)) });
      }
    }
    let running = 0;
    for (const [time, value] of [...monthlyTargets.entries()].sort((a, b) => a[0] - b[0])) {
      running += value;
      plan.planned.push({ id: randomUUID(), kpiId, periodStart: new Date(time), plannedValue: String(running) });
    }
  }
  return result;
}

// ---------------------------------------------------------------- report dues

/**
 * Reports the tracker marks "No" (not sent) become due dates, so they show as owed. Reports marked
 * "Yes" are left out: the app counts a report as sent only when one is issued in the app.
 */
function buildDues(draft: ProjectDraft, plan: ImportPlan, context: BuildContext, shift: (date: Date) => Date, grantId: string): void {
  const fyStartYear = context.asOf.getUTCMonth() >= 3 ? context.asOf.getUTCFullYear() : context.asOf.getUTCFullYear() - 1;
  const seen = new Set<string>();
  for (const row of draft.reports) {
    for (const cell of row.cells) {
      if (!/^no$/i.test(cell.text.trim())) continue;
      let periodStart: Date;
      let periodEnd: Date;
      let dueOn: Date;
      let kindId = context.reportKindIds.progress;
      if (cell.period.kind === "month") {
        const year = cell.period.month0 >= 3 ? fyStartYear : fyStartYear + 1;
        periodStart = utcDate(year, cell.period.month0, 1);
        periodEnd = monthEnd(periodStart);
        dueOn = utcDate(year, cell.period.month0 + 1, 10);
      } else if (cell.period.kind === "quarter") {
        const month0 = 3 + (cell.period.quarter - 1) * 3;
        periodStart = utcDate(fyStartYear, month0, 1);
        periodEnd = monthEnd(utcDate(fyStartYear, month0 + 2, 1));
        dueOn = utcDate(fyStartYear, month0 + 3, 15);
      } else {
        periodStart = utcDate(fyStartYear, 3, 1);
        periodEnd = utcDate(fyStartYear + 1, 2, 31);
        dueOn = utcDate(fyStartYear + 1, 3, 30);
        kindId = context.reportKindIds.annual;
      }
      const key = `${kindId}|${isoDay(periodStart)}|${isoDay(periodEnd)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      plan.dues.push({
        id: randomUUID(),
        projectId: draft.id,
        grantId,
        kindId,
        periodStart: shift(periodStart),
        periodEnd: shift(periodEnd),
        dueOn: shift(dueOn),
        createdById: context.importerId,
        createdAt: shift(periodStart).getTime() < context.today.getTime() ? shift(periodStart) : context.today,
      });
    }
  }
}
