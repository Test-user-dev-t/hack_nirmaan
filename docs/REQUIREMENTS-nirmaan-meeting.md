# Nirmaan ImpactHub: requirements from the Nirmaan meeting

Source: meeting transcript between the team and Nirmaan (`audio_eng.txt`, 9 Dec 2026). Lines marked **[Confirm]** were unclear or contradictory in the recording and need a yes/no from Nirmaan.

## 1. Problem statement (Nirmaan's words, summarised)

- Partnerships and Operations talk about the same project through many channels: calls, WhatsApp groups, email and in person. Most of it is never recorded.
- Operations keeps an Excel tracker, but what arrives by call or WhatsApp never makes it into the tracker. **There is no single source of truth.**
- Partnerships manages many donors, and one donor can fund several projects. Operations runs many projects. Neither side can reliably see, for a given donor and project, which line items are due, what has been reported and what is pending.
- Their analogy: the donor is the restaurant customer, Partnerships is the waiter and Operations is the chef. If the chef sends messages on paper, by phone and by email, the waiter cannot serve the customer properly.

**Goal:** one platform where every commitment, plan, task, change and conversation for a project is recorded, so that neither team misses a task and neither forgets to inform the other.

## 2. Roles

| Role | Who | Can do | Cannot do |
|---|---|---|---|
| **Admin** | Platform owner, "CEO-like" escalation point | Manage the platform: create and deactivate users, create new roles for the Partnerships and Operations teams. **Read-only visibility of everything** (all donors, projects, budgets, tasks, communications, audit trail), so they can spot problems such as possible misuse of funds. Steps in only when there is an escalation between Partnerships and Operations. | Does not run day-to-day work. Does not add donors (Partnerships does). Does not approve plans or budgets (the donor does). |
| **Partnerships** | Bridge between donors and Operations | Add and manage donors. Negotiate and pitch with donors. Ask Operations for feasibility. Prepare the proposal. Finalise the budget. Confirm the project. Receive reports from Operations and send them to the donor. Relay change requests to the donor. | Is not the approver of Operations' work or of budget changes ("partnership team will not approve"). |
| **Operations** | Delivery team (coordinators) | Assess feasibility (bandwidth, resources). Build the plan of action. After confirmation, create line items with start and end dates, tick them off, upload photos and evidence, write progress reports at the donor's cadence, and raise change requests (budget overrun, delay). | Does not talk to the donor directly. |
| **Donor** | Funder (external) | **Ultimate approver** of the proposal, budget and change requests. Communicates mainly by email and in person. | – |

- **[Confirm]** Does the donor log in to the platform (read-only portal), or is everything sent to them by email (PDF report) and their approval recorded by Partnerships? The meeting described email and in-person contact only.
- **[Confirm]** Field staff were not mentioned. Are coordinators part of Operations (one role), or is a separate field role still needed?

## 3. Project lifecycle (end-to-end flow)

| # | Stage | Owner | What the system must do |
|---|---|---|---|
| 1 | **Donor requirement** | Partnerships | Record the donor's ask as a structured requirement: programme (skilling, school adoption, rural development…), target such as "1,000 placements", period such as "1 year / 6 months", and region. Link it to the donor. |
| 2 | **Feasibility check** | Partnerships → Operations | Partnerships sends the requirement to Operations as a **plan-of-action request** ("it's not a request, it's a plan of action"). Operations replies with feasibility, considering bandwidth and resources, and a counter-proposal (e.g. "1,000 placements is possible but needs more than X budget or time"). The whole exchange is recorded on the project; no side-channel. |
| 3 | **Negotiation** | Partnerships ↔ Donor | Partnerships renegotiates with the donor using Operations' plan. Each version of target, timeline and budget is kept (version history). Notes of calls, meetings and emails are logged against the project. |
| 4 | **Proposal document** | Partnerships (with Operations input) | Generate the **proposal document that goes to the donor**: need assessment of the place and project, milestones, budget and cash flow (instalments), timeline. Exportable as PDF/DOCX. |
| 5 | **Donor approval** | Donor (recorded by Partnerships) | Record the donor's approval of the proposal and budget (date, approver, attachment such as an email or signed copy). The project becomes **Confirmed** with the final budget. |
| 6 | **Budget allocation** | Partnerships | Allocate the final budget to the project and coordinator, with optional instalment schedule. |
| 7 | **Line-item planning** | Operations | Break the project into **line items / activities**, each with owner, start date, end date and budget share, so the whole project has a timeline (Gantt/calendar view). |
| 8 | **Execution and tracking** | Operations | Tick line items as done ("like we do our tasks"). Attach photos and evidence. Show overdue items clearly. |
| 9 | **Completion review** | Operations → Partnerships | Operations marks a task complete and submits it with evidence. Partnerships reviews it in the **review queue** and either accepts it for donor reporting or sends it back. **[Confirm]** Is this an "acknowledge and forward", or a real approval by Partnerships? The meeting said both. |
| 10 | **Change requests** | Operations → Partnerships → Donor | When a line item will **exceed its budget** or be **delayed**, Operations raises a change request (reason, amount or new date). Partnerships relays it to the donor. **The donor is the final approver**, and Partnerships records the decision. Admin is not in this approval chain. |
| 11 | **Periodic reporting** | Operations → Partnerships → Donor | Reporting cadence is set per donor and project (monthly, quarterly or yearly). Operations prepares the progress report, Partnerships reviews it and sends it to the donor, and the system records when it was sent. Remind both teams before due dates. |
| 12 | **Escalation** | Any → Admin | Either team can escalate a disagreement or blocker to Admin, and the escalation and its resolution are recorded. |

## 4. Functional requirements

### 4.1 Donors and projects
- **FR-1** Partnerships can create donors (company, contacts, CSR details) without Admin.
- **FR-2** One donor can have many projects, and one project can have one or more donors/grants.
- **FR-3** Views by **donor → projects → line items**, for both Partnerships and Operations ("for this donor, this project, this is the line item").
- **FR-4** Project status: Requirement → Feasibility → Negotiation → Proposal sent → Approved/Confirmed → In progress → Completed (plus On hold and Cancelled).

### 4.2 Feasibility and plan of action
- **FR-5** Partnerships creates a feasibility / plan-of-action request for Operations, attaching the donor requirement.
- **FR-6** Operations responds with feasible targets, required resources, budget estimate and timeline, and can propose changes.
- **FR-7** Every round is versioned. The final agreed version feeds the proposal.

### 4.3 Proposal document
- **FR-8** The proposal template has these sections: need assessment, objectives and targets, milestones, line items, budget and cash flow, timeline, and reporting cadence.
- **FR-9** Export to PDF/DOCX, and record "sent to donor on <date>".
- **FR-10** Record the donor's approval: approved by, date, and evidence attachment.

### 4.4 Budget
- **FR-11** The final budget is allocated per project and per coordinator/line item, with an optional instalment schedule.
- **FR-12** Planned vs actual spend per line item. Show a warning when a line item nears or exceeds its budget.

### 4.5 Line items, tasks and evidence
- **FR-13** Operations creates line items with owner, start date, end date and budget, and can assign tasks within them.
- **FR-14** Tasks can be ticked complete, with a note plus photos and evidence (GPS and timestamp where available).
- **FR-15** Timeline and calendar of all line items, with overdue highlighting.

### 4.6 Review queue
- **FR-16** Completed items submitted by Operations appear in Partnerships' review queue with their evidence.
- **FR-17** Partnerships can accept an item (making it eligible for the donor report) or return it with comments.

### 4.7 Change requests
- **FR-18** Types: budget overrun, timeline delay, scope change, other.
- **FR-19** Flow: Operations raises it → Partnerships reviews and forwards it to the donor → the donor's decision is recorded by Partnerships → the plan and budget update automatically when it's approved.
- **FR-20** Full history per request: who, when, reason, decision and attachment.

### 4.8 Reporting
- **FR-21** Reporting cadence (monthly, quarterly or yearly) per project or donor, with due dates on the calendar.
- **FR-22** Operations drafts the report from approved progress and evidence. Partnerships finalises it and marks it sent.
- **FR-23** Reminders before each report is due, and alerts when one is overdue.

### 4.9 Single source of truth for communication (core problem)
- **FR-24** Every project has a **communication log / discussion thread** where all Partnerships↔Operations conversation happens or is recorded.
- **FR-25** Quick "log an interaction": type (call, WhatsApp, email, meeting), date, participants, summary, and attachments or screenshots. This captures what currently happens off-platform.
- **FR-26** Every escalation, decision and instruction is logged on the project with its author and time. Nothing should exist only in WhatsApp or on a call.
- **FR-27** Notifications whenever one team creates something the other must act on, with acknowledgement tracking so it is visible when a message hasn't been read or acted on ("neither should partnership forget to inform operations").
- **FR-28** Optional: forward or link an email into a project's thread.

### 4.10 Admin
- **FR-29** Create, deactivate and remove users. Create and manage roles for Partnerships and Operations teams.
- **FR-30** Read-only visibility of every donor, project, budget, task, communication and audit record.
- **FR-31** Oversight flags: budget overruns, unusual spend, overdue reports, and repeated change requests (fund-misuse early warning).
- **FR-32** An escalation inbox, plus the ability to comment and record a resolution on an escalated item.
- **FR-33** An append-only audit trail of every change.

### 4.11 Migration
- **FR-34** Import the existing Operations Excel tracker (projects, line items, dates and status) with a preview before saving.

## 5. Non-functional requirements
- **Traceability:** every record has its creator, timestamps and version history, and the audit log is append-only.
- **Permissions are enforced on the server** for every request. Admin has read-all, write-only on users and roles, and access to escalations.
- **Notifications** in the app and by email, with reminders before deadlines.
- **Usable by busy coordinators:** a mobile-friendly task list and quick evidence upload.
- **Exports:** PDF/DOCX for proposals and reports, and Excel for trackers.

## 6. Gaps compared with what is built now (`claude/final`)

| Area | Current build | Meeting says | Change needed |
|---|---|---|---|
| Admin approves change requests | Admin decides extra-funds requests | **The donor approves.** Admin only handles escalations | Re-route change requests Ops → Partnerships → Donor. Partnerships records the donor's decision |
| Admin role scope | Admin also sees dashboard, projects, etc. | Admin = platform + read-all oversight + escalation | Keep read-all, add an escalation inbox and oversight flags |
| Feasibility / plan of action stage | Not present (projects start already confirmed) | Requirement → feasibility → negotiation → proposal → approval | New pre-project pipeline (FR-5 to FR-10) |
| Proposal document | Not present | Key artefact sent to the donor | Proposal builder and export |
| Line items with budget | Milestones and activities exist; budget per line item is limited | Line items with dates **and** budget share, plus overrun detection | Add budget per line item and planned vs actual |
| Communication log | Comments and notifications only | **Core problem:** single source of truth for calls and WhatsApp | Project thread plus "log interaction", with acknowledgements |
| Escalations | Not present | Either team can escalate to Admin | New escalation flow |
| Who adds donors | Partnerships | Partnerships | ✅ Matches |
| Reporting cadence | Report calendar / due dates exist | Monthly, quarterly or yearly per donor | ✅ Mostly matches. Make cadence configurable per donor |
| Review queue | Ops first check, then Partnerships approval | Ops submits completion and Partnerships reviews | ✅ Matches. Wording "approve" vs "accept" to be confirmed |
| Field staff role | Separate role and phone app | Not mentioned | **[Confirm]** Keep or fold into Operations |
| Donor portal | Read-only portal | Donor is reached by email or in person | **[Confirm]** Keep as optional |

## 7. Open questions for Nirmaan
1. Does the donor log in to the platform, or should we only email reports and record approvals?
2. Is there a separate field staff role, or are coordinators part of Operations?
3. When Operations marks a task complete, does Partnerships *approve* it or just *acknowledge and forward* it?
4. Who records the donor's approval of change requests, Partnerships? Is an attached email enough as proof?
5. Should the proposal document follow a fixed Nirmaan template? Can they share a sample?
6. Which programmes or sectors should be preset (skilling, school adoption, rural development, others)?
7. Can they share the current Excel tracker so we can build the importer around it?
