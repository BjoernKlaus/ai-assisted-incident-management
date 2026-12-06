# AI-Assisted Incident Management & Proactive Service Reliability

**Correlation module | v1.0 demo | n8n + local LLM**

An architecture demonstrator for enterprise IT operations: combine AI-assisted incident classification with deterministic, service-specific incident correlation. The aim is to identify emerging service degradation from multiple individually minor incidents, rather than relying exclusively on the severity reported by the incident source.

This is a standalone correlation module, not a replacement for an ITSM platform and not a production-ready incident response system.

## Architecture

### Complete workflow execution

The following diagram represents all 17 nodes and their connections in the published n8n workflow. The solid arrows show execution order; dashed arrows show AI sub-node connections. The loop processes one incident at a time and returns the accumulated results when all items have been processed.

```mermaid
flowchart TD
    A["When clicking ‘Execute workflow’"] --> B["Simulate Incoming Incident"]
    B --> C["Normalize Incident Data"]
    C --> D["Process One Incident"]
    D -->|Loop - next incident| E["Find Existing Incident"]
    E --> F["Register Incident"]
    F --> G["Find Registered Incident"]
    G --> H["AI Incident Classification"]
    H --> I["Save AI Severity"]
    I --> J["Load Service Policy"]
    J --> K["Aggregate Service Policies"]
    K --> L["Retrieve Related Incidents"]
    L --> M["Aggregate Related Incidents"]
    M --> N["Calculate Incident Correlation"]
    N -->|Return current result to loop| D
    D -->|Done - all incidents processed| O["Correlation Results"]
    P["Ollama Chat Model"] -.->|AI language model| H
    Q["Structured Output Parser"] -.->|AI output parser| H
```

The AI classification is performed separately for each incident using the local Ollama model (`qwen2.5:latest`) and the structured output parser. Correlation is deterministic: it validates the aggregated service policy, deduplicates historical incident IDs and calculates counts and incident IDs for the escalation and monitoring time windows.

### Data persistence and access

The two n8n Data Tables are storage resources, not additional workflow nodes. This diagram isolates their read/write relationships from the execution loop for readability. Arrows point in the direction of the data being read or written.

```mermaid
flowchart LR
    HISTORY[(incident_history)] -->|Read| E["Find Existing Incident"]
    F["Register Incident"] -->|Upsert| HISTORY
    HISTORY -->|Read original row| G["Find Registered Incident"]
    I["Save AI Severity"] -->|Update AI severity| HISTORY
    HISTORY -->|Read related incidents| L["Retrieve Related Incidents"]
    POLICIES[(service_policies)] -->|Read matching policies| J["Load Service Policy"]
```

The current implementation returns correlation results; automatic escalation decisions, human approval and targeted monitoring actions are outside this module's implemented scope.

## Design decisions

- **Separation of responsibilities:** the LLM suggests category, severity, team and justification; deterministic logic validates policies and calculates correlation windows.
- **Incident identity:** registration uses incident ID, organization and environment. Replays preserve the original `receivedAt`; the first registered row is selected for correlation.
- **Service isolation:** correlation matches organization, service and environment. Historical incidents are deduplicated by incident ID and evaluated relative to the current incident's original `createdAt`.
- **Configurable policies:** escalation and monitoring windows and thresholds, minimum escalation severity and critical-service status are kept in a separate table.
- **Explicit policy validation:** missing, duplicate or invalid policies yield a distinct status and null correlation counts rather than silently selecting a policy.
- **AI guardrails:** the prompt treats incident descriptions as untrusted data and prohibits invented details; the structured output schema restricts severity to P1–P4. These measures reduce risk but do not guarantee prompt-injection resistance or factual accuracy.
- **Local inference:** the included configuration uses Ollama with `qwen2.5:latest`.

## Repository contents

| File | Purpose |
| --- | --- |
| `incident-correlation.json` | Portable n8n workflow with two pinned synthetic incidents |
| `service_policies.csv` | Illustrative service policy, not an export of a live table |
| `README.md` | Architecture, setup and manual test scenarios |

## Quick start

Use a recent n8n version supporting Data Tables, the included node versions and the Ollama Chat Model. The source export does not specify the exact n8n version.

1. Install n8n and Ollama. Download the model:
   ```sh
   ollama pull qwen2.5
   ```
2. In a dedicated demo project, create the two Data Tables below.
3. Open a new n8n workflow and choose **Import from File**, then select `incident-correlation.json`.
4. Verify the six Data Table nodes resolve their tables by name. On versions without this option, select the appropriate table from the list in each node.
5. Create and select your own Ollama credential in the **Ollama Chat Model** node. For a native local setup the base URL is typically `http://localhost:11434`. With n8n in Docker Desktop and Ollama on the host, use `http://host.docker.internal:11434`; configure Ollama's listener and firewall to allow the connection without exposing it publicly.
6. Keep the two items pinned in **Simulate Incoming Incident** and run **Execute workflow** manually. Inspect **Correlation Results**.

### Data Table: `incident_history`

Create an empty table with these exact case-sensitive column names and types. n8n supplies `id`, `createdAt` and `updatedAt` automatically; do not create custom duplicates of them.

| Column | Type |
| --- | --- |
| `incidentId` | String |
| `organization` | String |
| `service` | String |
| `environment` | String |
| `receivedAt` | Date/Time |
| `summary` | String |
| `reportedSeverity` | String |
| `aiSeverity` | String |
| `effectiveSeverity` | String |
| `userImpact` | Number |
| `humanReviewRequired` | Boolean |
| `targetedMonitoringRequired` | Boolean |

### Data Table: `service_policies`

Create the table manually using the following types, then add the example row, or import `service_policies.csv` and verify the inferred types. Use exactly one policy for the organization/service/environment combination.

| Column | Type | Example |
| --- | --- | --- |
| `organization` | String | Example Bank |
| `service` | String | Payment API |
| `environment` | String | Production |
| `escalationWindowMinutes` | Number | 10 |
| `escalationThreshold` | Number | 2 |
| `monitoringWindowMinutes` | Number | 1440 |
| `monitoringThreshold` | Number | 2 |
| `minimumEscalationSeverity` | String | P2 |
| `criticalService` | Boolean | true |

The numbers must be positive integers; the severity must be one of P1–P4.

## Demo scenarios

Use only synthetic data. Start with an empty incident history and one valid service policy. Do not clear a live or shared table.

The two pinned incidents refer to Example Bank's production Payment API, with 5 and 8 affected users respectively. The second is reported as P4. The expected deterministic result is one correlated incident for the first input and two for the second, provided both are registered within the 10-minute window. The 24-hour monitoring counts should likewise be one and two. AI classifications may vary.

| Scenario | Expected behavior |
| --- | --- |
| First incident | Valid policy; both counts equal 1 |
| Second distinct incident within 10 minutes | Both counts equal 2; IDs identify the two distinct incidents |
| Replay the same two IDs | No extra history rows in a clean, sequential test; original `receivedAt` retained and counts remain anchored to the original registration |
| No matching policy | `policyStatus = missing`; correlation counts are null |
| More than one matching policy | `policyStatus = multiple`; correlation counts are null |
| Invalid policy (e.g. zero window) | `policyStatus = invalid`; correlation counts are null |

These are intended manual acceptance checks, not recorded automated test results. The portable export has been statically inspected; import and runtime behavior should be verified in a clean n8n project.

## Scope and next steps

The current workflow outputs the AI classification, policy status, counts and correlated incident IDs. It stores AI severity in the incident history. Policy thresholds are available for a subsequent decision stage, but the export does not yet apply them to compute effective severity, enforce human review for P1/P2, initiate targeted monitoring or dispatch alerts.

For a production implementation, consider transactional storage with a database-enforced unique incident key, concurrency handling, indexed time-window queries, validation of incoming data, error/retry handling, model evaluation, human approval and audit trails, and ITSM/observability integration. The sequential loop does not provide transaction-level guarantees across concurrent workflow executions.

## Publication notes

All sample incidents are synthetic. The shared JSON removes instance-specific workflow metadata and the original Ollama credential reference and resolves the Data Tables by name instead of by instance-specific IDs. No live table data or credentials are included.

## Project Roadmap

For planned capabilities, architectural evolution and
future releases, see the [Project Roadmap](ROADMAP.md).

## References

- [n8n workflow import and export](https://docs.n8n.io/build/manage-workflows/export-and-import)
- [n8n Data Tables](https://docs.n8n.io/build/work-with-data/data-tables)
- [n8n Ollama connectivity](https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.lmchatollama/common-issues)
- [Ollama](https://ollama.com/)
