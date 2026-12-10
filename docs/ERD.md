# Domain ER diagram

Simplified overview of the core domain tables and relations. See [schema.prisma](../apps/api/prisma/schema.prisma) for all 44 models, 14 enums, indexes, and constraints (including Better Auth tables `user`, `session`, `account`, `verification`, catalog tables `program_template`, `kpi_template`, `milestone_template`, `expense_category`, `report_kind`, `uploaded_photo`, and `audit_log`).

**Append-only tables** (enforced in Postgres via `BEFORE UPDATE OR DELETE` triggers; corrections are new rows):
`submission`, `submission_kpi_value`, `submission_activity_status`, `review`, `commitment_version`, `commitment_acknowledgement`, `fund_receipt`, `expense_entry`, `report_snapshot`, `report_issue`, `audit_log`, `submission_check`, `expense_check`, `report_acknowledgement`, `report_message`.

```mermaid
erDiagram
  PARTNER ||--o{ PARTNER_CONTACT : "funder logins"
  PARTNER ||--o{ DONOR_GRANT : signs
  DONOR_GRANT ||--o{ GRANT_INSTALMENT : schedules
  DONOR_GRANT ||--o{ PROJECT_FUNDING : funds
  PROJECT ||--o{ PROJECT_FUNDING : "funded by"
  PROJECT ||--o{ PROJECT_MEMBER : "access for"
  PROJECT ||--o{ SITE : locations
  PROJECT ||--o{ MILESTONE : plans
  MILESTONE ||--o{ ACTIVITY : contains
  PROJECT ||--o{ KPI : measures
  KPI ||--o{ COMMITMENT_VERSION : "target versions"
  COMMITMENT_VERSION ||--o{ COMMITMENT_ACK : "acknowledged by"
  KPI ||--o{ PLANNED_VALUE : plans
  PROJECT ||--o{ SUBMISSION : receives
  SUBMISSION ||--o{ SUBMISSION_KPI_VALUE : reports
  KPI ||--o{ SUBMISSION_KPI_VALUE : "measured in"
  SUBMISSION ||--o{ SUBMISSION_ACTIVITY_STATUS : tracks
  SUBMISSION ||--o{ EVIDENCE : attaches
  SUBMISSION ||--o{ SUBMISSION_CHECK : "ops checked"
  SUBMISSION ||--o{ REVIEW : "reviewed by"
  PROJECT ||--o{ COMMENT : discussion
  PROJECT ||--o{ FUND_RECEIPT : receives
  PROJECT ||--o{ EXPENSE_ENTRY : spends
  EXPENSE_ENTRY ||--o{ EXPENSE_CHECK : "finance checked"
  PROJECT ||--o{ REPORT_DUE : schedule
  PROJECT ||--o{ REPORT_SNAPSHOT : "reported as"
  REPORT_SNAPSHOT ||--o{ REPORT_ISSUE : "issued to funder"
  REPORT_SNAPSHOT ||--o{ REPORT_ACKNOWLEDGEMENT : "acknowledged by"
  REPORT_SNAPSHOT ||--o{ REPORT_MESSAGE : "funder Q&A"
  USER ||--o{ NOTIFICATION : inbox
  NOTIFICATION ||--o{ NOTIFICATION_DELIVERY : "email/push attempts"
  USER ||--o{ PUSH_SUBSCRIPTION : devices
  USER ||--o| NOTIFICATION_PREFERENCE : preferences
```
