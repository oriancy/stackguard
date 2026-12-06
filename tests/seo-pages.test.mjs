import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const SITE_DIR = path.join(ROOT, "site");
const POLAR_SOLO = "https://buy.polar.sh/polar_cl_J6TytmtWdq3JO9G8bSFp3F1WDjXFwAsrcxGHB3FglYe";
const POLAR_TEAM = "https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF";

function loadScannerApi() {
  const code = fs.readFileSync(path.join(SITE_DIR, "scanner-bundle.js"), "utf8");
  const sandbox = { console, performance: globalThis.performance };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: "scanner-bundle.js" });
  return sandbox.StackGuardScanner;
}

function extractJsonLd(html, fileName) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, `${fileName} must contain a JSON-LD script block`);
  return JSON.parse(match[1].trim());
}

function extractRuleRowIds(html) {
  return [...html.matchAll(/<tr data-rule-id="([A-Z0-9]+)">/g)].map((m) => m[1]);
}

function assertDedicatedScannerPage({ file, canonical, category, expectedCount, defaultSample = category, extraLinks = [] }) {
  const api = loadScannerApi();
  const html = fs.readFileSync(path.join(SITE_DIR, file), "utf8");

  assert.ok(html.includes(`<link rel="canonical" href="${canonical}" />`), `${file} canonical mismatch`);
  assert.ok(html.includes(`data-default-sample="${defaultSample}"`), `${file} must preset default sample ${defaultSample}`);
  assert.ok(html.includes(`data-default-mode="${category}"`), `${file} must preset default mode ${category}`);
  assert.ok(html.includes('href="/downloads/stackguard-0.2.0.vsix"'), `${file} must link to .vsix 0.2.0`);
  assert.ok(html.includes(POLAR_SOLO), `${file} must include Polar Solo $29 link`);
  assert.ok(html.includes(POLAR_TEAM), `${file} must include Polar Team $49 link`);
  assert.ok(html.includes('<script defer src="/scanner-bundle.js"></script>'), `${file} must load scanner-bundle.js`);
  assert.ok(html.includes('<script defer src="/scanner-ui.js"></script>'), `${file} must load scanner-ui.js`);

  for (const link of extraLinks) {
    assert.ok(html.includes(link), `${file} must include link ${link}`);
  }

  // Validate JSON-LD parses cleanly and includes WebApplication + FAQPage
  const ld = extractJsonLd(html, file);
  assert.equal(ld["@context"], "https://schema.org");
  assert.ok(Array.isArray(ld["@graph"]), `${file} JSON-LD must use @graph`);
  const types = new Set(ld["@graph"].map((n) => n["@type"]));
  assert.ok(types.has("WebApplication"), `${file} JSON-LD must include WebApplication`);
  assert.ok(types.has("FAQPage"), `${file} JSON-LD must include FAQPage`);
  const faq = ld["@graph"].find((n) => n["@type"] === "FAQPage");
  assert.ok(faq.mainEntity.length >= 3, `${file} FAQPage must have >= 3 Q&As`);

  // Verify exact 1-to-1 match with real RULE_CATALOG entries
  const expectedRules = api.RULE_CATALOG.filter((r) => r.category === category);
  assert.equal(expectedRules.length, expectedCount);
  const renderedIds = extractRuleRowIds(html);
  assert.deepEqual(
    renderedIds,
    Array.from(expectedRules, (r) => r.id),
    `${file} must list exact ${expectedCount} ${category} rules with zero missing or invented rules`,
  );

  for (const rule of expectedRules) {
    const escapedTitle = rule.title
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    assert.ok(html.includes(escapedTitle), `${file} missing exact title for ${rule.id}`);
  }

  return renderedIds;
}

test("MCP dedicated SEO page renders exact 18 real MCP rules, valid JSON-LD, and CTAs", () => {
  assertDedicatedScannerPage({
    file: "mcp-security-scanner.html",
    canonical: "https://stackguard.oriancy.com/mcp-security-scanner.html",
    category: "mcp",
    expectedCount: 18,
    extraLinks: ["https://oriancy.com/"],
  });
});

test("n8n dedicated SEO page renders exact 20 real n8n rules, valid JSON-LD, and StackBlueprint cross-link", () => {
  assertDedicatedScannerPage({
    file: "n8n-workflow-security-audit.html",
    canonical: "https://stackguard.oriancy.com/n8n-workflow-security-audit.html",
    category: "n8n",
    expectedCount: 20,
    extraLinks: ["https://stackblueprint.oriancy.com/", "https://oriancy.com/"],
  });
});

test("Docker dedicated SEO page renders exact 18 real Docker rules, valid JSON-LD, and CTAs", () => {
  assertDedicatedScannerPage({
    file: "docker-compose-security-checker.html",
    canonical: "https://stackguard.oriancy.com/docker-compose-security-checker.html",
    category: "docker",
    expectedCount: 18,
    extraLinks: ["https://oriancy.com/"],
  });
});

test("Caddy & Traefik dedicated SEO page renders exact 16 real PRX rules, valid JSON-LD, and CTAs", () => {
  assertDedicatedScannerPage({
    file: "caddy-traefik-hardening.html",
    canonical: "https://stackguard.oriancy.com/caddy-traefik-hardening.html",
    category: "proxy",
    defaultSample: "caddy",
    expectedCount: 16,
    extraLinks: ["https://oriancy.com/", 'data-sample="caddy"', 'data-sample="traefik"'],
  });
});

test("Union of 4 dedicated scanner pages matches all 72 real RULE_CATALOG rules with 0 invented rules", () => {
  const api = loadScannerApi();
  const files = [
    "mcp-security-scanner.html",
    "n8n-workflow-security-audit.html",
    "docker-compose-security-checker.html",
    "caddy-traefik-hardening.html",
  ];
  const allRendered = files.flatMap((f) =>
    extractRuleRowIds(fs.readFileSync(path.join(SITE_DIR, f), "utf8")),
  );
  const catalogIds = Array.from(api.RULE_CATALOG, (r) => r.id);
  assert.equal(allRendered.length, 72);
  assert.equal(new Set(allRendered).size, 72);
  assert.deepEqual([...allRendered].sort(), [...catalogIds].sort());
});

test("Internal links on index.html and sitemap.xml cover all 4 dedicated scanners and oriancy.com", () => {
  const indexHtml = fs.readFileSync(path.join(SITE_DIR, "index.html"), "utf8");
  const sitemap = fs.readFileSync(path.join(SITE_DIR, "sitemap.xml"), "utf8");

  for (const slug of [
    "/mcp-security-scanner.html",
    "/n8n-workflow-security-audit.html",
    "/docker-compose-security-checker.html",
    "/caddy-traefik-hardening.html",
  ]) {
    assert.ok(indexHtml.includes(`href="${slug}"`), `index.html must link to ${slug}`);
    assert.ok(
      sitemap.includes(`<loc>https://stackguard.oriancy.com${slug}</loc>`),
      `sitemap.xml must include https://stackguard.oriancy.com${slug}`,
    );
  }
  assert.ok(indexHtml.includes('href="https://oriancy.com/"'), "index.html must link to https://oriancy.com/");
});

test("All site HTML pages contain 0 personal street address and 0 leaked secrets", () => {
  const htmlFiles = fs.readdirSync(SITE_DIR).filter((f) => f.endsWith(".html"));
  assert.ok(htmlFiles.length >= 6, "Expected at least 6 HTML pages in site/");

  const forbiddenPatterns = [
    { name: "personal street address", re: /\b\d{1,4}\s+(?:rue|avenue|boulevard|all[ée]e|impasse|chemin)\b/i },
    { name: "OpenAI live key", re: /\bsk-(?:proj|live|ant)-[A-Za-z0-9_-]{16,}\b/ },
    { name: "Polar OAT token", re: /\bpolar_oat_[A-Za-z0-9_-]{10,}\b/ },
    { name: "GitHub PAT", re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
    { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
    { name: "Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
    { name: "Private key PEM", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  ];

  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(SITE_DIR, file), "utf8");
    for (const { name, re } of forbiddenPatterns) {
      assert.doesNotMatch(html, re, `${file} must not contain ${name}`);
    }
  }
});

test("site/llms.txt documents all 72 exact rules (18 MCP, 20 n8n, 18 Docker, 16 Proxy), 4 scanners, .vsix, Polar Pro, and 0 secrets/street", () => {
  const api = loadScannerApi();
  const llmsPath = path.join(SITE_DIR, "llms.txt");
  assert.equal(fs.existsSync(llmsPath), true, "Missing site/llms.txt");
  const llms = fs.readFileSync(llmsPath, "utf8");

  assert.ok(llms.startsWith("# StackGuard\n"), "llms.txt must start with '# StackGuard'");
  assert.ok(llms.includes("\n> "), "llms.txt must contain llmstxt.org blockquote summary");
  for (const required of [
    "https://stackguard.oriancy.com/",
    "https://stackguard.oriancy.com/mcp-security-scanner.html",
    "https://stackguard.oriancy.com/n8n-workflow-security-audit.html",
    "https://stackguard.oriancy.com/docker-compose-security-checker.html",
    "https://stackguard.oriancy.com/caddy-traefik-hardening.html",
    "https://stackguard.oriancy.com/downloads/stackguard-0.2.0.vsix",
    POLAR_SOLO,
    POLAR_TEAM,
    "$29",
    "$49",
  ]) {
    assert.ok(llms.includes(required), `site/llms.txt missing required entry: ${required}`);
  }

  for (const rule of api.RULE_CATALOG) {
    assert.ok(llms.includes(`\`${rule.id}\``), `site/llms.txt missing rule ID ${rule.id}`);
    assert.ok(llms.includes(rule.title), `site/llms.txt missing exact title for ${rule.id}`);
  }

  const bulletIds = [...llms.matchAll(/^- `((?:MCP|N8N|DKR|PRX)\d{3})`/gm)].map((m) => m[1]);
  assert.equal(bulletIds.length, 72, "site/llms.txt must list exactly 72 rule bullets");
  assert.equal(new Set(bulletIds).size, 72, "site/llms.txt rule bullets must be unique");
  assert.deepEqual([...bulletIds].sort(), Array.from(api.RULE_CATALOG, (r) => r.id).sort());
  const counts = {
    mcp: bulletIds.filter((id) => id.startsWith("MCP")).length,
    n8n: bulletIds.filter((id) => id.startsWith("N8N")).length,
    docker: bulletIds.filter((id) => id.startsWith("DKR")).length,
    proxy: bulletIds.filter((id) => id.startsWith("PRX")).length,
  };
  assert.deepEqual(counts, { mcp: 18, n8n: 20, docker: 18, proxy: 16 });

  assert.doesNotMatch(llms, /\b\d{1,4}\s+(?:rue|avenue|boulevard|all[ée]e|impasse|chemin)\b/i);
  assert.doesNotMatch(llms, /\b(?:sk-(?:proj|live|ant)-[A-Za-z0-9_-]{16,}|polar_oat_[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/);
});
