import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CLI = path.join(ROOT, "dist", "cli.js");

test("stackguard-cli --version and --help report dynamic package.json version 0.2.1", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const ver = execFileSync(process.execPath, [CLI, "--version"], { encoding: "utf8" }).trim();
  assert.equal(ver, pkg.version);
  assert.equal(ver, "0.2.1");

  const help = execFileSync(process.execPath, [CLI, "--help"], { encoding: "utf8" });
  assert.ok(help.includes(`StackGuard CLI v${pkg.version}`), "help includes dynamic version");
  assert.ok(help.includes("--config"), "help documents --config");
  assert.ok(help.includes("--sarif-out"), "help documents --sarif-out");
});

test("stackguard-cli --config supports VS Code settings and flat ruleset formats", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "stackguard-cfg-"));
  try {
    const mcpFile = path.join(tmpDir, "mcp.json");
    fs.writeFileSync(
      mcpFile,
      JSON.stringify(
        {
          mcpServers: {
            demo: {
              command: "npx",
              args: ["-y", "@modelcontextprotocol/server-filesystem", "/"],
              env: {
                OPENAI_API_KEY: "sk-proj-1234567890abcdef1234567890abcdef",
              },
            },
          },
        },
        null,
        2,
      ),
      "utf8",
    );

    const baselineOut = execFileSync(
      process.execPath,
      [CLI, mcpFile, "--free", "--format", "json", "--fail-on", "none"],
      { encoding: "utf8" },
    );
    const baselineFindings = JSON.parse(baselineOut).results.flatMap((r) => r.findings);
    assert.ok(baselineFindings.length >= 2, "baseline finds multiple MCP findings");
    const firstRuleId = baselineFindings[0].ruleId;

    // Test VS Code settings.json style ruleset (Pro Pack format)
    const vsCfg = path.join(tmpDir, "team-balanced.json");
    fs.writeFileSync(
      vsCfg,
      JSON.stringify({
        "stackguard.disabledRules": [firstRuleId],
        "stackguard.minimumSeverity": "error",
      }),
      "utf8",
    );

    const filteredOut = execFileSync(
      process.execPath,
      [CLI, mcpFile, "--free", "--config", vsCfg, "--format", "json", "--fail-on", "none"],
      { encoding: "utf8" },
    );
    const filteredFindings = JSON.parse(filteredOut).results.flatMap((r) => r.findings);
    assert.ok(
      !filteredFindings.some((f) => f.ruleId === firstRuleId),
      `rule ${firstRuleId} must be suppressed by stackguard.disabledRules`,
    );
    assert.ok(
      filteredFindings.every((f) => f.severity === "error"),
      "minimumSeverity error must suppress warnings/info",
    );

    // Test flat ruleset format + --json-out
    const flatCfg = path.join(tmpDir, "flat.json");
    const jsonOutFile = path.join(tmpDir, "out.json");
    fs.writeFileSync(
      flatCfg,
      JSON.stringify({ disabledRules: baselineFindings.map((f) => f.ruleId) }),
      "utf8",
    );
    const res = spawnSync(
      process.execPath,
      [CLI, mcpFile, "--free", "--config", flatCfg, "--json-out", jsonOutFile, "--fail-on", "error"],
      { encoding: "utf8" },
    );
    assert.equal(res.status, 0, "all findings disabled should exit 0");
    const saved = JSON.parse(fs.readFileSync(jsonOutFile, "utf8"));
    assert.equal(saved.results.flatMap((r) => r.findings).length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("stackguard-cli --config exits 2 on missing or invalid JSON config", () => {
  const res = spawnSync(process.execPath, [CLI, ".", "--free", "--config", "/nonexistent/ruleset.json"], {
    encoding: "utf8",
  });
  assert.equal(res.status, 2);
});

test("action.yml and .pre-commit-hooks.yaml are valid Marketplace/pre-commit YAML", () => {
  const actionDoc = YAML.parse(fs.readFileSync(path.join(ROOT, "action.yml"), "utf8"));
  assert.ok(actionDoc.name && actionDoc.description);
  assert.ok(actionDoc.branding?.icon && actionDoc.branding?.color);
  assert.equal(actionDoc.runs?.using, "node20");
  assert.equal(actionDoc.runs?.main, "dist/action.js");
  assert.ok(fs.existsSync(path.join(ROOT, "dist", "action.js")), "dist/action.js exists");
  assert.ok(actionDoc.inputs?.path && actionDoc.inputs?.["fail-on"] && actionDoc.inputs?.["license-key"]);
  assert.ok(actionDoc.outputs?.["findings-count"] && actionDoc.outputs?.["sarif-file"]);

  const hooks = YAML.parse(fs.readFileSync(path.join(ROOT, ".pre-commit-hooks.yaml"), "utf8"));
  assert.ok(Array.isArray(hooks) && hooks.length >= 1);
  assert.equal(hooks[0].id, "stackguard");
  assert.equal(hooks[0].language, "node");
});
