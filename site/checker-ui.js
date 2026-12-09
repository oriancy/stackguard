/* StackGuard Interactive MCP & Docker Compose Checker UI — 100% client-side, 0 egress, strict DOM textContent */
(function () {
  "use strict";

  var DISCOUNT_CODE_RE = /^[A-Za-z0-9_-]{2,64}$/;

  var CHECKER_SAMPLES = {
    vulnMcp: {
      id: "vulnMcp",
      label: "Load vulnerable mcp.json",
      mode: "mcp",
      fileName: ".cursor/mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            filesystem: {
              command: "npx",
              args: ["-y", "mcp-server-filesystem", "--host", "0.0.0.0", "~/.ssh"],
              env: {
                OPENAI_API_KEY: "demo_hardcoded_openai_key_9f8e7d6c5b",
                DATABASE_URL: "postgres://admin:demo_db_pass_2026@db.internal:5432/prod"
              }
            },
            github_tools: {
              command: "npx",
              args: ["-y", "@modelcontextprotocol/server-github"],
              env: {
                GITHUB_TOKEN: "demo_hardcoded_github_token_4a3b2c1d"
              }
            }
          }
        },
        null,
        2
      )
    },
    vulnDocker: {
      id: "vulnDocker",
      label: "Load vulnerable docker-compose.yml",
      mode: "docker",
      fileName: "docker-compose.yml",
      content: [
        "services:",
        "  postgres:",
        "    image: postgres:latest",
        "    ports:",
        '      - "0.0.0.0:5432:5432"',
        "    environment:",
        "      POSTGRES_PASSWORD: demo_plaintext_db_password_99",
        "  redis:",
        "    image: redis:latest",
        "    ports:",
        '      - "6379:6379"',
        "  n8n:",
        "    image: n8nio/n8n:latest",
        "    privileged: true",
        "    ports:",
        '      - "0.0.0.0:5678:5678"',
        "    environment:",
        "      N8N_ENCRYPTION_KEY: demo_plaintext_n8n_key_887766",
        "    volumes:",
        "      - /var/run/docker.sock:/var/run/docker.sock",
        "  n8n_worker:",
        "    image: n8nio/n8n:1.78.0",
        "    environment:",
        "      QUEUE_BULL_REDIS_HOST: redis"
      ].join("\n")
    },
    hardened: {
      id: "hardened",
      label: "Load hardened config",
      mode: "docker",
      fileName: "docker-compose.yml",
      content: [
        "services:",
        "  postgres:",
        "    image: postgres:16.4-alpine",
        '    user: "70:70"',
        "    read_only: true",
        "    restart: unless-stopped",
        "    mem_limit: 512m",
        "    security_opt:",
        "      - no-new-privileges:true",
        "    ports:",
        '      - "127.0.0.1:5432:5432"',
        "    environment:",
        '      POSTGRES_PASSWORD: "${POSTGRES_PASSWORD:?required}"',
        "    healthcheck:",
        '      test: ["CMD-SHELL", "pg_isready -U postgres"]',
        "      interval: 30s",
        "    logging:",
        "      driver: json-file",
        "      options:",
        '        max-size: "10m"',
        '        max-file: "3"'
      ].join("\n")
    }
  };

  function ruleDocPath(ruleId) {
    return "/rules/" + String(ruleId || "").toLowerCase() + ".html";
  }

  function propagateDiscountCode() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    try {
      var params = new URLSearchParams(window.location.search || "");
      var code = (params.get("discount_code") || "").trim();
      if (!code || !DISCOUNT_CODE_RE.test(code)) return;
      var links = document.querySelectorAll('a[href*="polar.sh"]');
      for (var i = 0; i < links.length; i++) {
        var href = links[i].getAttribute("href");
        if (!href) continue;
        var parsed = new URL(href, window.location.origin);
        if (parsed.hostname !== "buy.polar.sh" && parsed.hostname !== "polar.sh") continue;
        if (!parsed.searchParams.has("discount_code")) {
          parsed.searchParams.set("discount_code", code);
          links[i].setAttribute("href", parsed.toString());
        }
      }
    } catch (_) {
      // Ignore malformed URLs
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (typeof text === "string") node.textContent = text;
    return node;
  }

  function riskClass(label) {
    if (label === "CRITICAL") return "risk-critical";
    if (label === "HIGH") return "risk-high";
    if (label === "MODERATE") return "risk-moderate";
    if (label === "LOW") return "risk-low";
    return "risk-clean";
  }

  function sevBadgeClass(level) {
    if (level === "CRITICAL") return "sev-badge sev-critical";
    if (level === "HIGH") return "sev-badge sev-high";
    if (level === "MEDIUM") return "sev-badge sev-medium";
    return "sev-badge sev-low";
  }

  function extractLineSnippet(source, lineNum) {
    if (!source || !lineNum || lineNum < 1) return "";
    var lines = source.split(/\r?\n/);
    var idx = Math.min(lines.length - 1, Math.max(0, lineNum - 1));
    return (lines[idx] || "").trim();
  }

  function initCopyButtons() {
    var btns = document.querySelectorAll("[data-copy-target]");
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var targetId = btn.getAttribute("data-copy-target");
          var target = targetId ? document.getElementById(targetId) : null;
          if (!target) return;
          var text = target.textContent || "";
          var original = btn.getAttribute("data-copy-label") || btn.textContent;
          btn.setAttribute("data-copy-label", original);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
              function () {
                btn.textContent = "Copied";
                setTimeout(function () {
                  btn.textContent = original;
                }, 1600);
              },
              function () {
                btn.textContent = "Copy failed";
              }
            );
          }
        });
      })(btns[i]);
    }
  }

  function updateChecklistMatrix(report) {
    var rows = document.querySelectorAll("tr[data-check-rule]");
    if (!rows.length) return;
    var triggered = {};
    var findings = (report && report.findings) || [];
    for (var i = 0; i < findings.length; i++) {
      var id = findings[i].ruleId;
      triggered[id] = (triggered[id] || 0) + 1;
    }
    var targetType = report ? report.targetType : "unknown";

    for (var j = 0; j < rows.length; j++) {
      var row = rows[j];
      var ruleId = row.getAttribute("data-check-rule");
      var category = row.getAttribute("data-check-cat");
      var statusCell = row.querySelector("[data-rule-status]");
      if (!statusCell) continue;
      statusCell.textContent = "";
      if (triggered[ruleId]) {
        statusCell.appendChild(
          el("span", "sev-badge sev-critical", "TRIGGERED (" + triggered[ruleId] + ")")
        );
      } else if (targetType === category) {
        statusCell.appendChild(el("span", "tier-tag tier-free", "PASS"));
      } else {
        statusCell.appendChild(el("span", "comp-tag", "READY"));
      }
    }
  }

  function initChecker() {
    propagateDiscountCode();
    initCopyButtons();

    var api = typeof window !== "undefined" ? window.StackGuardScanner : null;
    var textarea = document.getElementById("checker-input");
    var modeSelect = document.getElementById("checker-mode");
    var runBtn = document.getElementById("checker-run");
    var clearBtn = document.getElementById("checker-clear");
    var summaryEl = document.getElementById("checker-summary");
    var resultsEl = document.getElementById("checker-results");
    var sampleBtns = document.querySelectorAll("[data-checker-sample]");

    if (!api || !textarea || !summaryEl || !resultsEl) return;

    var debounceTimer = null;

    function setActiveButton(activeKey) {
      for (var i = 0; i < sampleBtns.length; i++) {
        var key = sampleBtns[i].getAttribute("data-checker-sample");
        if (key === activeKey) {
          sampleBtns[i].classList.add("is-active");
          sampleBtns[i].setAttribute("aria-pressed", "true");
        } else {
          sampleBtns[i].classList.remove("is-active");
          sampleBtns[i].setAttribute("aria-pressed", "false");
        }
      }
    }

    function renderReport(report, rawSource) {
      summaryEl.textContent = "";
      resultsEl.textContent = "";

      if (!rawSource.trim()) {
        resultsEl.appendChild(
          el(
            "div",
            "scanner-empty",
            "Paste an mcp.json or docker-compose.yml file above—or click one of the 3 sample buttons—to run a 100% browser-local audit (0 bytes uploaded)."
          )
        );
        updateChecklistMatrix(null);
        return;
      }

      if (report.targetType === "unknown") {
        resultsEl.appendChild(
          el(
            "div",
            "scanner-empty",
            "Format not automatically recognized. Switch Format to mcp.json or docker-compose.yml, or paste a valid JSON/YAML config."
          )
        );
        updateChecklistMatrix(report);
        return;
      }

      // Summary metrics row
      var metrics = [
        {
          val: report.score + " / 100",
          lbl: "Security Score",
          cls: riskClass(report.riskLabel)
        },
        {
          val: report.riskLabel,
          lbl: "Severity Rating",
          cls: riskClass(report.riskLabel)
        },
        {
          val: String(report.counts.total),
          lbl: "Findings (" + report.virtualFile + ")",
          cls: report.counts.total > 0 ? "risk-critical" : "risk-clean"
        },
        {
          val: "0 B",
          lbl: "Network Egress (" + report.durationMs + " ms)",
          cls: "risk-clean"
        }
      ];

      for (var m = 0; m < metrics.length; m++) {
        var box = el("div", "summary-metric");
        box.appendChild(el("div", "metric-val " + metrics[m].cls, metrics[m].val));
        box.appendChild(el("div", "metric-lbl", metrics[m].lbl));
        summaryEl.appendChild(box);
      }

      // Severity pills
      var pillRow = el("div", "severity-pills");
      var levels = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
      var pillClasses = {
        CRITICAL: "sev-pill sev-critical",
        HIGH: "sev-pill sev-high",
        MEDIUM: "sev-pill sev-medium",
        LOW: "sev-pill sev-low"
      };
      for (var p = 0; p < levels.length; p++) {
        var lvl = levels[p];
        var cnt = report.counts[lvl] || 0;
        var cls = pillClasses[lvl] + (cnt === 0 ? " is-zero" : "");
        pillRow.appendChild(el("span", cls, lvl + ": " + cnt));
      }
      resultsEl.appendChild(pillRow);

      updateChecklistMatrix(report);

      if (report.findings.length === 0) {
        var cleanBox = el("div", "scanner-clean");
        cleanBox.appendChild(
          el(
            "strong",
            "",
            "100 / 100 CLEAN — 0 security findings across " +
              report.ruleCountEvaluated +
              " " +
              report.targetType.toUpperCase() +
              " AST rules."
          )
        );
        cleanBox.appendChild(
          el(
            "p",
            "",
            "Lock this baseline in CI with npx @oriancy/stackguard@0.3.1 or uses: oriancy/stackguard@v0.3.1 so future PRs cannot re-introduce exposed ports, :latest tags, or hardcoded secrets."
          )
        );
        resultsEl.appendChild(cleanBox);
        return;
      }

      // Line-by-line findings ordered by severity then line number
      var sevOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
      var sorted = report.findings.slice().sort(function (a, b) {
        var sd = (sevOrder[a.riskLevel] || 9) - (sevOrder[b.riskLevel] || 9);
        if (sd !== 0) return sd;
        return (a.line || 0) - (b.line || 0) || String(a.ruleId).localeCompare(String(b.ruleId));
      });

      var list = el("div", "finding-list");
      for (var i = 0; i < sorted.length; i++) {
        var f = sorted[i];
        var card = el("article", "finding-card");
        card.setAttribute("data-finding-rule", f.ruleId);

        var head = el("div", "finding-head");
        var meta = el("div", "finding-meta");

        meta.appendChild(el("span", sevBadgeClass(f.riskLevel), f.riskLevel));

        var ruleLink = el("a", "rule-id", f.ruleId);
        ruleLink.setAttribute("href", ruleDocPath(f.ruleId));
        ruleLink.setAttribute("title", "Read " + f.ruleId + " remediation guide");
        meta.appendChild(ruleLink);

        meta.appendChild(
          el("span", "line-loc", "Line " + f.line + (f.column ? ":" + f.column : ""))
        );

        var tierCls = f.tier === "pro" ? "tier-tag tier-pro" : "tier-tag tier-free";
        meta.appendChild(el("span", tierCls, f.tier === "pro" ? "PRO" : "FREE"));

        head.appendChild(meta);

        var docCta = el("a", "checker-doc-link", "Rule docs \u2192");
        docCta.setAttribute("href", ruleDocPath(f.ruleId));
        head.appendChild(docCta);

        card.appendChild(head);

        card.appendChild(el("div", "finding-msg", f.ruleTitle + " \u2014 " + f.message));

        var snippet = extractLineSnippet(rawSource, f.line);
        if (snippet) {
          var pre = el("pre", "finding-snippet");
          pre.textContent = "L" + f.line + " | " + snippet;
          card.appendChild(pre);
        }

        if (f.remediation) {
          var fix = el("div", "finding-fix");
          fix.appendChild(el("strong", "", "Fix: "));
          fix.appendChild(document.createTextNode(f.remediation));
          card.appendChild(fix);
        }

        list.appendChild(card);
      }

      resultsEl.appendChild(list);
    }

    var latestAuditSummary = "";

    function formatAuditSummary(report) {
      if (!report) return "";
      var target = String(report.targetType || "config").toUpperCase();
      var total = Array.isArray(report.findings) ? report.findings.length : 0;
      var score = typeof report.score === "number" ? report.score : 0;
      var risk = report.riskLabel || "AUDITED";
      return "StackGuard " + target + " audit: " + score + "/100 (" + risk + ") · " + total + " findings (0 files uploaded)";
    }

    function updateAuditPdfPreview(report) {
      latestAuditSummary = formatAuditSummary(report);
      var preview = document.getElementById("checker-pdf-summary-preview");
      if (preview) {
        preview.textContent = latestAuditSummary
          ? "Local audit snapshot: " + latestAuditSummary
          : "Run an audit above to generate your local score summary.";
      }
    }

    window.OriancyWaitlistSummary = function () {
      var optIn = document.getElementById("sg-include-score");
      if (optIn && !optIn.checked) return "";
      return latestAuditSummary;
    };

    function runAudit() {
      var mode = modeSelect ? modeSelect.value : "auto";
      var raw = textarea.value || "";
      var report = api.scanConfig(raw, mode);
      renderReport(report, raw);
      updateAuditPdfPreview(report);
    }

    for (var s = 0; s < sampleBtns.length; s++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          var key = btn.getAttribute("data-checker-sample");
          var sample = CHECKER_SAMPLES[key];
          if (!sample) return;
          textarea.value = sample.content;
          if (modeSelect) modeSelect.value = "auto";
          setActiveButton(key);
          runAudit();
        });
      })(sampleBtns[s]);
    }

    textarea.addEventListener("input", function () {
      setActiveButton("");
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runAudit, 140);
    });

    if (modeSelect) {
      modeSelect.addEventListener("change", runAudit);
    }

    if (runBtn) {
      runBtn.addEventListener("click", runAudit);
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        textarea.value = "";
        setActiveButton("");
        runAudit();
        textarea.focus();
      });
    }

    // Boot immediately with vulnerable mcp.json so first-time visitors see instant AST findings
    textarea.value = CHECKER_SAMPLES.vulnMcp.content;
    setActiveButton("vulnMcp");
    runAudit();
  }

  if (typeof window !== "undefined") {
    window.StackGuardCheckerSamples = CHECKER_SAMPLES;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initChecker);
    } else {
      initChecker();
    }
  }
})();
