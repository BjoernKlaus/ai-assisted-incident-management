# AI-Assisted Incident Management & Proactive Service Reliability

**Architecture demonstrator | Jira Service Management integration | n8n + Ollama**

This project explores how existing enterprise IT service management (ITSM) platforms can be extended with AI-assisted incident classification, deterministic service correlation and human oversight. Its goal is to identify emerging service degradation even when individual incidents appear minor, while keeping operational decisions traceable and policy-driven.

The initial standalone correlation module has been extended with inbound and outbound adapters for Atlassian Jira Service Management (JSM). An incomplete incident can now be registered for human review and acknowledged with an internal Jira comment. The core processing workflow remains independent of Jira-specific REST APIs.

> **Project status:** Reference implementation and architecture demonstration, not a production-ready ITSM replacement. The Jira event is simulated manually in this release. Automatic escalation, approval and monitoring actions are future capabilities.

## Architecture

```mermaid
flowchart LR
    JSM["Jira Service Management"]
    EVENT["Simulated Jira event"]
    IN["Jira Inbound Adapter"]
    CORE["Incident Management Core"]
    LLM["Local LLM: Ollama"]
    OUT["Jira Outbound Adapter"]
    H[(incident_history)]
    P[(service_policies)]
    R[(incident_review_queue)]
    N[(jira_notification_history)]
    EVENT --> IN
    IN -->|Read issue| JSM
    JSM -->|Issue data| IN
    IN -->|Canonical incident| CORE
    CORE <-->|Classification| LLM
    CORE <--> H
    P --> CORE
    CORE <--> R
    CORE -->|Processing result| IN
    IN -->|Human review required| OUT
    OUT <--> N
    OUT -->|Internal comment| JSM
```

The adapters form an integration boundary around the canonical incident model. A future adapter for another ITSM platform should translate its own data into this contract rather than introduce vendor-specific processing into the core.

### 1. Jira inbound adapter

```mermaid
flowchart TD
    A["Manual Trigger"] --> B["Simulate Jira Event"]
    B --> C["Get Jira Incident"]
    C --> D["Code in JavaScript: ADF to plain text"]
    D --> E["Map to Canonical Incident Model"]
    E --> F["Validate Canonical Incident"]
    F --> G{"Is Incident Processable?"}
    G -->|Valid or Incomplete| H["Assign Canonical Incident ID"]
    G -->|Invalid| X["Reject Invalid Incident"]
    H --> I["Call Incident Management"]
    I --> J{"Requires Human Review?"}
    J -->|True| K["Call Jira Outbound Adapter"]
    J -->|False| L["End; no notification"]
```

The adapter reads a Jira issue using REST, converts Atlassian Document Format (ADF) into plain text and maps the issue to canonical schema version `1.1`. Technical validation distinguishes invalid inputs from incomplete business context. Incomplete but technically valid incidents are permitted to proceed.

### 2. Incident management core

```mermaid
flowchart TD
    A["Manual Trigger"] --> B["Simulate Incoming Incident"]
    B --> C["Normalize Incident Data"]
    C --> D["Process One Incident"]
    T["Receive Canonical Incident"] --> U["Prepare Canonical Incident"]
    U --> V{"Has Required Service Context?"}
    V -->|Yes| D
    V -->|No| W["Flag Missing Service Context"]
    W --> R["Register Incident for Review"]
    R --> S{"Is Review Status Missing?"}
    S -->|Yes| P["Initialise Review Status"]
    S -->|No| Z["Restore Incident Context"]
    P --> Z
    D -->|Next incident| E["Find Existing Incident"]
    E --> F["Register Incident"]
    F --> G["Find Registered Incident"]
    G --> H["AI Incident Classification"]
    M1["Ollama Chat Model"] -.-> H
    M2["Structured Output Parser"] -.-> H
    H --> I["Save AI Severity"]
    I --> J["Load Service Policy"]
    J --> K["Aggregate Service Policies"]
    K --> L["Retrieve Related Incidents"]
    L --> M["Aggregate Related Incidents"]
    M --> N["Calculate Incident Correlation"]
    N -->|Return result| D
    D -->|Done| O["Correlation Results"]
```

Two processing paths are available:

- **Required service context present:** classify the incident with the local LLM, persist its AI severity and correlate it with other incidents for the same organization, service and environment.
- **Required service context missing:** set `humanReviewRequired`, upsert an entry in the review queue, initialise an unset review status to `pending`, preserve an existing review status and return the original incident context to the adapter. This path does not invoke the LLM or service correlation.

### 3. Jira outbound adapter

```mermaid
flowchart LR
    A["Receive Incident Results"] --> B["Generate Notification Key"]
    B --> C{"Check Existing Notification"}
    C -->|Not recorded| D["Write Internal Note to Jira"]
    D --> E["Register Notification"]
    C -->|Already recorded| F["End; skip duplicate"]
```

The outbound adapter uses an internal JSM comment (`public: false`) to inform the service desk that human review is required. The notification key combines the canonical incident ID with the notification purpose. Recording successful notifications supports duplicate suppression during sequential replays; it does not guarantee exactly-once delivery.

## Canonical incident model

The canonical contract separates source-specific identifiers, incident information and processing metadata.

| Group | Fields |
| --- | --- |
| Contract and source | `schemaVersion`, `source`, `sourceSystem`, `sourceInstance` |
| Identity | `incidentId`, `externalIncidentId`, `externalIncidentKey` |
| Service context | `organization`, `environment`, `service` |
| Incident content | `title`, `description` |
| Reported assessment | `reportedSeverity`, `reportedPriority`, `reportedUrgency`, `reportedImpact`, `userImpact` |
| Source lifecycle | `sourceStatus`, `sourceCreatedAt`, `sourceUpdatedAt` |
| Validation | `validation.status`, `validation.errors`, `validation.missingFields` |

The Jira issue's internal `id` is used as `externalIncidentId`; its visible issue key is retained separately for Jira API operations. The canonical identifier is constructed as `sourceSystem:sourceInstance:externalIncidentId`. Configure a distinct, stable `sourceInstance` for each connected ITSM instance.

Technical validation requires the schema version, source system, source instance, external incident ID and a parseable creation timestamp. Business fields may be missing; validation records the gaps instead of fabricating values. The core currently uses organization, service and environment as its routing criteria. Reported priority, urgency, impact and severity remain separate concepts and are not yet combined into a decision model.

## AI and deterministic processing

The LLM proposes an incident category, severity (P1–P4), responsible team and justification. The structured output parser restricts the severity vocabulary. The model configuration uses `qwen2.5:latest` via Ollama.

The correlation logic is separate from inference:

- Incident registration matches incident ID, organization and environment; sequential replays retain the first receipt timestamp.
- Related incidents are scoped to organization, service and environment, deduplicated by incident ID and evaluated relative to the original registration time (`createdAt`).
- Each service scope must have exactly one matching, valid policy. Missing, multiple or invalid policies produce explicit status values and null counts.
- A valid policy provides escalation and monitoring windows. The workflow returns counts and the corresponding incident IDs for each window.

Policy thresholds, minimum escalation severity and critical-service status are represented in the model but are not yet applied by a decision engine. The workflow does not automatically change effective severity, enforce P1/P2 approvals or initiate targeted monitoring.

## Data persistence

Four n8n Data Tables provide the demonstration's persistence layer.

| Table | Purpose |
| --- | --- |
| `incident_history` | Registered incidents, reported/AI severity and reserved decision fields |
| `service_policies` | Service-specific correlation windows, thresholds and criticality |
| `incident_review_queue` | Incomplete incidents, missing fields, source identifiers and review status |
| `jira_notification_history` | Notification keys used to suppress repeat Jira comments |

The exact custom columns, order and types are defined in [`schemas/data-table-schemas.json`](schemas/data-table-schemas.json). Create the tables from that specification; it is a portable schema description, not a directly importable n8n backup. Map the `date` schema type to Date/Time in the UI. n8n manages its own `id`, `createdAt` and `updatedAt` fields; do not add duplicates.

## Repository structure

```text
.
├── README.md
├── ROADMAP.md
├── workflows/
│   ├── ai-assisted-incident-management.json
│   ├── jira-inbound-adapter.json
│   └── jira-outbound-adapter.json
├── schemas/
│   └── data-table-schemas.json
└── service_policies.csv
```

The original `incident-correlation.json`, if retained, is the previous standalone demonstration. Use the three files under `workflows/` for the integrated architecture. The existing `service_policies.csv` is an illustrative policy configuration, not a live data export. A separate synthetic test-data package is planned for the next release.

## Setup and configuration

### Prerequisites

- An n8n installation supporting Data Tables, subworkflows and the included node versions. The exact source n8n version is not specified in the workflow exports.
- Ollama running on a host reachable by n8n, with the model installed (`ollama pull qwen2.5`).
- For the Jira path, a JSM Cloud test project, a valid test request and suitable API credentials. The manual correlation path does not require Jira.

### Installation

1. In a dedicated n8n project, create the four Data Tables using the schema file. For correlation tests, configure one matching service policy; the existing CSV can be used as a starting point after verifying data types.
2. Import the core and outbound workflows, then import the inbound workflow. Keep the workflows inactive until configuration is complete.
3. Verify all Data Table nodes resolve their tables by name; if necessary, select the corresponding table locally.
4. Configure the Ollama credential in **Ollama Chat Model**. A native host commonly uses `http://localhost:11434`; Docker Desktop may require `http://host.docker.internal:11434`. Restrict network access to the local inference endpoint.
5. In **Get Jira Incident** and **Write Internal Note to Jira**, replace `YOUR_JIRA_CLOUD_ID` with your own Cloud ID. Configure separate read and write HTTP Basic Auth credentials for appropriately scoped Atlassian API tokens. The write credential must allow internal comments in the target service project. Keep tokens in n8n's credential store, not in workflow JSON.
6. Review the Jira field IDs in **Get Jira Incident** and **Map to Canonical Incident Model**. The included custom field mappings are examples from the development instance and may differ in your project. Organization, service, reported severity and affected-user count are currently unmapped in this adapter.
7. Set a stable `sourceInstance` in the canonical mapping. In **Simulate Jira Event**, replace `DEMO-1` with an existing JSM issue key from your own test project.
8. In **Call Incident Management** and **Call Jira Outbound Adapter**, select the imported workflows in your own instance, replacing `YOUR_INCIDENT_MANAGEMENT_WORKFLOW_ID` and `YOUR_JIRA_OUTBOUND_WORKFLOW_ID`. Verify subworkflow input and output settings.
9. Run the manual checks below before enabling any external integration.

## Manual acceptance checks

Use an isolated test project and non-sensitive example incidents. These checks describe expected behaviour rather than a published automated test suite.

| Scenario | Expected result |
| --- | --- |
| Run the core's simulated incident with an empty history and a valid matching policy | AI classification is returned; each correlation count is one |
| Register a second distinct incident in the same service scope within both configured windows | Each count increases to two; distinct IDs are returned |
| Replay an existing incident sequentially | Original receipt timestamp retained; no additional incident identity in the correlation count |
| Missing, duplicate or invalid service policy | `policyStatus` is `missing`, `multiple` or `invalid`; counts are null |
| Run the inbound adapter with an existing Jira request lacking required service context | Review queue entry created, initial status set to `pending`, internal Jira comment written |
| Change the review status to `In Progress`, then replay that request | Existing review state retained; no new review row or duplicate comment in a successful sequential replay |
| Supply technically invalid canonical input to validation | Rejected by the invalid-input branch |

A matching policy for the bundled manual example can use organization `Example Bank`, service `Payment API` and environment `Production`, with a 10-minute escalation window and a 1,440-minute monitoring window. A full set of reproducible synthetic fixtures and automated regression tests is deferred.

The development workflows were exercised manually. The sanitised publication files have been structurally checked, but a fresh end-to-end import and execution test has not yet been recorded.

## Security, governance and current limitations

- **Human oversight:** the review queue identifies missing service context. It does not implement an approval UI, assignment workflow or review completion/reprocessing lifecycle.
- **Decision boundary:** AI-generated classifications are advisory. The normal correlation result is nested and is not yet normalised into the outbound adapter's review-decision contract; Jira write-back for completed classification and escalation is not implemented.
- **AI security:** incident text is treated as untrusted input in the prompt. Structured output and instructions reduce risk but do not eliminate prompt injection or incorrect classification. Local inference is not a substitute for access control or data governance.
- **Replay and consistency:** sequential upserts and notification history are not transactional across concurrent executions. A successful Jira comment followed by a failed history insert can lead to a repeat notification. Database-enforced uniqueness, retry/reconciliation and audit controls remain future work.
- **Deployment:** no public n8n endpoint is required for the current manual demonstration. For event-driven deployment, an authenticated webhook would receive a Jira Automation request carrying the issue key, replacing the simulated event. Network exposure, authentication, replay protection and loop prevention must be addressed before activation.
- **Publication:** instance identifiers, credential references and pinned execution data were removed from the new workflow exports. No live table rows or API tokens are included. A minimal illustrative incident remains in the manual simulation node.

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the next delivery milestones, including reproducible test data, policy-driven decisions, human approval, targeted monitoring, transactional storage and additional ITSM adapters.
