import { parseTree, Node as JsonNode } from "jsonc-parser";
import { detectHardcodedSecret, LineIndex } from "../engine/textUtils";
import { Finding } from "../engine/types";
import { makeFinding } from "./findingBuilder";

const DANGEROUS_CODE_PATTERNS = [
  { label: "eval()", regex: /\beval\s*\(/ },
  { label: "new Function()", regex: /\bnew\s+Function\s*\(/ },
  { label: "child_process", regex: /\bchild_process\b/ },
  { label: "execSync/spawnSync", regex: /\b(?:exec|execSync|spawn|spawnSync)\s*\(/ },
  { label: "fs.writeFile/rm", regex: /\bfs\.(?:writeFile|writeFileSync|rm|rmSync|unlink|unlinkSync)\s*\(/ },
];

const SQL_NODE_TYPES = new Set([
  "n8n-nodes-base.postgres",
  "n8n-nodes-base.mySql",
  "n8n-nodes-base.microsoftSql",
  "n8n-nodes-base.sqlite",
  "n8n-nodes-base.snowflake",
]);

const PAID_AI_OR_ENRICH_RE = /(?:openAi|anthropic|langchain|lmChat|apify|clay|clearbit|apollo|perplexity|gemini)/i;
const CRITICAL_WRITE_NODE_RE = /(?:postgres|mySql|stripe|hubspot|salesforce|shopify|jira|slack|gmail|emailSend|httpRequest)/i;

function getProp(obj: JsonNode | undefined, key: string): JsonNode | undefined {
  if (!obj || obj.type !== "object" || !obj.children) return undefined;
  for (const p of obj.children) {
    if (p.type === "property" && p.children && p.children[0]?.value === key) {
      return p.children[1];
    }
  }
  return undefined;
}

function getPropEntry(obj: JsonNode | undefined, key: string): JsonNode | undefined {
  if (!obj || obj.type !== "object" || !obj.children) return undefined;
  return obj.children.find(
    (p) => p.type === "property" && p.children && p.children[0]?.value === key,
  );
}

function walkObjectStrings(
  node: JsonNode,
  cb: (keyName: string, valueNode: JsonNode, strValue: string, parentObj: JsonNode) => void,
): void {
  if (node.type === "object" && node.children) {
    // Handle n8n header/query parameter pairs: { "name": "Authorization", "value": "Bearer ..." }
    const nameNode = getProp(node, "name");
    const valNode = getProp(node, "value");
    if (nameNode && valNode && typeof nameNode.value === "string" && typeof valNode.value === "string") {
      cb(nameNode.value, valNode, valNode.value, node);
    }

    for (const prop of node.children) {
      if (prop.type !== "property" || !prop.children || prop.children.length < 2) continue;
      const k = String(prop.children[0].value ?? "");
      const v = prop.children[1];
      if (v.type === "string" && typeof v.value === "string") {
        // Avoid double-reporting {name, value} pair when k === "value"
        if (!(k === "value" && nameNode && typeof nameNode.value === "string")) {
          cb(k, v, v.value, node);
        }
      } else {
        walkObjectStrings(v, cb);
      }
    }
  } else if (node.type === "array" && node.children) {
    for (const child of node.children) {
      walkObjectStrings(child, cb);
    }
  }
}

function isLocalHttpUrl(u: string): boolean {
  return /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|host\.docker\.internal|n8n|postgres|redis)(?::\d+)?(?:\/|$)/i.test(u);
}

const IMDS_OR_SSRF_TARGET_RE =
  /(?:::ffff:169\.254\.169\.254|::ffff:a9fe:a9fe|169\.254\.169\.254|169\.254\.170\.2|fd00:ec2::254|metadata\.google\.internal|metadata\.goog|100\.100\.100\.200|metadata\.azure\.internal|\b(?:file|gopher|dict):\/\/)/i;

function isUnrestrictedDynamicHttpUrl(rawUrl: string): boolean {
  const exprUrl = rawUrl.trim().replace(/^=/, "").trim();
  if (!/\{\{[\s\S]*?\}\}/.test(exprUrl)) return false;

  // Extract first expression block
  const exprBlocks = [...exprUrl.matchAll(/\{\{([\s\S]*?)\}\}/g)].map((m) => m[1].trim());
  const allEnvOrVars = exprBlocks.length > 0 && exprBlocks.every((b) => /^\$(?:env|vars)\b/i.test(b));
  if (allEnvOrVars) return false;

  // Case 1: entire URL starts with an expression (e.g., "={{ $json.url }}", "={{ $fromAI('url') }}")
  if (exprUrl.startsWith("{{")) return true;

  // Case 2: expression interpolated inside the host portion (e.g., "=https://{{ $json.host }}/api")
  if (/^https?:\/\/[^/?#]*\{\{/i.test(exprUrl)) return true;

  return false;
}

export function auditN8n(filePath: string, content: string): Finding[] {
  const findings: Finding[] = [];
  const lineIndex = new LineIndex(content);
  const root = parseTree(content, [], { allowTrailingComma: true, disallowComments: false });
  if (!root || root.type !== "object") return findings;

  const nodesArray = getProp(root, "nodes");
  if (!nodesArray || nodesArray.type !== "array" || !nodesArray.children) {
    return findings;
  }

  const settingsNode = getProp(root, "settings");
  const metaNode = getProp(root, "meta");
  const pinDataNode = getProp(root, "pinData");
  const pinDataEntry = getPropEntry(root, "pinData");

  // N8N006: missing settings.errorWorkflow
  const errorWorkflowNode = getProp(settingsNode, "errorWorkflow");
  if (!errorWorkflowNode || !String(errorWorkflowNode.value ?? "").trim()) {
    const anchor = settingsNode ?? root;
    findings.push(
      makeFinding({
        ruleId: "N8N006",
        filePath,
        lineIndex,
        startOffset: anchor.offset,
        endOffset: anchor.offset + Math.min(anchor.length, 30),
        message: "Workflow settings do not configure 'errorWorkflow'. Production failures will be silent.",
      }),
    );
  }

  // N8N015: error execution logging disabled
  const saveErrNode = getProp(settingsNode, "saveDataErrorExecution");
  if (saveErrNode && String(saveErrNode.value) === "none") {
    findings.push(
      makeFinding({
        ruleId: "N8N015",
        filePath,
        lineIndex,
        startOffset: saveErrNode.offset,
        endOffset: saveErrNode.offset + saveErrNode.length,
        message: "Workflow sets settings.saveDataErrorExecution to 'none', eliminating incident forensics.",
        quickFix: {
          title: 'Set saveDataErrorExecution to "all"',
          startOffset: saveErrNode.offset,
          endOffset: saveErrNode.offset + saveErrNode.length,
          replacement: `"all"`,
        },
      }),
    );
  }

  // N8N018: missing executionTimeout
  const execTimeoutNode = getProp(settingsNode, "executionTimeout");
  if (
    !execTimeoutNode ||
    typeof execTimeoutNode.value !== "number" ||
    execTimeoutNode.value <= 0
  ) {
    const anchor = execTimeoutNode ?? settingsNode ?? root;
    findings.push(
      makeFinding({
        ruleId: "N8N018",
        filePath,
        lineIndex,
        startOffset: anchor.offset,
        endOffset: anchor.offset + Math.min(anchor.length, 30),
        message: "Workflow settings lack a positive 'executionTimeout'. Stuck runs can tie up workers indefinitely.",
      }),
    );
  }

  // N8N009: meta.instanceId leak
  const instanceIdEntry = getPropEntry(metaNode, "instanceId");
  const instanceIdVal = instanceIdEntry?.children?.[1];
  if (instanceIdEntry && instanceIdVal && String(instanceIdVal.value ?? "").trim().length > 0) {
    findings.push(
      makeFinding({
        ruleId: "N8N009",
        filePath,
        lineIndex,
        startOffset: instanceIdEntry.offset,
        endOffset: instanceIdEntry.offset + instanceIdEntry.length,
        message: "Workflow JSON leaks 'meta.instanceId'. Strip it before committing to Git.",
        quickFix: {
          title: 'Sanitize meta.instanceId to ""',
          startOffset: instanceIdVal.offset,
          endOffset: instanceIdVal.offset + instanceIdVal.length,
          replacement: `""`,
        },
      }),
    );
  }

  // N8N020: non-empty pinData committed
  if (pinDataNode && pinDataNode.type === "object" && pinDataNode.children && pinDataNode.children.length > 0 && pinDataEntry) {
    findings.push(
      makeFinding({
        ruleId: "N8N020",
        filePath,
        lineIndex,
        startOffset: pinDataEntry.offset,
        endOffset: pinDataEntry.offset + Math.min(pinDataEntry.length, 80),
        message: `Workflow JSON contains ${pinDataNode.children.length} pinned sample dataset(s) in 'pinData' (PII/token leak risk).`,
        quickFix: {
          title: "Clear pinData to empty object {}",
          startOffset: pinDataNode.offset,
          endOffset: pinDataNode.offset + pinDataNode.length,
          replacement: "{}",
        },
      }),
    );
  }

  // Track workflow-level loop / rate-limit nodes for N8N013
  let loopNode: JsonNode | undefined;
  let hasPaidApiNode = false;
  let hasWaitOrLimitNode = false;

  for (const nodeObj of nodesArray.children) {
    if (nodeObj.type !== "object") continue;
    const nodeName = String(getProp(nodeObj, "name")?.value ?? "Unnamed Node");
    const nodeType = String(getProp(nodeObj, "type")?.value ?? "");
    const params = getProp(nodeObj, "parameters");
    const options = getProp(params, "options");

    if (nodeType === "n8n-nodes-base.splitInBatches") {
      loopNode = nodeObj;
    }
    if (PAID_AI_OR_ENRICH_RE.test(nodeType) || nodeType === "n8n-nodes-base.httpRequest") {
      hasPaidApiNode = true;
    }
    if (nodeType === "n8n-nodes-base.wait" || nodeType === "n8n-nodes-base.limit") {
      hasWaitOrLimitNode = true;
    }

    // N8N001: Webhook without authentication
    if (nodeType === "n8n-nodes-base.webhook" || nodeType === "n8n-nodes-base.formTrigger") {
      const authNode = getProp(params, "authentication");
      const authVal = typeof authNode?.value === "string" ? authNode.value : "none";
      if (nodeType === "n8n-nodes-base.webhook" && (!authNode || authVal === "none" || authVal === "")) {
        const anchor = authNode ?? params ?? nodeObj;
        findings.push(
          makeFinding({
            ruleId: "N8N001",
            filePath,
            lineIndex,
            startOffset: anchor.offset,
            endOffset: anchor.offset + Math.min(anchor.length, 60),
            message: `Webhook node '${nodeName}' has no authentication ('${authVal}'). Enable Header/Basic/JWT Auth.`,
            quickFix: authNode
              ? {
                  title: 'Switch webhook authentication to "headerAuth"',
                  startOffset: authNode.offset,
                  endOffset: authNode.offset + authNode.length,
                  replacement: `"headerAuth"`,
                }
              : undefined,
          }),
        );
      }

      // N8N014: Webhook returns allEntries or raw lastNode
      const respMode = getProp(params, "responseMode");
      const respData = getProp(params, "responseData");
      if (respData?.value === "allEntries" || respMode?.value === "lastNode") {
        const target = respData ?? respMode ?? nodeObj;
        findings.push(
          makeFinding({
            ruleId: "N8N014",
            filePath,
            lineIndex,
            startOffset: target.offset,
            endOffset: target.offset + target.length,
            message: `Webhook '${nodeName}' returns unfiltered workflow output (${String(target.value)}). Use an explicit Respond to Webhook node.`,
          }),
        );
      }

      // N8N019: Wildcard CORS allowedOrigins: "*"
      const corsNode = getProp(options, "allowedOrigins");
      if (corsNode && String(corsNode.value).trim() === "*") {
        findings.push(
          makeFinding({
            ruleId: "N8N019",
            filePath,
            lineIndex,
            startOffset: corsNode.offset,
            endOffset: corsNode.offset + corsNode.length,
            message: `Webhook '${nodeName}' allows wildcard CORS (allowedOrigins: "*"). Restrict to explicit origins.`,
            quickFix: {
              title: "Restrict CORS allowedOrigins to explicit domain",
              startOffset: corsNode.offset,
              endOffset: corsNode.offset + corsNode.length,
              replacement: `"https://app.example.com"`,
            },
          }),
        );
      }
    }

    // N8N002: Execute Command with dynamic expression
    if (nodeType === "n8n-nodes-base.executeCommand") {
      const cmdNode = getProp(params, "command");
      if (cmdNode && typeof cmdNode.value === "string" && /\{\{[\s\S]*?\}\}/.test(cmdNode.value)) {
        findings.push(
          makeFinding({
            ruleId: "N8N002",
            filePath,
            lineIndex,
            startOffset: cmdNode.offset,
            endOffset: cmdNode.offset + cmdNode.length,
            message: `Execute Command node '${nodeName}' interpolates dynamic n8n expressions directly into a shell command (command injection).`,
          }),
        );
      }
    }

    // N8N003: Code / Function dangerous patterns + N8N012 deprecated Function node
    if (
      nodeType === "n8n-nodes-base.code" ||
      nodeType === "n8n-nodes-base.function" ||
      nodeType === "n8n-nodes-base.functionItem"
    ) {
      if (nodeType === "n8n-nodes-base.function" || nodeType === "n8n-nodes-base.functionItem") {
        const typeNode = getProp(nodeObj, "type") ?? nodeObj;
        findings.push(
          makeFinding({
            ruleId: "N8N012",
            filePath,
            lineIndex,
            startOffset: typeNode.offset,
            endOffset: typeNode.offset + typeNode.length,
            message: `Node '${nodeName}' uses deprecated '${nodeType}'. Migrate to 'n8n-nodes-base.code'.`,
          }),
        );
      }
      const codeNode =
        getProp(params, "jsCode") ??
        getProp(params, "functionCode") ??
        getProp(params, "pythonCode");
      if (codeNode && typeof codeNode.value === "string") {
        for (const pat of DANGEROUS_CODE_PATTERNS) {
          if (pat.regex.test(codeNode.value)) {
            findings.push(
              makeFinding({
                ruleId: "N8N003",
                filePath,
                lineIndex,
                startOffset: codeNode.offset,
                endOffset: codeNode.offset + Math.min(codeNode.length, 100),
                message: `Code node '${nodeName}' invokes dangerous API '${pat.label}'.`,
              }),
            );
            break;
          }
        }
      }
    }

    // N8N004: allowUnauthorizedCerts: true (in options or params)
    const allowUnauth = getProp(options, "allowUnauthorizedCerts") ?? getProp(params, "allowUnauthorizedCerts");
    if (allowUnauth && allowUnauth.value === true) {
      findings.push(
        makeFinding({
          ruleId: "N8N004",
          filePath,
          lineIndex,
          startOffset: allowUnauth.offset,
          endOffset: allowUnauth.offset + allowUnauth.length,
          message: `Node '${nodeName}' disables TLS validation (allowUnauthorizedCerts: true).`,
          quickFix: {
            title: "Set allowUnauthorizedCerts to false",
            startOffset: allowUnauth.offset,
            endOffset: allowUnauth.offset + allowUnauth.length,
            replacement: "false",
          },
        }),
      );
    }

    // HTTP Request checks: N8N007 (retryOnFail), N8N008 (timeout), N8N016 (http://)
    if (nodeType === "n8n-nodes-base.httpRequest") {
      const retryNode = getProp(nodeObj, "retryOnFail");
      if (!retryNode || retryNode.value !== true) {
        const nameProp = getProp(nodeObj, "name") ?? nodeObj;
        const quickFix =
          retryNode && retryNode.value === false
            ? {
                title: "Enable retryOnFail: true",
                startOffset: retryNode.offset,
                endOffset: retryNode.offset + retryNode.length,
                replacement: "true",
              }
            : {
                title: 'Add "retryOnFail": true, "maxTries": 3 to HTTP Request node',
                startOffset: nodeObj.offset + 1,
                endOffset: nodeObj.offset + 1,
                replacement: `\n      "retryOnFail": true,\n      "maxTries": 3,`,
              };
        findings.push(
          makeFinding({
            ruleId: "N8N007",
            filePath,
            lineIndex,
            startOffset: (retryNode ?? nameProp).offset,
            endOffset: (retryNode ?? nameProp).offset + (retryNode ?? nameProp).length,
            message: `HTTP Request node '${nodeName}' does not enable retryOnFail.`,
            quickFix,
          }),
        );
      }

      const timeoutNode = getProp(options, "timeout");
      if (!timeoutNode || typeof timeoutNode.value !== "number" || timeoutNode.value <= 0) {
        const anchor = timeoutNode ?? options ?? params ?? nodeObj;
        findings.push(
          makeFinding({
            ruleId: "N8N008",
            filePath,
            lineIndex,
            startOffset: anchor.offset,
            endOffset: anchor.offset + Math.min(anchor.length, 60),
            message: `HTTP Request node '${nodeName}' is missing an explicit options.timeout.`,
          }),
        );
      }

      const urlNode = getProp(params, "url");
      if (urlNode && typeof urlNode.value === "string") {
        const rawUrl = urlNode.value.trim();
        const u = rawUrl.replace(/^=/, "");
        if (IMDS_OR_SSRF_TARGET_RE.test(u)) {
          findings.push(
            makeFinding({
              ruleId: "N8N021",
              filePath,
              lineIndex,
              startOffset: urlNode.offset,
              endOffset: urlNode.offset + urlNode.length,
              message: `HTTP Request node '${nodeName}' targets cloud metadata (IMDS) or an unsafe SSRF scheme (${u}).`,
            }),
          );
        } else if (isUnrestrictedDynamicHttpUrl(rawUrl)) {
          findings.push(
            makeFinding({
              ruleId: "N8N022",
              filePath,
              lineIndex,
              startOffset: urlNode.offset,
              endOffset: urlNode.offset + urlNode.length,
              message: `HTTP Request node '${nodeName}' builds its full URL or hostname from an unrestricted dynamic expression (${rawUrl}). Pin a fixed HTTPS host or allowlist domains.`,
            }),
          );
        }

        if (/^http:\/\//i.test(u) && !isLocalHttpUrl(u) && !IMDS_OR_SSRF_TARGET_RE.test(u)) {
          findings.push(
            makeFinding({
              ruleId: "N8N016",
              filePath,
              lineIndex,
              startOffset: urlNode.offset,
              endOffset: urlNode.offset + urlNode.length,
              message: `HTTP Request node '${nodeName}' uses cleartext HTTP (${u}). Upgrade to HTTPS.`,
              quickFix: {
                title: "Upgrade HTTP Request URL to HTTPS",
                startOffset: urlNode.offset,
                endOffset: urlNode.offset + urlNode.length,
                replacement: JSON.stringify(urlNode.value.replace(/http:\/\//i, "https://")),
              },
            }),
          );
        }
      }
    }

    // N8N011: SQL node interpolation without queryReplacement
    if (SQL_NODE_TYPES.has(nodeType)) {
      const queryNode = getProp(params, "query");
      const replacementNode = getProp(options, "queryReplacement");
      if (
        queryNode &&
        typeof queryNode.value === "string" &&
        /\{\{[\s\S]*?\}\}/.test(queryNode.value) &&
        !replacementNode
      ) {
        findings.push(
          makeFinding({
            ruleId: "N8N011",
            filePath,
            lineIndex,
            startOffset: queryNode.offset,
            endOffset: queryNode.offset + Math.min(queryNode.length, 100),
            message: `SQL node '${nodeName}' interpolates dynamic expression directly into SQL query without parameterized queryReplacement.`,
          }),
        );
      }
    }

    // N8N017: continueOnFail / silent error swallowing on critical node
    if (CRITICAL_WRITE_NODE_RE.test(nodeType)) {
      const continueNode = getProp(nodeObj, "continueOnFail");
      const onErrorNode = getProp(nodeObj, "onError");
      if (continueNode?.value === true || onErrorNode?.value === "continueRegularOutput") {
        const target = continueNode ?? onErrorNode!;
        findings.push(
          makeFinding({
            ruleId: "N8N017",
            filePath,
            lineIndex,
            startOffset: target.offset,
            endOffset: target.offset + target.length,
            message: `Critical node '${nodeName}' silently swallows errors instead of routing to an error/DLQ branch.`,
          }),
        );
      }
    }

    // Walk all parameter strings for N8N005 (hardcoded secrets) and N8N010 ($env in query / respondToWebhook)
    if (params) {
      walkObjectStrings(params, (k, vNode, vStr) => {
        // N8N010: $env secret leaked in query URL or Respond to Webhook body
        const hasEnvSecretExpr = /\$env\.[A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASS|PWD|CRED|AUTH)[A-Z0-9_]*/i.test(vStr);
        if (hasEnvSecretExpr) {
          const isQueryLeak = (k === "url" && /\?[^#]*\$env\./i.test(vStr)) || nodeType === "n8n-nodes-base.respondToWebhook";
          if (isQueryLeak) {
            findings.push(
              makeFinding({
                ruleId: "N8N010",
                filePath,
                lineIndex,
                startOffset: vNode.offset,
                endOffset: vNode.offset + vNode.length,
                message: `Node '${nodeName}' exposes sensitive $env variable in URL query string or webhook response.`,
              }),
            );
          }
        }

        // N8N005: hardcoded API key / Bearer token / password
        const secretKind = detectHardcodedSecret(vStr, k);
        if (secretKind) {
          const safeEnv = k.toUpperCase().replace(/[^A-Z0-9_]/g, "_") || "API_SECRET";
          const isBearer = /^Bearer\s+/i.test(vStr.trim());
          const replacement = isBearer ? `"=Bearer {{ $env.${safeEnv} }}"` : `"={{ $env.${safeEnv} }}"`;
          findings.push(
            makeFinding({
              ruleId: "N8N005",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `Node '${nodeName}' contains ${secretKind} in '${k}'. Move to n8n Credentials or $env.`,
              quickFix: {
                title: `Replace secret with n8n $env expression`,
                startOffset: vNode.offset,
                endOffset: vNode.offset + vNode.length,
                replacement,
              },
            }),
          );
        }
      });
    }
  }

  // N8N013: Unbounded SplitInBatches loop with paid LLM/HTTP node and no Wait/Limit guard
  if (loopNode && hasPaidApiNode && !hasWaitOrLimitNode) {
    const loopName = String(getProp(loopNode, "name")?.value ?? "SplitInBatches");
    findings.push(
      makeFinding({
        ruleId: "N8N013",
        filePath,
        lineIndex,
        startOffset: loopNode.offset,
        endOffset: loopNode.offset + Math.min(loopNode.length, 60),
        message: `Loop node '${loopName}' invokes external/LLM APIs without a Wait/Limit rate guard (runaway API cost risk).`,
      }),
    );
  }

  return findings;
}
