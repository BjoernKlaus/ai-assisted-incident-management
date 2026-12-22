import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = path => JSON.parse(readFileSync(resolve(root, path), "utf8"));
const generator = (workflow, name) =>
  workflow.nodes.find(node => node.name === name)?.parameters?.jsCode;

function run(code, items = [], fixtureName, fixtures = []) {
  assert.equal(typeof code, "string", "Missing Code node");
  const $input = { all: () => items };
  const $ = name => {
    assert.equal(name, fixtureName, "Unexpected dependency in regression test");
    return { all: () => fixtures, first: () => fixtures[0] };
  };
  return new Function("$input", "$", code)($input, $);
}

const writeFixtures = process.argv.includes("--write-fixtures");
function fixtureFile(path, items) {
  const data = items.map(item => item.json);
  if (writeFixtures) {
    writeFileSync(resolve(root, path), JSON.stringify(data, null, 2) + "\n");
  }
  assert.deepEqual(read(path), data, `Fixture mismatch: ${path}`);
}

function suite({ tests, engine, generate, calculate, assertion, fixture, total }) {
  const test = read(tests);
  const testItems = run(generator(test, generate));
  fixtureFile(fixture, testItems);
  const engineResult = run(generator(read(engine), calculate), testItems);
  const [summary] = run(generator(test, assertion), engineResult, generate, testItems);
  assert.equal(summary.json.success, true);
  assert.equal(summary.json.total, total);
  assert.equal(summary.json.passed, total);
  assert.equal(summary.json.failed, 0);
  console.log(`${test.name}: ${summary.json.passed}/${summary.json.total} passed`);
  return summary.json.total;
}

let total = 0;
total += suite({
  tests: "workflows/tests/policy-decision-regression-tests.json",
  engine: "workflows/policy-decision-engine.json",
  generate: "Generate Test Cases",
  calculate: "Evaluate Policy Decision",
  assertion: "Assert Test Results",
  fixture: "tests/fixtures/policy-decision-cases.json",
  total: 11
});
total += suite({
  tests: "workflows/tests/incident-correlation-regression-tests.json",
  engine: "workflows/incident-correlation-engine.json",
  generate: "Generate Correlation Test Cases",
  calculate: "Calculate Correlation",
  assertion: "Code in JavaScript",
  fixture: "tests/fixtures/correlation-cases.json",
  total: 10
});
const canonical = read("workflows/tests/canonical-incident-integration-tests.json");
fixtureFile("tests/fixtures/canonical-incident.json", run(generator(canonical, "Generate Canonical Test Incident")));

const workflowFiles = [
  ...readdirSync(resolve(root, "workflows")).filter(n => n.endsWith(".json")).map(n => "workflows/" + n),
  ...readdirSync(resolve(root, "workflows/tests")).filter(n => n.endsWith(".json")).map(n => "workflows/tests/" + n)
];
assert.equal(workflowFiles.length, 8);
const tableNames = new Set(read("schemas/data-table-schemas.json").data.map(t => t.name));

for (const path of workflowFiles) {
  const workflow = read(path);
  assert.equal(workflow.active, false, "Published export must be inactive");
  assert.equal(Object.keys(workflow.pinData).length, 0, "Unexpected pinned data");
  assert.equal(workflow.id, undefined);
  assert.equal(workflow.versionId, undefined);
  assert.equal(workflow.meta, undefined);
  const names = new Set(workflow.nodes.map(n => n.name));
  assert.equal(names.size, workflow.nodes.length, "Duplicate node names");
  for (const node of workflow.nodes) {
    assert.equal(node.credentials, undefined, "Credential reference in public export");
    if (node.type === "n8n-nodes-base.code" && node.parameters.jsCode) {
      new Function(node.parameters.jsCode); // Syntax check all exported Code nodes, without executing them.
    }
    const table = node.parameters?.dataTableId;
    if (table) {
      assert.equal(table.mode, "name");
      assert(tableNames.has(table.value), "Unknown table: " + table.value);
    }
    const wf = node.parameters?.workflowId;
    if (wf) {
      assert.equal(wf.mode, "id");
      assert.match(wf.value, /^YOUR_[A-Z_]+_WORKFLOW_ID$/);
    }
  }
  for (const [source, outputs] of Object.entries(workflow.connections)) {
    assert(names.has(source), "Unknown source node: " + source);
    for (const ports of Object.values(outputs)) {
      for (const port of ports) {
        for (const connection of port ?? []) {
          assert(names.has(connection.node), "Unknown target: " + connection.node);
        }
      }
    }
  }
}
console.log(`Total: ${total}/21 deterministic tests passed; 8 workflow structures validated.`);
console.log("Canonical integration still requires n8n, Data Tables and Ollama.");

