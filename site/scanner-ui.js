/* StackGuard client-side scanner UI — 0 network requests, strict DOM textContent rendering */
(function () {
  "use strict";

  var api = window.StackGuardScanner;
  if (!api || typeof api.scanConfig !== "function") {
    return;
  }

  var inputEl = document.getElementById("scanner-input");
  var modeEl = document.getElementById("scanner-mode");
  var runBtn = document.getElementById("scanner-run");
  var clearBtn = document.getElementById("scanner-clear");
  var summaryEl = document.getElementById("scanner-summary");
  var resultsEl = document.getElementById("scanner-results");
  var proPreviewEl = document.getElementById("scanner-pro-preview");
  var sampleButtons = document.querySelectorAll("[data-sample]");

  if (!inputEl || !modeEl || !summaryEl || !resultsEl) {
    return;
  }

  var activePreviewTab = "sarif";
  var lastReport = null;

  var scannerSection = document.getElementById("scanner");
  var defaultSample =
    (scannerSection && scannerSection.getAttribute("data-default-sample")) || "mcp";
  var defaultMode =
    (scannerSection && scannerSection.getAttribute("data-default-mode")) || "auto";

  var SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

  function buildSarifPreview(report) {
    var findings = (report.findings || []).slice(0, 6);
    var results = [];
    for (var i = 0; i < findings.length; i++) {
      var f = findings[i];
      var lvl = f.severity === "error" ? "error" : f.severity === "warning" ? "warning" : "note";
      var tags = ["security", f.category || report.targetType];
      if (f.compliance && f.compliance.cwe) tags.push(f.compliance.cwe);
      if (f.compliance && f.compliance.soc2 && f.compliance.soc2[0]) tags.push("SOC2:" + f.compliance.soc2[0]);
      if (f.compliance && f.compliance.dora && f.compliance.dora[0]) tags.push("DORA:" + f.compliance.dora[0]);
      results.push({
        ruleId: f.ruleId,
        level: lvl,
        message: { text: f.message },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: report.virtualFile },
              region: {
                startLine: Math.max(1, f.line || 1),
                startColumn: Math.max(1, f.column || 1)
              }
            }
          }
        ],
        properties: {
          tags: tags,
          remediation: f.remediation
        }
      });
    }
    var sarifObj = {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "StackGuard",
              version: "0.2.1",
              informationUri: "https://stackguard.oriancy.com/"
            }
          },
          results: results
        }
      ]
    };
    var out = JSON.stringify(sarifObj, null, 2);
    if ((report.findings || []).length > 6) {
      out += "\n// ... +" + (report.findings.length - 6) + " additional finding(s) exported by stackguard-cli --format sarif";
    }
    return out;
  }

  function buildCompliancePreview(report) {
    var findings = report.findings || [];
    var errors = 0;
    var warnings = 0;
    var soc2Set = {};
    var isoSet = {};
    var doraSet = {};
    for (var i = 0; i < findings.length; i++) {
      var f = findings[i];
      if (f.severity === "error") errors++;
      else if (f.severity === "warning") warnings++;
      if (f.compliance) {
        var j;
        if (f.compliance.soc2) for (j = 0; j < f.compliance.soc2.length; j++) soc2Set[f.compliance.soc2[j]] = true;
        if (f.compliance.iso27001) for (j = 0; j < f.compliance.iso27001.length; j++) isoSet[f.compliance.iso27001[j]] = true;
        if (f.compliance.dora) for (j = 0; j < f.compliance.dora.length; j++) doraSet[f.compliance.dora[j]] = true;
      }
    }
    var lines = [
      "# StackGuard Compliance & Security Audit Report",
      "",
      "- Target File: " + report.virtualFile + " (" + String(report.targetType).toUpperCase() + ")",
      "- Engine: StackGuard Pro v0.2.1 (100% local AST · 0 bytes egress)",
      "- Overall Health Score: " + report.score + " / 100 | Blocking Errors: " + errors + " | Warnings: " + warnings,
      "- SOC 2 Type II Controls: " + (Object.keys(soc2Set).sort().join(", ") || "PASS (0 violations)"),
      "- ISO/IEC 27001:2022 Controls: " + (Object.keys(isoSet).sort().join(", ") || "PASS (0 violations)"),
      "- EU DORA Controls: " + (Object.keys(doraSet).sort().join(", ") || "PASS (0 violations)"),
      "",
      "## Findings & Remediation (Top Preview)",
      "| Rule | Severity | Line | Remediation |",
      "|---|---|---:|---|"
    ];
    var cap = Math.min(findings.length, 5);
    for (var k = 0; k < cap; k++) {
      var item = findings[k];
      lines.push(
        "| `" + item.ruleId + "` | " + String(item.severity).toUpperCase() + " | " + item.line + " | " + item.remediation + " |"
      );
    }
    if (findings.length === 0) {
      lines.push("| PASS | INFO | - | 0 security violations detected across " + report.ruleCountEvaluated + " rules. |");
    } else if (findings.length > cap) {
      lines.push("| ... | ... | - | +" + (findings.length - cap) + " additional rows in full CLI Markdown + HTML report |");
    }
    lines.push("");
    lines.push("---");
    lines.push("Tamper-Evident Seal: SHA-256 computed locally by `stackguard-cli --format markdown` & `generate-audit-report.mjs`.");
    return lines.join("\n");
  }

  function buildCiGatePreview() {
    return [
      "# Included in StackGuard Pro Pack v0.2.1: ci/github-actions-stackguard-sarif.yml",
      "# 100% SHA-pinned · RunnerProof 100/100 (0 findings) · 1 single Polar validation per run",
      "name: StackGuard Security Gate (SARIF 2.1.0)",
      "on:",
      "  push: { branches: [main] }",
      "  workflow_dispatch:",
      "concurrency:",
      "  group: stackguard-${{ github.workflow }}-${{ github.ref }}",
      "  cancel-in-progress: true",
      "permissions:",
      "  contents: read",
      "jobs:",
      "  stackguard:",
      "    runs-on: ubuntu-latest",
      "    timeout-minutes: 10",
      "    permissions:",
      "      contents: read",
      "      security-events: write",
      "    steps:",
      "      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2",
      "        with: { persist-credentials: false }",
      "      - uses: actions/setup-node@39370e3970a6d050c480ffad7ff0ed4d3fdee5af # v4.1.0",
      "        with: { node-version: '20' }",
      "      - name: Single-Pass Audit (SARIF + SOC 2/DORA Dossier + PR Gate)",
      "        env:",
      "          STACKGUARD_LICENSE_KEY: ${{ secrets.STACKGUARD_LICENSE_KEY }}",
      "        run: |",
      "          node ./tools/stackguard-cli.js . \\",
      "            --sarif-out stackguard.sarif \\",
      "            --markdown-out stackguard-compliance.md \\",
      "            --fail-on error",
      "      - if: always()",
      "        uses: github/codeql-action/upload-sarif@48ab28a6f5dbc2a99bf1e0131198dd8f1df78169 # v3.28.0",
      "        with: { sarif_file: stackguard.sarif }"
    ].join("\n");
  }

  function renderProPreview(report) {
    if (!proPreviewEl) return;
    clearChildren(proPreviewEl);
    if (!report || report.targetType === "unknown") {
      proPreviewEl.hidden = true;
      return;
    }
    proPreviewEl.hidden = false;
    lastReport = report;

    var head = el("div", "pro-preview-head");
    var titleWrap = el("div");
    titleWrap.appendChild(el("h3", "", "Preview Pro Output — Generated Live from Your Scan"));
    titleWrap.appendChild(
      el(
        "p",
        "pro-preview-sub",
        "Inspect the exact SARIF 2.1.0, SOC 2 / ISO 27001 / DORA dossier, and GitHub Actions PR gate unlocked by StackGuard Pro Pack v0.2.1."
      )
    );
    head.appendChild(titleWrap);
    proPreviewEl.appendChild(head);

    var tabs = el("div", "pro-preview-tabs");
    tabs.setAttribute("role", "tablist");
    var tabDefs = [
      { id: "sarif", label: "SARIF 2.1.0 (GitHub Code Scanning)" },
      { id: "compliance", label: "SOC 2 / ISO 27001 / DORA Report" },
      { id: "ci", label: "GitHub Actions PR Gate (.yml)" }
    ];

    var codeText =
      activePreviewTab === "sarif"
        ? buildSarifPreview(report)
        : activePreviewTab === "compliance"
          ? buildCompliancePreview(report)
          : buildCiGatePreview();

    for (var t = 0; t < tabDefs.length; t++) {
      (function (def) {
        var btn = el("button", "pro-tab-btn" + (activePreviewTab === def.id ? " is-active" : ""), def.label);
        btn.type = "button";
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", activePreviewTab === def.id ? "true" : "false");
        btn.setAttribute("data-pro-tab", def.id);
        btn.addEventListener("click", function () {
          activePreviewTab = def.id;
          renderProPreview(lastReport);
        });
        tabs.appendChild(btn);
      })(tabDefs[t]);
    }
    proPreviewEl.appendChild(tabs);

    var pre = el("pre", "pro-preview-code", codeText);
    pre.setAttribute("data-testid", "pro-preview-code");
    proPreviewEl.appendChild(pre);

    var foot = el("div", "pro-preview-foot");
    foot.appendChild(
      el(
        "span",
        "",
        "Pro Pack v0.2.1: Offline .vsix + CLI + SARIF + HTML/MD Audit Generator · Instant Polar MoR Invoice · 14-day Refund"
      )
    );
    var actions = el("div", "pro-preview-foot-actions");
    var copyBtn = el("button", "btn btn-secondary btn-sm", "Copy sample");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", function () {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(codeText).then(
          function () {
            copyBtn.textContent = "Copied";
            window.setTimeout(function () {
              copyBtn.textContent = "Copy sample";
            }, 1500);
          },
          function () {
            copyBtn.textContent = "Select & copy above";
          }
        );
      } else {
        copyBtn.textContent = "Select & copy above";
      }
    });
    actions.appendChild(copyBtn);

    var teamLink = el("a", "btn btn-primary btn-sm", "Unlock Pro Team ($49 · Expense-Ready)");
    teamLink.href = "https://buy.polar.sh/polar_cl_ZWxJuhHR2xyzovQIGU9TqwcuymtwDGlgdkMIv14TOuF";
    actions.appendChild(teamLink);

    foot.appendChild(actions);
    proPreviewEl.appendChild(foot);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function setActiveSampleButton(sampleKey) {
    for (var i = 0; i < sampleButtons.length; i++) {
      var btn = sampleButtons[i];
      var isMatch = btn.getAttribute("data-sample") === sampleKey;
      btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
      if (isMatch) {
        btn.classList.add("is-active");
      } else {
        btn.classList.remove("is-active");
      }
    }
  }

  function renderReport(report, rawInput) {
    clearChildren(summaryEl);
    clearChildren(resultsEl);

    if (!rawInput.trim()) {
      renderProPreview(null);
      var emptyMsg = el(
        "div",
        "scanner-empty",
        "Paste an mcp.json, n8n workflow JSON, docker-compose.yml, Caddyfile, or traefik.yml above—or click a sample button—to audit it locally in your browser."
      );
      resultsEl.appendChild(emptyMsg);
      return;
    }

    if (report.targetType === "unknown") {
      renderProPreview(null);
      var unknownBox = el(
        "div",
        "scanner-empty",
        "Could not auto-detect file format. Select MCP, n8n, Docker Compose, or Reverse Proxy (Caddyfile / Traefik) from the format selector, or paste a valid config."
      );
      resultsEl.appendChild(unknownBox);
      return;
    }

    renderProPreview(report);

    // Summary metrics bar
    var riskClass = "risk-" + report.riskLabel.toLowerCase();

    var scoreCell = el("div", "summary-metric");
    var scoreVal = el("div", "metric-val " + riskClass, String(report.riskScore) + "/100");
    scoreVal.setAttribute("data-testid", "scanner-risk-score");
    scoreCell.appendChild(scoreVal);
    scoreCell.appendChild(el("div", "metric-lbl", "Risk score (" + report.riskLabel + ")"));
    summaryEl.appendChild(scoreCell);

    var countCell = el("div", "summary-metric");
    var countVal = el("div", "metric-val", String(report.counts.total));
    countVal.setAttribute("data-testid", "scanner-finding-count");
    countCell.appendChild(countVal);
    countCell.appendChild(
      el(
        "div",
        "metric-lbl",
        report.targetType.toUpperCase() + " findings (" + report.ruleCountEvaluated + " rules)"
      )
    );
    summaryEl.appendChild(countCell);

    var speedCell = el("div", "summary-metric");
    speedCell.appendChild(el("div", "metric-val", report.durationMs.toFixed(2) + " ms"));
    speedCell.appendChild(el("div", "metric-lbl", "Local AST scan time"));
    summaryEl.appendChild(speedCell);

    var egressCell = el("div", "summary-metric");
    egressCell.appendChild(el("div", "metric-val risk-clean", "0 bytes"));
    egressCell.appendChild(el("div", "metric-lbl", "Sent to server"));
    summaryEl.appendChild(egressCell);

    // Severity breakdown pills
    var pillBar = el("div", "severity-pills");
    for (var p = 0; p < SEVERITY_ORDER.length; p++) {
      var lvl = SEVERITY_ORDER[p];
      var cnt = report.counts[lvl];
      var pill = el(
        "span",
        "sev-pill sev-" + lvl.toLowerCase() + (cnt === 0 ? " is-zero" : ""),
        lvl + ": " + cnt
      );
      pill.setAttribute("data-testid", "count-" + lvl.toLowerCase());
      pillBar.appendChild(pill);
    }
    resultsEl.appendChild(pillBar);

    if (report.counts.total === 0) {
      var cleanCard = el("div", "scanner-clean");
      cleanCard.appendChild(
        el("strong", "", "0 issues detected across " + report.ruleCountEvaluated + " " + report.targetType.toUpperCase() + " rules.")
      );
      cleanCard.appendChild(
        el(
          "p",
          "",
          "Health score: 100/100. No hardcoded secrets, insecure exposure, or missing hardening controls matched in this config."
        )
      );
      resultsEl.appendChild(cleanCard);
      return;
    }

    // Grouped findings by CRITICAL -> HIGH -> MEDIUM -> LOW
    for (var s = 0; s < SEVERITY_ORDER.length; s++) {
      var level = SEVERITY_ORDER[s];
      var items = report.grouped[level];
      if (!items || items.length === 0) continue;

      var group = el("section", "finding-group");
      group.setAttribute("data-severity", level);

      var groupHeading = el("h3", "group-heading");
      groupHeading.appendChild(el("span", "sev-badge sev-" + level.toLowerCase(), level));
      groupHeading.appendChild(
        el("span", "group-count", items.length + (items.length === 1 ? " finding" : " findings"))
      );
      group.appendChild(groupHeading);

      var list = el("div", "finding-list");
      for (var j = 0; j < items.length; j++) {
        var f = items[j];
        var card = el("article", "finding-card");

        var head = el("div", "finding-head");
        var leftMeta = el("div", "finding-meta");
        leftMeta.appendChild(el("code", "rule-id", f.ruleId));
        leftMeta.appendChild(el("span", "line-loc", report.virtualFile + ":" + f.line + ":" + f.column));
        leftMeta.appendChild(
          el("span", "tier-tag tier-" + f.tier, f.tier === "free" ? "Free rule" : "Pro rule")
        );
        head.appendChild(leftMeta);

        if (f.compliance) {
          var compWrap = el("div", "compliance-tags");
          if (f.compliance.cwe) compWrap.appendChild(el("span", "comp-tag", f.compliance.cwe));
          if (f.compliance.soc2 && f.compliance.soc2.length) {
            compWrap.appendChild(el("span", "comp-tag", "SOC 2 " + f.compliance.soc2[0]));
          }
          if (f.compliance.iso27001 && f.compliance.iso27001.length) {
            compWrap.appendChild(el("span", "comp-tag", "ISO " + f.compliance.iso27001[0]));
          }
          if (f.compliance.dora && f.compliance.dora.length) {
            compWrap.appendChild(el("span", "comp-tag", "DORA " + f.compliance.dora[0]));
          }
          head.appendChild(compWrap);
        }

        card.appendChild(head);
        card.appendChild(el("div", "finding-msg", f.message));

        if (f.snippet) {
          var snip = el("pre", "finding-snippet");
          snip.textContent = "Line " + f.line + " | " + f.snippet;
          card.appendChild(snip);
        }

        var rem = el("div", "finding-fix");
        rem.appendChild(el("strong", "", "Recommended fix: "));
        rem.appendChild(document.createTextNode(f.remediation));
        card.appendChild(rem);

        if (f.quickFix && f.quickFix.title) {
          var qf = el("div", "finding-qf");
          qf.appendChild(el("span", "qf-label", "IDE 1-Click Quick Fix"));
          qf.appendChild(document.createTextNode(" " + f.quickFix.title));
          card.appendChild(qf);
        }

        list.appendChild(card);
      }

      group.appendChild(list);
      resultsEl.appendChild(group);
    }
  }

  function runScan() {
    var text = inputEl.value || "";
    var mode = modeEl.value || "auto";
    var report = api.scanConfig(text, mode);
    renderReport(report, text);
  }

  function loadSample(sampleKey) {
    var payload = api.SAMPLE_PAYLOADS[sampleKey];
    if (!payload) return;
    inputEl.value = payload.content;
    modeEl.value = defaultMode !== "auto" && payload.mode === defaultMode ? defaultMode : "auto";
    setActiveSampleButton(sampleKey);
    runScan();
  }

  for (var i = 0; i < sampleButtons.length; i++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        loadSample(btn.getAttribute("data-sample"));
      });
    })(sampleButtons[i]);
  }

  var debounceTimer = null;
  inputEl.addEventListener("input", function () {
    setActiveSampleButton("");
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(runScan, 80);
  });

  modeEl.addEventListener("change", runScan);

  if (runBtn) {
    runBtn.addEventListener("click", runScan);
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      inputEl.value = "";
      modeEl.value = defaultMode;
      setActiveSampleButton("");
      runScan();
      inputEl.focus();
    });
  }

  // Load realistic vulnerable sample on initial render so visitors see real output immediately
  loadSample(defaultSample);
})();
