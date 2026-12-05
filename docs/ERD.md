# Domain ER diagram (draft v0.1)

Simplified: shows the main tables and how they relate. Links to `user` (authors, reviewers,
owners) and the P1 tables `fund_receipt`, `program_template`, `planned_value` and `audit_log`
are left out for readability; see `domain.prisma` for everything.

Append-only tables (never updated, corrections are new rows): `submission`,
`submission_kpi_value`, `submission_activity_status`, `review`, `commitment_version`,
`commitment_acknowledgement`, `expense_entry`, `fund_receipt`, `report_snapshot`.

```mermaid
erDiagram
  PARTNER ||--o{ DONOR_GRANT : signs
  DONOR_GRANT ||--o{ PROJECT_FUNDING : funds
  PROJECT ||--o{ PROJECT_FUNDING : "funded by"
  PROJECT ||--o{ PROJECT_MEMBER : "access for"
  PROJECT ||--o{ MILESTONE : plans
  MILESTONE ||--o{ ACTIVITY : contains
  PROJECT ||--o{ KPI : measures
  KPI ||--o{ COMMITMENT_VERSION : "target versions"
  COMMITMENT_VERSION ||--o{ COMMITMENT_ACK : "acknowledged by"
  PROJECT ||--o{ SUBMISSION : receives
  SUBMISSION ||--o{ SUBMISSION_KPI_VALUE : reports
  KPI ||--o{ SUBMISSION_KPI_VALUE : "measured in"
  SUBMISSION ||--o{ EVIDENCE : attaches
  SUBMISSION ||--o{ REVIEW : "reviewed by"
  PROJECT ||--o{ COMMENT : discussion
  PROJECT ||--o{ REPORT_SNAPSHOT : "reported as"
  PROJECT ||--o{ EXPENSE_ENTRY : spends

  PARTNER {
    string id PK
    string name
  }
  DONOR_GRANT {
    string id PK
    string partnerId FK
    decimal totalAmount
  }
  PROJECT_FUNDING {
    string projectId FK
    string grantId FK
    decimal amount
  }
  PROJECT {
    string id PK
    string code
    string status
  }
  PROJECT_MEMBER {
    string projectId FK
    string userId FK
    string role
  }
  MILESTONE {
    string id PK
    string projectId FK
    date targetDate
  }
  ACTIVITY {
    string id PK
    string milestoneId FK
    date dueDate
  }
  KPI {
    string id PK
    string projectId FK
    string aggregation
  }
  COMMITMENT_VERSION {
    string id PK
    string kpiId FK
    int version
    decimal targetValue
  }
  COMMITMENT_ACK {
    string commitmentVersionId FK
    string userId FK
  }
  SUBMISSION {
    string id PK
    string projectId FK
    date periodStart
    string supersedesId FK
  }
  SUBMISSION_KPI_VALUE {
    string submissionId FK
    string kpiId FK
    decimal value
  }
  EVIDENCE {
    string id PK
    string submissionId FK
    boolean consentForReports
  }
  REVIEW {
    string id PK
    string submissionId FK
    string decision
  }
  COMMENT {
    string id PK
    string projectId FK
    boolean isBlocker
  }
  REPORT_SNAPSHOT {
    string id PK
    string projectId FK
    int versionNo
    json dataJson
  }
  EXPENSE_ENTRY {
    string id PK
    string projectId FK
    decimal amount
  }
```
