# Nirmaan lifecycle demo

## Before the demo

Use a local stack with PostgreSQL, Azurite, the API on port 4000, and the web app on port 3000. Follow the [local setup](../README.md#run-locally-from-a-clean-clone) for the Blob connection string and set `FEATURE_DONOR_PORTAL=false` before starting the stack. For local development, run the following from the repo root.

```bash
npm ci
npx -w @nirman/api prisma generate
docker compose up -d db azurite
npm run db:migrate:deploy
npm run db:seed
npm run db:seed:demo
npm run dev
```

Open `http://localhost:3000` in three browser profiles. Sign in as Partnership, Operations, and Admin using the [demo logins](../README.md#roles-and-demo-logins). Prepare two small PNG screenshots for the donor decisions and a photo of classroom equipment for the progress update. Use sample material with no identifying personal details. Choose this month's first day as the project start, a later date as the project end, and a fresh project code such as `NIR-DEMO-R6-01`.

## Walkthrough

1. **Donor requirement · Partnership.** In **Pipeline**, choose **Record a donor requirement**. Use **Sahyog Foundation**, **Demo school digital learning**, and the title **Digital classrooms in Pune**. Ask for 50 students over two months in Pune.
2. **Feasibility · Partnership and Operations.** Open **Request a feasibility round** and assign **Field Operations** a plan-of-action request. In **Feasibility inbox**, reply that 45 students are feasible in two months for ₹25,000 with two coordinators and classroom adapters.
3. **Negotiation and proposal · Partnership.** Open **Draft a new proposal version**. Add the need assessment, objectives, timeline, monthly cadence, and milestone **Classrooms ready for launch**. Add **Prepare the classroom network** under the milestone with Operations as owner and a ₹10,000 budget. Add an initial ₹10,000 instalment. Save version 1, draft a revision for 48 students and ₹28,000, then show both versions. Export version 2 as PDF and DOCX.
4. **Proposal sent · Partnership.** Enter the actual send date and time on version 2 and choose **Mark as sent**. Show the **Proposal sent** status.
5. **Donor approval · Partnership.** Open **Record the donor’s decision** and choose **Approved**. Enter the donor representative's name, the decision date, and the approval screenshot. Save and open the evidence link.
6. **Project and allocation · Partnership.** Choose **Convert to project** and enter the project code. Let conversion create the INR grant. Show the ₹28,000 allocation in the project overview and the line item carried over from the approved proposal.
7. **Line-item planning · Operations.** In **Milestones**, choose **Add activity**. Add **Install classroom equipment** with **Field Operations** as owner, a start date, a due date, and ₹15,000 planned. Open **Line items** for the timeline and **Budget** for planned versus actual.
8. **Progress and evidence · Operations.** In **Progress**, use a period from the project's start through today. Set **Install classroom equipment** to **Completed**. Add a handover note and the equipment photo, record consent for reports, and submit.
9. **Completion review · Partnership.** Open the project's update in **Review queue**. Check the completion and photo, choose **Accept for donor report**, and save the decision. Open the update to show the recorded review.
10. **Donor-approved change · Operations and Partnership.** In **Change requests**, Operations raises **Extra funds** of ₹1,500.50 for the equipment line item. Partnership opens the request, chooses **Mark forwarded to donor**, and records the donor's approval with evidence. Return to **Budget** to show ₹16,500.50 planned for that line item.
11. **Report · Operations and Partnership.** Operations opens **Reports** for the same period, checks the accepted progress and evidence in the draft, and selects **Submit to Partnerships**. Partnership opens the submitted version, selects **Finalise report**, downloads the PDF, and uses **Mark sent to donor** to record when it was sent.
12. **Escalation · Operations and Admin.** In **Conversation**, Operations selects **Escalate** and asks Admin to settle who owns the equipment handover. Admin opens **Escalation inbox**, records the agreed owner and next step, and shows the entry under **Resolved**.

## Automated rehearsal

Run `npx playwright install chromium` once, then run `npm run test:e2e -- lifecycle.spec.ts` against the seeded stack. The test creates a fresh opportunity and project through the UI and uses a phone-width viewport. Run `npm run test:e2e` for the full browser suite. Use a separate disposable database for API tests because they truncate tables.
