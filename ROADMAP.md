# Project Roadmap

## Vision

Develop a modular reference architecture that augments existing enterprise ITSM platforms with AI-assisted analysis, deterministic service reliability policies and accountable human decisions. The project explores incremental integration rather than replacing established operational platforms.

## Release roadmap

| Version | Milestone | Status |
| --- | --- | --- |
| v1.0.0 | Standalone AI-assisted classification and incident correlation | Released |
| v1.1.0 | Canonical incident model and Jira Service Management integration | Implemented; prior publication milestone |
| v1.2.0 | Reproducible testing and policy-driven decision logic | Implemented; clean core acceptance passed |
| v1.3.0 | Human approval and event-driven Jira integration | Planned |
| v1.4.0 | Proactive targeted monitoring | Planned |
| v1.5.0 | Transactional persistence and operational resilience | Planned |
| v2.0.0 | Modular enterprise reference architecture | Proposed |

v1.2.0 has passed the clean core import and acceptance checks. Live Jira REST acceptance was performed in the development instance; the clean Docker instance deliberately used synthetic data. The sequence is an architectural plan, not a fixed delivery commitment.

## v1.1.0 — Jira Service Management integration

This milestone introduced an integration boundary between the incident source and the core.

- [x] Separate inbound and outbound Jira adapters.
- [x] Canonical incident contract with source identity and validation.
- [x] Jira REST retrieval and ADF-to-text conversion.
- [x] Review queue for incidents missing organization, service or environment.
- [x] Review status initialisation and preservation during sequential replays.
- [x] Internal JSM comments for the missing-context review path.
- [x] Notification history for sequential duplicate suppression.
- [x] Portable data table schema and sanitised workflow exports.
- [x] Import and bind the Jira adapters in a clean environment.
- [ ] Repeat live Jira REST and outbound comment acceptance in a clean environment with separate test credentials.

The current inbound event is simulated. The integration does not yet implement automated Jira event delivery, classification write-back or a complete human approval process.

## v1.2.0 — Reproducible testing and policy-driven decisions

- [x] Separate synthetic policy, incident and expected-result fixtures; no live incident data.
- [x] Repeatable setup instructions, 11 policy decision tests and 10 correlation tests.
- [x] Common processing-result contract (version 1.0), preserving canonical schema 1.1 and source identity.
- [x] Deterministic effective severity using reported and AI severity, applicable policy thresholds, correlation windows and severity floor.
- [x] Explicit human-review and targeted-monitoring flags; mandatory review for P1/P2, conflicting severity and critical-service escalation.
- [x] Dedicated correlation and policy decision engines; independently executable regression workflows with assertions.
- [x] Synthetic canonical P1 integration and sequential Jira missing-context replay checks in the development environment.
- [x] Verify installation from the sanitised exports in an isolated n8n Docker instance: data table setup, 21 deterministic regression cases, core processing with Ollama, complete canonical integration, and incomplete-context review queue persistence. Jira adapter imports were verified without repeating live Jira HTTP calls.

**Evidence:** ten correlation tests cover window boundaries, future records, duplicate incidents and missing, multiple or invalid policies. Eleven decision tests cover severity precedence, threshold decisions and invalid or absent policies. The regression engines use fixed classification fixtures independent of Ollama. The canonical integration test checks a complete synthetic Jira-shaped incident without calling Jira.

**Remaining limitations:** high-severity approval, review assignment and completion, automatic Jira delivery, classification write-back and monitoring dispatch remain deferred. Correlation is scoped by the caller; the data tables do not guarantee transactional uniqueness or exactly-once notification delivery.

**Exit criterion met:** reproducible tests demonstrate policy-derived decisions independently of LLM variability, and fresh-instance core acceptance succeeded. Live Jira REST acceptance remains documented separately.

## v1.3.0 — Human approval and event-driven integration

- [ ] Replace the simulated Jira event with an authenticated n8n webhook invoked by Jira Automation.
- [ ] Validate the event envelope and restrict network exposure. Prevent notification-triggered event loops and handle duplicate or reordered events.
- [ ] Extend Jira mapping for organization, service, environment and impact using configurable field definitions.
- [ ] Define the review lifecycle: pending, assigned/in progress, completed, rejected or returned for enrichment.
- [ ] Introduce approval requirements for high-severity recommendations, with traceable overrides and reprocessing after missing information is supplied.
- [ ] Return approved classification, routing and escalation information to Jira where appropriate, using controlled write permissions.

**Exit criterion:** a test issue can enter the workflow automatically and complete a traceable human-controlled review cycle.

## v1.4.0 — Proactive targeted monitoring

- [ ] Convert monitoring-window results into policy-controlled monitoring decisions.
- [ ] Define a vendor-neutral monitoring request, including service identity, rationale and expiry.
- [ ] Demonstrate integration with an observability or monitoring platform.
- [ ] Define deduplication, cooldown and termination rules to prevent excessive monitoring or alert noise.
- [ ] Link monitoring actions and outcomes back to the originating incidents.

**Exit criterion:** eligible incident patterns trigger a bounded, auditable monitoring action in a test environment.

## v1.5.0 — Transactional persistence and operational resilience

- [ ] Evaluate a relational database as the durable persistence layer.
- [ ] Enforce unique keys and transactional incident registration, policy lookup and notification state where appropriate.
- [ ] Introduce an outbox or equivalent delivery/reconciliation pattern for external notifications.
- [ ] Implement bounded retries, error routing, recovery and reconciliation for partial failures.
- [ ] Add indexed correlation queries, retention policies, execution telemetry and operational metrics.
- [ ] Evaluate concurrent processing, performance, access isolation and backup/recovery.

**Exit criterion:** replay, concurrency and partial-failure tests demonstrate defined consistency and recovery behaviour.

## v2.0.0 — Modular enterprise reference architecture

Potential extensions, subject to evaluation:

- Additional ITSM adapters, such as ServiceNow or BMC Helix, using the canonical model and processing-result contract.
- A natural-language intake assistant that helps users describe incidents, asks for missing context and obtains confirmation before creating an ITSM ticket.
- Interchangeable LLM providers and deployment models, with measurable model quality and governance requirements.
- Independently deployable integration, decision, persistence and monitoring components with configuration-driven routing.
- Repeatable infrastructure and deployment automation, operational dashboards and documented security boundaries.

### Post-incident change reconciliation and configuration drift (proposed)

Ensure that production fixes are reconciled with the authoritative source repository and other required environments after incident resolution. The objective is to reduce the risk that a later deployment reverses a successful production fix.

- [ ] Trigger a resolution review or post-emergency-change review. Use AI to extract reported production changes from incident work logs, resolution notes and linked changes; corroborate them against available deployment records, version history and configuration differences. Treat unsupported findings as questions for human review.
- [ ] Compare the intended baseline for each affected environment, taking environment-specific settings and deliberately isolated environments into account. Identify fixes missing in version control or in required DEV and TEST environments. Do not assume that every production change should be copied verbatim.
- [ ] Generate deduplicated, linked remediation tasks or change requests according to policy and approval rules. Open an incident only when there is an actual service interruption or degradation. Keep the original incident, change, affected component, evidence, responsible owner and target environment linked.
- [ ] Track remediation to completion using evidence such as a merged change, a version comparison or a successful deployment and regression test. Record a named, authorised decision, rationale and residual risk if a follow-up is waived or closed without remediation. Route overdue or inadequately evidenced closures to the designated reviewer under policy.
- [ ] Keep execution outside the AI workflow. Do not change production or propagate changes automatically without the existing change controls.

**Proposed acceptance test:** a documented production hotfix missing from the agreed development and test baselines produces one linked reconciliation record per required action; replays produce no duplicates. A confirmed and tested backport can resolve the record. Unverified closure is visible in the audit trail and triggers policy-defined review. An intentional environment difference or unsupported AI inference must not produce an automatic rollout.

## Cross-cutting priorities

| Area | Direction |
| --- | --- |
| AI governance | Evaluate classification quality, mitigate prompt injection, record decisions and support human overrides |
| Security and privacy | Least-privilege credentials, secure event endpoints, controlled data access and retention |
| Testability | Synthetic fixtures, regression tests, deterministic policy checks and integration test evidence |
| Observability | Correlation IDs, structured execution logs, audit trails, error metrics and traceable delivery |
| Portability | Versioned contracts, configurable custom-field mappings, deployment documentation and provider-neutral boundaries |
| Scalability | Assess query costs, concurrency, database integrity and fault recovery |

## Architectural principles

- AI assists; deterministic policies and accountable humans govern consequential actions.
- Keep source-specific adapters separate from core incident logic.
- Preserve source identity and distinguish severity, priority, impact and urgency.
- Prefer explicit validation and visible failure states over guessed data.
- Design for traceability, replay safety, privacy and incremental delivery.

## Roadmap disclaimer

The roadmap describes intended evolution of an architecture demonstrator. Version numbers after the current publication milestone, implementation choices and priorities may change based on testing and architectural findings. No release dates are committed, and proposed integrations do not imply affiliation with or endorsement by their vendors.
