# AI-Assisted Incident Management & Proactive Service Reliability

**Architecture demonstrator | v1.2.0 | n8n + Ollama + Jira Service Management**

This project explores how existing enterprise ITSM platforms can be extended with AI-assisted incident classification, deterministic service correlation and accountable human decisions. Multiple low-severity incidents can signal emerging service degradation. AI proposes a classification; deterministic policies derive operational decisions and humans retain authority over consequential actions.

This is a reference architecture, not a production-ready ITSM replacement. No automatic escalation, approval, targeted-monitoring dispatch or classification write-back is enabled. Jira events are still simulated manually.

## Architecture

```mermaid
flowchart LR
  JSM["Jira Service Management"] -->|Read test issue| IN["Jira Inbound Adapter"]
  M["Manual synthetic input"] --> CORE["Incident Management Core"]
  IN -->|Canonical incident 1.1| CORE
  CORE <-->|Classification| LLM["Ollama"]
  CORE <--> H[(incident_history)]
  CORE --> CORR["Incident Correlation Engine"]
  P[(service_policies)] --> CORE
  CORR --> DEC["Policy Decision Engine"]
  DEC -->|Persist decisions| CORE
  CORE -->|Missing context| R[(incident_review_queue)]
  CORE -->|Processing result 1.0| IN
  IN -->|Needs enrichment only| OUT["Jira Outbound Adapter"]
  OUT <--> N[(jira_notification_history)]
  OUT -->|Internal note| JSM
  TC["Correlation regression tests"] --> CORR
  TD["Policy regression tests"] --> DEC
  TI["Canonical integration test"] --> CORE
```

### Workflow responsibilities

| Workflow | Responsibility |
| --- | --- |
| Incident Management Core | Normalise incoming incidents; register and classify complete incidents; load policy and related incidents; invoke both engines; persist decisions and restore source context. Missing context is routed to the review queue without invoking the LLM. |
| Incident Correlation Engine | Validate applicable policies; calculate distinct incident counts and IDs in time windows; reject invalid registration timestamps. |
| Policy Decision Engine | Combine reported and AI severity with policy thresholds, severity floor and criticality; derive advisory decisions and review reasons. |
| Jira Inbound Adapter | Retrieve one test issue using REST, convert ADF to text, map and validate the canonical contract, assign identity and call the core. |
| Jira Outbound Adapter | Write a JSM internal note only for the inbound adapter's missing-context path; suppress duplicate sequential notifications. |
| Regression and integration workflows | Independently exercise correlation, decision logic and complete canonical processing. |

## Contracts

### Canonical incident: schema version 1.1

| Group | Fields |
| --- | --- |
| Source and identity | `schemaVersion`, `source`, `sourceSystem`, `sourceInstance`, `incidentId`, `externalIncidentId`, `externalIncidentKey` |
| Service scope | `organization`, `service`, `environment` |
| Incident information | `title`, `description`, `reportedSeverity`, `reportedPriority`, `reportedUrgency`, `reportedImpact`, `userImpact` |
| Source lifecycle | `sourceStatus`, `sourceCreatedAt`, `sourceUpdatedAt` |
| Validation | `validation.status`, `validation.errors`, `validation.missingFields` |

The canonical ID is `sourceSystem:sourceInstance:externalIncidentId`. Preserve the issue key separately for Jira REST operations. Technical validation requires source identity and a valid creation timestamp; missing business context is recorded rather than invented. Reported priority, urgency, impact and severity are distinct.

### Processing result: result schema version 1.0

The result retains source fields at the top level for the inbound adapter and includes the nested incident. The common fields are:

- `resultSchemaVersion`, `processingStatus` (`processed` or `needs_enrichment`)
- `incident`, `classification`, `policy`, `policyStatus`
- `escalationIncidentCount`, `monitoringIncidentCount`, `escalationIncidentIds`, `monitoringIncidentIds`
- `effectiveSeverity`, `humanReviewRequired`, `targetedMonitoringRequired`, `escalationReached`, `reviewReasons`

For processed incidents, `receivedAt` retains the first reception timestamp and `processingAttemptAt` identifies a subsequent attempt. Missing context returns `needs_enrichment` with `MISSING_SERVICE_CONTEXT`, human review required and non-evaluated decision fields set to null. A processed result is **not** an approval.

## Deterministic correlation and decision rules

- A service scope is defined by organization, service and environment. The core queries related incidents in that scope.
- The correlation engine expects the registered incident, AI classification, scoped related incidents and policy candidates. Its anchor is the initial data-table registration time (`createdAt`), not the latest replay time or source timestamp.
- Distinct incident IDs are counted using their earliest registration, excluding future records. Both window boundaries are inclusive; the current incident is included.
- Exactly one valid service policy is required. Missing, duplicate or invalid policies produce explicit status and null counts. Windows and thresholds must be positive integers; the severity floor must be P1–P4; criticality must be boolean.
- P1 is the highest severity. Start with the more severe valid reported or AI severity; if neither is valid, the baseline is unknown.
- If the escalation threshold is reached within its window, enforce the minimum escalation severity without downgrading a more severe incident.
- Human review is required for P1/P2, differing valid reported and AI severity, missing both severity inputs, an unusable policy, or critical-service escalation.
- Targeted monitoring is an advisory flag when the monitoring threshold is reached. An unusable policy produces null, not a false indication that monitoring is unnecessary.
- The core persists effective severity and review/monitoring flags. No recommendation initiates an escalation or monitoring action.

## Repository structure

```text
README.md
ROADMAP.md
schemas/
  data-table-schemas.json
workflows/
  ai-assisted-incident-management.json
  incident-correlation-engine.json
  policy-decision-engine.json
  jira-inbound-adapter.json
  jira-outbound-adapter.json
  tests/
    incident-correlation-regression-tests.json
    policy-decision-regression-tests.json
    canonical-incident-integration-tests.json
tests/
  fixtures/
    service_policies.csv
    manual-monitoring-incidents.json
    correlation-cases.json
    policy-decision-cases.json
    canonical-incident.json
  run-local-regression.mjs
docs/releases/v1.2.0.md
```

An earlier standalone correlation demonstration or illustrative root-level policy CSV may be retained for historical reference. The workflows above are the current integrated reference implementation.

## Setup and configuration

### Prerequisites

- n8n with Data Tables, Execute Sub-workflow, Code nodes, and the node versions in the JSON exports. The exact development n8n version has not been recorded.
- Ollama reachable from n8n, with the `qwen2.5` model installed (`ollama pull qwen2.5`). Configure the model selection to match your installation.
- Optional: JSM Cloud test project and appropriate scoped API credentials for Jira integration.
- Optional: Node.js 18+ for the dependency-free local regression runner.

### Import and bind dependencies

1. Use a dedicated n8n test project, not a production incident database. Create the four Data Tables from [schemas/data-table-schemas.json](schemas/data-table-schemas.json). Map schema type `date` to Date/Time. n8n manages native `id`, `createdAt`, and `updatedAt`; do not create duplicates.
2. Populate `service_policies` with the synthetic policy in [tests/fixtures/service_policies.csv](tests/fixtures/service_policies.csv), making sure numeric and boolean values have the correct types. Keep exactly one policy for Example Bank / Payment API / Production.
3. Import `incident-correlation-engine.json` and `policy-decision-engine.json` first, then the core and the outbound adapter, followed by the inbound adapter and the three test workflows. Keep automatic triggers disabled.
4. Verify each Data Table node resolves its table by name; reselect the matching local table if necessary.
5. In every Execute Sub-workflow node, select the corresponding imported workflow from your local list. Replace the `YOUR_..._WORKFLOW_ID` placeholders. Wait for subworkflow completion. Engine triggers use **Accept All Data**.
6. Some n8n versions require a published version of nested subworkflows even in a manual integration execution. If you encounter “Workflow is not active and cannot be executed”, publish only the two internal decision/correlation engines, which have no automatic external trigger. The development test required this.
7. Configure the Ollama credential in **Ollama Chat Model**. Native hosts often use `http://localhost:11434`; Docker Desktop may use `http://host.docker.internal:11434`. Restrict inference access to your test environment.
8. For Jira, replace `YOUR_JIRA_CLOUD_ID` in inbound GET and outbound POST URLs. Create separate appropriately scoped API-token credentials for reading and writing internal JSM comments. Keep tokens in the credential store; never embed them in workflow JSON.
9. In **Map to Canonical Incident Model**, set a stable `YOUR_JIRA_SOURCE_INSTANCE`; review custom field IDs and environment mapping in that node and **Get Jira Incident**. The sample custom fields are instance-specific examples. Organization, service, reported severity and affected-user count are not yet mapped automatically in the Jira adapter.
10. Replace `DEMO-1` in **Simulate Jira Event** with a real test issue key. Use only non-sensitive test issues and verify the selected workflow dependencies.

### Regression tests

Run the following in n8n after importing and binding the workflow references:

| Test workflow | Expected outcome |
| --- | --- |
| Policy Decision Regression Tests | 11/11 pass; fixed classifications, severity precedence, threshold and missing/duplicate/invalid policy cases |
| Incident Correlation Regression Tests | 10/10 pass; exact millisecond boundary inclusion/exclusion, future records, duplicate IDs and policy validation |
| Canonical Incident Integration Tests | `success: true`; full source identity, P1, human-review flag, matching receipt time. Uses Ollama and writes a synthetic incident to the test history; does not contact Jira. |

The first two workflows do not call Ollama or write to data tables. Their Code nodes generate synthetic fixtures and fail on assertion mismatches. For a local independent execution of those same exported JavaScript engines and assertions:

```sh
node tests/run-local-regression.mjs
```

The local runner checks exported JavaScript logic, not n8n node runtime semantics or installation. Separate synthetic JSON files are provided in `tests/fixtures/`.

### Manual acceptance tests

1. In a clean test history, use the two synthetic incidents in `tests/fixtures/manual-monitoring-incidents.json` as pinned mock output of **Simulate Incoming Incident**. They share a service scope; run both within ten minutes. Correlation counts should be 1 then 2. The second decision must be at least P2 and require human review and monitoring. AI severity for the first can vary, so its effective severity may vary too.
2. Replay the same IDs. Verify no additional incident identity is counted, first reception/registration time is retained, and policy flags are persisted. Inspect the result contract.
3. In the Jira adapter, run a test issue with missing organization, service or environment. Expect `needs_enrichment` and human review, a review-queue row and one internal comment. Replay and confirm the existing review status is retained and no duplicate comment appears.
4. Run the synthetic canonical P1 integration workflow and its assertion. It tests complete canonical processing without writing to Jira.
5. Confirm a classified high-severity result cannot be routed to the missing-context notification. The inbound IF requires both human review and `processingStatus = needs_enrichment`.

## Governance, security and limitations

- AI classifications are advisory and may change between executions. Reported severity and deterministic decisions are retained separately.
- The LLM sees untrusted incident content. Structured output constrains format but does not eliminate prompt injection, hallucination or incorrect classification.
- Review completeness and approval lifecycle are not implemented. The existing review queue handles missing service context; high-severity decisions are exposed for future accountable approval, not automatically dispatched.
- n8n Data Tables and notification history support sequential replay checks, not transactional uniqueness or exactly-once delivery under concurrency and partial failures. A successful comment followed by a failed history write may cause repetition.
- The correlation engine assumes the caller has scoped the policy and related-record query. The core's registration time is used for correlation. The demo does not yet model all source-event ordering or out-of-scope concurrency.
- The adapter sends no event automatically. An authenticated Jira Automation webhook, approval workflow, configurable field mapping and controlled write-back are planned for v1.3.
- The sanitised exports remove installation identity, credential references, pinned execution data and local workflow IDs. After importing, bind the local dependencies before execution. The sanitised core and both regression engines were executed successfully in a fresh n8n Docker instance.

## Acceptance status

On 22-23 December 2026, the sanitised exports were imported into an isolated n8n Docker instance with a new data volume. The acceptance run covered the four newly created data tables, both independently callable engines, 21 deterministic regression cases, a complete manual incident with Ollama, a canonical P1 incident, and an incomplete canonical incident recorded in the review queue with pending status. Both internal engines needed to be published for nested subworkflow execution in the tested n8n version.

The Jira adapters were also imported and their local workflow references bound. The clean-instance test intentionally used synthetic data without Jira credentials; live Jira REST and duplicate-comment suppression were verified earlier in the development instance, not repeated in the clean instance.

## Roadmap

See [ROADMAP.md](ROADMAP.md) and [v1.2.0 release notes](docs/releases/v1.2.0.md) for status, evidence and future milestones.

