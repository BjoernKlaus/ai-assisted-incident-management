# Project Roadmap

## Vision

Develop a modular reference architecture that augments existing enterprise ITSM platforms with AI-assisted analysis, deterministic service reliability policies and accountable human decisions. The project explores incremental integration rather than replacing established operational platforms.

## Release roadmap

| Version | Milestone | Status |
| --- | --- | --- |
| v1.0.0 | Standalone AI-assisted classification and incident correlation | Released |
| v1.1.0 | Canonical incident model and Jira Service Management integration | Implemented in development; publication milestone |
| v1.2.0 | Reproducible testing and policy-driven decision logic | Planned |
| v1.3.0 | Human approval and event-driven Jira integration | Planned |
| v1.4.0 | Proactive targeted monitoring | Planned |
| v1.5.0 | Transactional persistence and operational resilience | Planned |
| v2.0.0 | Modular enterprise reference architecture | Proposed |

The v1.1.0 designation is the proposed next minor release. A GitHub tag is not implied by this document. The sequence is an architectural plan, not a fixed delivery commitment.

## v1.1.0 — Jira Service Management integration

The current milestone introduces an integration boundary between the incident source and the core.

- [x] Separate inbound and outbound Jira adapters.
- [x] Canonical incident contract with source identity and validation.
- [x] Jira REST retrieval and ADF-to-text conversion.
- [x] Review queue for incidents missing organization, service or environment.
- [x] Review status initialisation and preservation during sequential replays.
- [x] Internal JSM comments for the missing-context review path.
- [x] Notification history for sequential duplicate suppression.
- [x] Portable data table schema and sanitised workflow exports.
- [ ] Repeat the complete installation and acceptance checks with the published files in a clean environment.

The current inbound event is simulated. The integration does not yet implement automated Jira event delivery, classification write-back or a complete human approval process.

## v1.2.0 — Reproducible testing and policy-driven decisions

- [ ] Provide a separate synthetic dataset with example policies, incident inputs and expected outcomes. Do not distribute live incident data.
- [ ] Establish repeatable setup instructions and regression checks for the core and Jira adapter paths.
- [ ] Define a common processing-result contract that preserves source identifiers and exposes review decisions consistently.
- [ ] Implement deterministic effective-severity calculation using the configured escalation threshold, correlation window, severity floor and service criticality.
- [ ] Define precedence between reported severity and AI recommendations; specify how missing data or conflicting signals are handled.
- [ ] Derive explicit review and monitoring flags without dispatching unapproved actions.
- [ ] Test invalid or duplicate policies, replay behaviour, time-window boundaries and missing incident context.

**Exit criterion:** reproducible tests demonstrate policy-derived decisions independently of LLM variability.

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
