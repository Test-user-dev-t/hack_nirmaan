# Five-minute demo

## Before the clock starts

Use a local checkout with the five-role API and web lanes merged. Follow the
[local setup](../README.md#run-locally-from-a-clean-clone) to configure `.env` and start
Postgres and Azurite. For a clean demo database, use this seed after installing dependencies.

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed:5roles -w @nirman/api
npm run dev
```

Open `http://localhost:3000` in separate browser profiles for Partnership, Operations, Admin,
Field and Donor. Sign in using the [demo logins](../README.md#roles-and-demo-logins). Keep the
Field profile signed out for the new login in step 4 and open it at phone width. Have a small
JPEG or PNG of classroom equipment ready with permission to include it in the donor report.
Keep student faces and identifying details out of the photo.

The seed adds **NIR-DEMO-01**, a site update ready for Operations to check, and a report due
and an instalment on this month's calendar. In **Calendar**, switch between **All events** and **Report deadlines** to show the filters. Leave that submission in the queue for rehearsal.
The timed walkthrough creates a separate project and follows its new submission all the way
to the donor. Use a fresh project code and field email each time you rehearse.

## Walkthrough

1. **0:00–0:55 · Partnership.** From **Projects**, create **Project Saksham — Digital Classrooms
   Handover** (`NIR-DEMO-02`). Choose the **Saksham Digital Classrooms Grant** and allocate
   ₹5,00,000 (`500000`). Set the project dates from the first day of last month through the last
   day of this month. Add the milestone **Open the first digital classroom**, due at project end,
   and the monthly cumulative KPI **Students enrolled** with a target of 200 students. Select
   **Rajesh Nair** as Operations Manager and initiate handover. Open the project from **Projects**
   to show the team and commitment.
2. **0:55–1:15 · Partnership.** In **Tasks**, assign **Run the first classroom session** to
   Rajesh on the new project. Set priority to Normal and use this month's last day as the due date.
3. **1:15–1:40 · Operations.** Open the assigned task. Add **Hadapsar school** to the new project
   if the handover didn't include it. In **Field staff requests**, request **Asha Patil**
   (`asha.patil@example.org`) for that site. Enter “Coordinate classroom sessions and send site progress.”
4. **1:40–2:00 · Admin.** Open the pending account request. Approve it with “Confirmed site
   assignment with Operations.” Use the one-time temporary password to sign in as Asha in the
   Field profile.
5. **2:00–2:20 · Operations.** Assign **Send Hadapsar classroom progress** to Asha on the same
   project. Use this month's last day as the due date and Normal priority.
6. **2:20–3:00 · Field.** Open the assigned task at phone width. Start a site update for
   **last month**, enter **42 students enrolled** and add “The first digital classroom session
   is complete.” Attach the equipment photo and tick consent for donor reports. Submit the update
   and mark the task Done.
7. **3:00–3:20 · Operations.** In **First check**, open Asha's update on `NIR-DEMO-02`. Check
   the count and photo, then pass the update with “Count and equipment photo verified.”
8. **3:20–3:40 · Partnership.** In **Review queue**, open Asha's update and approve it. Open
   the project and show **42 of 200 students** in approved progress.
9. **3:40–4:00 · Partnership.** In **Requests**, raise an **Extra funds** request for ₹25,000
   (`25000`) on the new project. Enter “Replace two damaged tablets before the next classroom
   session.” Show the Pending status.
10. **4:00–4:15 · Admin.** Open the pending request and approve it with “Approved for two
    replacement tablets.” Show the decision on the request.
11. **4:15–4:45 · Partnership.** In the project's **Reports** tab, pick last month's reporting
    period. Preview the approved KPI and consented photo, finalize the report and select
    **Issue to funder**.
12. **4:45–5:00 · Donor.** In the donor portal, open the issued report for the handover project.
    Show the read-only progress figures and photo.
