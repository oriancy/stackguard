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
  var sampleButtons = document.querySelectorAll("[data-sample]");

  if (!inputEl || !modeEl || !summaryEl || !resultsEl) {
    return;
  }

  var scannerSection = document.getElementById("scanner");
  var defaultSample =
    (scannerSection && scannerSection.getAttribute("data-default-sample")) || "mcp";
  var defaultMode =
    (scannerSection && scannerSection.getAttribute("data-default-mode")) || "auto";

  var SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];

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
      var emptyMsg = el(
        "div",
        "scanner-empty",
        "Paste an mcp.json, n8n workflow JSON, docker-compose.yml, Caddyfile, or traefik.yml above—or click a sample button—to audit it locally in your browser."
      );
      resultsEl.appendChild(emptyMsg);
      return;
    }

    if (report.targetType === "unknown") {
      var unknownBox = el(
        "div",
        "scanner-empty",
        "Could not auto-detect file format. Select MCP, n8n, Docker Compose, or Reverse Proxy (Caddyfile / Traefik) from the format selector, or paste a valid config."
      );
      resultsEl.appendChild(unknownBox);
      return;
    }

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
