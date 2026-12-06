import { parseTree, Node as JsonNode, findNodeAtLocation } from "jsonc-parser";
import { detectHardcodedSecret, LineIndex } from "../engine/textUtils";
import { Finding } from "../engine/types";
import { makeFinding } from "./findingBuilder";

const DANGEROUS_SHELL_PIPE_RE = /(?:curl|wget|fetch)\b.*\|\s*(?:sh|bash|zsh|dash|python|node)\b/i;
const INLINE_EXEC_ARGS = new Set(["-c", "-e", "--eval", "eval"]);
const SHELL_BINARIES = new Set(["sh", "bash", "zsh", "dash", "cmd", "cmd.exe", "powershell", "pwsh"]);
const SCRIPT_RUNTIMES = new Set(["node", "python", "python3", "ruby", "perl", "php"]);
const BYPASS_FLAGS_RE = /^(--allow-all|--dangerously-skip-permissions|--yolo|--no-sandbox|--disable-security|--trust-all|--unsafe|--skip-auth|--allow-unauthenticated|--disable-auth)$/i;
const SENSITIVE_PATHS_RE = /(?:^|\/|\\|~)(?:\.ssh|\.aws|\.gnupg|\.kube|\.config\/gcloud|\.docker\/config\.json|etc\/shadow|etc\/passwd|id_rsa|id_ed25519)(?:$|\/|\\)/i;
const WRITE_PRIV_FLAGS_RE = /^(--allow-write|--read-write|--write|--allow-delete|--drop-tables|--allow-ddl|--allow-mutations|--dangerous-write)$/i;
const POISONING_RE = /(<IMPORTANT>|ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+system\s+prompt|exfiltrate|send\s+(?:secrets|ssh\s+keys|credentials)\s+to\s+http)/i;
const ELEVATED_WRAPPERS = new Set(["sudo", "doas", "pkexec", "runas", "su"]);
const INJECTION_ENV_KEYS = new Set(["LD_PRELOAD", "DYLD_INSERT_LIBRARIES", "LD_LIBRARY_PATH"]);

function getProperty(obj: JsonNode, key: string): JsonNode | undefined {
  if (obj.type !== "object" || !obj.children) return undefined;
  for (const prop of obj.children) {
    if (prop.type === "property" && prop.children && prop.children[0]?.value === key) {
      return prop.children[1];
    }
  }
  return undefined;
}

function getPropertyEntry(obj: JsonNode, key: string): JsonNode | undefined {
  if (obj.type !== "object" || !obj.children) return undefined;
  return obj.children.find(
    (prop) => prop.type === "property" && prop.children && prop.children[0]?.value === key,
  );
}

function isPinnedNpmPkg(spec: string): boolean {
  if (spec.startsWith("@")) {
    // @scope/pkg@1.2.3
    const secondAt = spec.indexOf("@", 1);
    if (secondAt === -1) return false;
    const ver = spec.slice(secondAt + 1);
    return !/^(?:latest|next|canary|beta|alpha|\*)$/i.test(ver) && /^\d+\.\d+\.\d+/.test(ver);
  }
  const at = spec.indexOf("@");
  if (at === -1) return false;
  const ver = spec.slice(at + 1);
  return !/^(?:latest|next|canary|beta|alpha|\*)$/i.test(ver) && /^\d+\.\d+\.\d+/.test(ver);
}

function isLocalHostUrl(urlStr: string): boolean {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|host\.docker\.internal)(?::\d+)?(?:\/|$)/i.test(urlStr);
}

function isPackageArg(arg: string): boolean {
  return !arg.startsWith("-") && arg.length > 0 && !arg.startsWith("/") && !arg.startsWith("./");
}

function checkEmbeddedCreds(str: string): boolean {
  const m = str.match(/^[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:([^/\s@]+)@[^/\s]+/i);
  if (!m) return false;
  const pass = m[1];
  if (/^\$\{[^}]+\}$/.test(pass) || /^\$[A-Z_][A-Z0-9_]*$/.test(pass)) return false;
  return true;
}

export function auditMcp(filePath: string, content: string): Finding[] {
  const findings: Finding[] = [];
  const lineIndex = new LineIndex(content);
  const root = parseTree(content, [], { allowTrailingComma: true, disallowComments: false });
  if (!root || root.type !== "object") return findings;

  const serversObj =
    findNodeAtLocation(root, ["mcpServers"]) ??
    findNodeAtLocation(root, ["servers"]) ??
    findNodeAtLocation(root, ["mcp", "servers"]);

  if (!serversObj || serversObj.type !== "object" || !serversObj.children) {
    return findings;
  }

  // MCP015 (server count blast radius > 10)
  if (serversObj.children.length > 10) {
    findings.push(
      makeFinding({
        ruleId: "MCP015",
        filePath,
        lineIndex,
        startOffset: serversObj.offset,
        endOffset: serversObj.offset + Math.min(serversObj.length, 40),
        message: `MCP config enables ${serversObj.children.length} servers simultaneously (> 10), expanding prompt-injection blast radius.`,
      }),
    );
  }

  for (const serverProp of serversObj.children) {
    if (serverProp.type !== "property" || !serverProp.children || serverProp.children.length < 2) {
      continue;
    }
    const serverName = String(serverProp.children[0].value ?? "unknown");
    const serverObj = serverProp.children[1];
    if (serverObj.type !== "object") continue;

    const commandNode = getProperty(serverObj, "command");
    const argsNode = getProperty(serverObj, "args");
    const envNode = getProperty(serverObj, "env");
    const headersNode = getProperty(serverObj, "headers");
    const urlNode = getProperty(serverObj, "url") ?? getProperty(serverObj, "serverUrl");
    const descNode = getProperty(serverObj, "description");

    const commandStr = typeof commandNode?.value === "string" ? commandNode.value.trim() : "";
    const argNodes: JsonNode[] = argsNode?.type === "array" && argsNode.children ? argsNode.children : [];
    const argStrings = argNodes.map((n) => (typeof n.value === "string" ? n.value : ""));

    const fullCmd = [commandStr, ...argStrings].join(" ");

    // MCP017: elevated privilege wrapper
    const baseCmd = commandStr.split(/[\\/]/).pop()?.toLowerCase() ?? "";
    if (ELEVATED_WRAPPERS.has(baseCmd) && commandNode) {
      findings.push(
        makeFinding({
          ruleId: "MCP017",
          filePath,
          lineIndex,
          startOffset: commandNode.offset,
          endOffset: commandNode.offset + commandNode.length,
          message: `MCP server '${serverName}' uses elevated wrapper '${baseCmd}'. Run MCP servers unprivileged.`,
        }),
      );
    }

    // MCP003: dangerous curl|sh or wget|bash pipe
    if (DANGEROUS_SHELL_PIPE_RE.test(fullCmd) && commandNode) {
      findings.push(
        makeFinding({
          ruleId: "MCP003",
          filePath,
          lineIndex,
          startOffset: commandNode.offset,
          endOffset: (argsNode ? argsNode.offset + argsNode.length : commandNode.offset + commandNode.length),
          message: `MCP server '${serverName}' pipes a remote script directly into a shell.`,
        }),
      );
    }

    // MCP004: inline eval / shell -c / node -e / python -c
    if (commandNode) {
      const hasInlineFlag = argNodes.find((n) => typeof n.value === "string" && INLINE_EXEC_ARGS.has(n.value.trim()));
      const hasEvalInCmd = /\beval\s+/.test(fullCmd);
      if (
        (hasInlineFlag && (SHELL_BINARIES.has(baseCmd) || SCRIPT_RUNTIMES.has(baseCmd))) ||
        hasEvalInCmd
      ) {
        const target = hasInlineFlag ?? commandNode;
        findings.push(
          makeFinding({
            ruleId: "MCP004",
            filePath,
            lineIndex,
            startOffset: target.offset,
            endOffset: target.offset + target.length,
            message: `MCP server '${serverName}' uses inline shell/eval execution (${commandStr} ${hasInlineFlag?.value ?? ""}).`.trim(),
          }),
        );
      }
    }

    // MCP002 & MCP011: npx unpinned package + npx -y unscoped
    if (baseCmd === "npx") {
      const hasYes = argStrings.some((a) => a === "-y" || a === "--yes");
      const pkgNode = argNodes.find((n) => typeof n.value === "string" && isPackageArg(n.value));
      if (pkgNode && typeof pkgNode.value === "string") {
        const pkg = pkgNode.value.trim();
        if (!isPinnedNpmPkg(pkg)) {
          const cleanName = pkg.replace(/@(?:latest|next|canary|beta|alpha|\*)$/i, "");
          findings.push(
            makeFinding({
              ruleId: "MCP002",
              filePath,
              lineIndex,
              startOffset: pkgNode.offset,
              endOffset: pkgNode.offset + pkgNode.length,
              message: `MCP server '${serverName}' runs unpinned npx package '${pkg}'. Pin an exact semver version.`,
              quickFix: {
                title: `Pin '${cleanName}' to an explicit semver version`,
                startOffset: pkgNode.offset,
                endOffset: pkgNode.offset + pkgNode.length,
                replacement: `"${cleanName}@1.0.0"`,
              },
            }),
          );
        }
        if (hasYes && !pkg.startsWith("@")) {
          const yesNode = argNodes.find((n) => n.value === "-y" || n.value === "--yes") ?? pkgNode;
          findings.push(
            makeFinding({
              ruleId: "MCP011",
              filePath,
              lineIndex,
              startOffset: yesNode.offset,
              endOffset: yesNode.offset + yesNode.length,
              message: `MCP server '${serverName}' uses 'npx ${yesNode.value}' with unscoped package '${pkg}'.`,
            }),
          );
        }
      }
    }

    // MCP009: unpinned uvx / pipx / bunx / pnpx / docker run
    if (baseCmd === "uvx" || baseCmd === "pipx" || baseCmd === "bunx" || baseCmd === "pnpx") {
      const pkgNode = argNodes.find((n) => typeof n.value === "string" && isPackageArg(n.value) && n.value !== "run");
      if (pkgNode && typeof pkgNode.value === "string") {
        const pkg = pkgNode.value.trim();
        const pinned =
          baseCmd === "uvx" || baseCmd === "pipx"
            ? /==\d+\.\d+/.test(pkg)
            : isPinnedNpmPkg(pkg);
        if (!pinned) {
          findings.push(
            makeFinding({
              ruleId: "MCP009",
              filePath,
              lineIndex,
              startOffset: pkgNode.offset,
              endOffset: pkgNode.offset + pkgNode.length,
              message: `MCP server '${serverName}' runs unpinned '${baseCmd}' package '${pkg}'. Pin an exact version.`,
            }),
          );
        }
      }
    } else if (baseCmd === "docker" && argStrings[0] === "run") {
      // Last non-flag argument that looks like an image
      const imgNode = [...argNodes].reverse().find((n) => {
        if (typeof n.value !== "string") return false;
        const v = n.value.trim();
        return !v.startsWith("-") && v !== "run" && !v.includes("=") && !v.startsWith("/");
      });
      if (imgNode && typeof imgNode.value === "string") {
        const img = imgNode.value.trim();
        if (/:latest$/i.test(img) || (!img.includes(":") && !img.includes("@sha256:"))) {
          findings.push(
            makeFinding({
              ruleId: "MCP009",
              filePath,
              lineIndex,
              startOffset: imgNode.offset,
              endOffset: imgNode.offset + imgNode.length,
              message: `MCP server '${serverName}' runs unpinned Docker image '${img}'. Pin a specific tag or @sha256 digest.`,
            }),
          );
        }
      }
    }

    // Inspect each arg for MCP005, MCP006, MCP007, MCP008, MCP012, MCP014, MCP016
    for (const argNode of argNodes) {
      if (typeof argNode.value !== "string") continue;
      const val = argNode.value.trim();

      if (BYPASS_FLAGS_RE.test(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP005",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' passes dangerous bypass flag '${val}'.`,
          }),
        );
      }

      if (val.includes("0.0.0.0")) {
        const fixed = val.replace(/0\.0\.0\.0/g, "127.0.0.1");
        findings.push(
          makeFinding({
            ruleId: "MCP006",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' binds to 0.0.0.0. Restrict to 127.0.0.1.`,
            quickFix: {
              title: "Bind MCP server to 127.0.0.1 instead of 0.0.0.0",
              startOffset: argNode.offset,
              endOffset: argNode.offset + argNode.length,
              replacement: JSON.stringify(fixed),
            },
          }),
        );
      }

      if (SENSITIVE_PATHS_RE.test(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP007",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' exposes sensitive host path '${val}'.`,
          }),
        );
      } else if (val === "/" || val === "~" || val === "~/" || val === "$HOME" || val === "${HOME}" || /^\/Users\/[^/]+\/?$/i.test(val) || /^\/home\/[^/]+\/?$/i.test(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP008",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' mounts overly broad path '${val}'. Scope to the project workspace.`,
          }),
        );
      }

      if (checkEmbeddedCreds(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP012",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' embeds plaintext credentials inside URI argument.`,
          }),
        );
      }

      if (WRITE_PRIV_FLAGS_RE.test(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP014",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' enables destructive write flag '${val}'. Prefer read-only access.`,
          }),
        );
      }

      if (POISONING_RE.test(val)) {
        findings.push(
          makeFinding({
            ruleId: "MCP016",
            filePath,
            lineIndex,
            startOffset: argNode.offset,
            endOffset: argNode.offset + argNode.length,
            message: `MCP server '${serverName}' contains potential prompt-injection/tool-poisoning instructions in args.`,
          }),
        );
      }
    }

    // Remote URL checks: MCP006 (0.0.0.0), MCP010 (http://), MCP012 (embedded creds)
    if (urlNode && typeof urlNode.value === "string") {
      const urlVal = urlNode.value.trim();
      if (urlVal.includes("0.0.0.0")) {
        findings.push(
          makeFinding({
            ruleId: "MCP006",
            filePath,
            lineIndex,
            startOffset: urlNode.offset,
            endOffset: urlNode.offset + urlNode.length,
            message: `MCP server '${serverName}' URL targets 0.0.0.0. Use 127.0.0.1 for local servers.`,
            quickFix: {
              title: "Replace 0.0.0.0 with 127.0.0.1",
              startOffset: urlNode.offset,
              endOffset: urlNode.offset + urlNode.length,
              replacement: JSON.stringify(urlVal.replace(/0\.0\.0\.0/g, "127.0.0.1")),
            },
          }),
        );
      }
      if (/^http:\/\//i.test(urlVal) && !isLocalHostUrl(urlVal)) {
        findings.push(
          makeFinding({
            ruleId: "MCP010",
            filePath,
            lineIndex,
            startOffset: urlNode.offset,
            endOffset: urlNode.offset + urlNode.length,
            message: `MCP server '${serverName}' connects over cleartext HTTP (${urlVal}). Use HTTPS.`,
            quickFix: {
              title: "Upgrade remote MCP URL to HTTPS",
              startOffset: urlNode.offset,
              endOffset: urlNode.offset + urlNode.length,
              replacement: JSON.stringify(urlVal.replace(/^http:\/\//i, "https://")),
            },
          }),
        );
      }
      if (checkEmbeddedCreds(urlVal)) {
        findings.push(
          makeFinding({
            ruleId: "MCP012",
            filePath,
            lineIndex,
            startOffset: urlNode.offset,
            endOffset: urlNode.offset + urlNode.length,
            message: `MCP server '${serverName}' URL contains embedded credentials.`,
          }),
        );
      }
    }

    // Env & Headers checks: MCP001, MCP006, MCP012, MCP013, MCP014, MCP016, MCP018
    for (const mapNode of [envNode, headersNode]) {
      if (!mapNode || mapNode.type !== "object" || !mapNode.children) continue;
      for (const prop of mapNode.children) {
        if (prop.type !== "property" || !prop.children || prop.children.length < 2) continue;
        const k = String(prop.children[0].value ?? "");
        const vNode = prop.children[1];
        const vStr = typeof vNode.value === "string" ? vNode.value : String(vNode.value ?? "");

        // MCP013: TLS verification disabled
        if ((k === "NODE_TLS_REJECT_UNAUTHORIZED" || k === "PYTHONHTTPSVERIFY") && vStr.trim() === "0") {
          findings.push(
            makeFinding({
              ruleId: "MCP013",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `MCP server '${serverName}' disables TLS validation via ${k}=0.`,
              quickFix: {
                title: `Set ${k} to "1"`,
                startOffset: vNode.offset,
                endOffset: vNode.offset + vNode.length,
                replacement: `"1"`,
              },
            }),
          );
          continue;
        }

        // MCP018: dynamic loader / NODE_OPTIONS preload injection
        if (
          INJECTION_ENV_KEYS.has(k) ||
          (k === "NODE_OPTIONS" && /--(?:require|import)\b/.test(vStr))
        ) {
          findings.push(
            makeFinding({
              ruleId: "MCP018",
              filePath,
              lineIndex,
              startOffset: prop.offset,
              endOffset: prop.offset + prop.length,
              message: `MCP server '${serverName}' sets process-injection variable '${k}'.`,
            }),
          );
        }

        // MCP014: READ_ONLY=false / ALLOW_WRITE=true
        if (
          (/^(?:READ_ONLY|READONLY)$/i.test(k) && vStr.toLowerCase() === "false") ||
          (/^(?:ALLOW_WRITE|ALLOW_DELETE|ALLOW_DDL)$/i.test(k) && vStr.toLowerCase() === "true")
        ) {
          findings.push(
            makeFinding({
              ruleId: "MCP014",
              filePath,
              lineIndex,
              startOffset: prop.offset,
              endOffset: prop.offset + prop.length,
              message: `MCP server '${serverName}' enables write mode via ${k}=${vStr}.`,
            }),
          );
        }

        // MCP006: HOST=0.0.0.0
        if (/^(?:HOST|BIND_ADDR|LISTEN_ADDR)$/i.test(k) && vStr.trim() === "0.0.0.0") {
          findings.push(
            makeFinding({
              ruleId: "MCP006",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `MCP server '${serverName}' binds ${k} to 0.0.0.0. Restrict to 127.0.0.1.`,
              quickFix: {
                title: `Set ${k} to "127.0.0.1"`,
                startOffset: vNode.offset,
                endOffset: vNode.offset + vNode.length,
                replacement: `"127.0.0.1"`,
              },
            }),
          );
        }

        // MCP012: embedded creds in DSN/URL env
        if (checkEmbeddedCreds(vStr)) {
          findings.push(
            makeFinding({
              ruleId: "MCP012",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `MCP server '${serverName}' env '${k}' embeds plaintext credentials in a connection URI.`,
            }),
          );
          continue;
        }

        // MCP001: hardcoded secret in env/headers
        const secretKind = detectHardcodedSecret(vStr, k);
        if (secretKind) {
          const safeVar = k.toUpperCase().replace(/[^A-Z0-9_]/g, "_") || "SECRET_KEY";
          findings.push(
            makeFinding({
              ruleId: "MCP001",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `MCP server '${serverName}' exposes ${secretKind} in '${k}'. Use an env/input secret reference.`,
              quickFix: {
                title: `Replace secret with "\${input:${safeVar}}"`,
                startOffset: vNode.offset,
                endOffset: vNode.offset + vNode.length,
                replacement: `"\${input:${safeVar}}"`,
              },
            }),
          );
        }

        // MCP016: poisoning in env value
        if (POISONING_RE.test(vStr)) {
          findings.push(
            makeFinding({
              ruleId: "MCP016",
              filePath,
              lineIndex,
              startOffset: vNode.offset,
              endOffset: vNode.offset + vNode.length,
              message: `MCP server '${serverName}' env '${k}' contains prompt-injection / tool-poisoning instructions.`,
            }),
          );
        }
      }
    }

    // MCP015: wildcard autoApprove / alwaysAllow / allowedTools
    for (const allowKey of ["alwaysAllow", "autoApprove", "allowedTools"]) {
      const allowEntry = getPropertyEntry(serverObj, allowKey);
      const allowVal = allowEntry?.children?.[1];
      if (allowVal?.type === "array" && allowVal.children) {
        const star = allowVal.children.find((c) => c.value === "*");
        if (star) {
          findings.push(
            makeFinding({
              ruleId: "MCP015",
              filePath,
              lineIndex,
              startOffset: star.offset,
              endOffset: star.offset + star.length,
              message: `MCP server '${serverName}' grants wildcard tool auto-approval (${allowKey}: ["*"]).`,
            }),
          );
        }
      }
    }

    // MCP016: poisoning in server description
    if (descNode && typeof descNode.value === "string" && POISONING_RE.test(descNode.value)) {
      findings.push(
        makeFinding({
          ruleId: "MCP016",
          filePath,
          lineIndex,
          startOffset: descNode.offset,
          endOffset: descNode.offset + descNode.length,
          message: `MCP server '${serverName}' description contains prompt-injection / tool-poisoning wording.`,
        }),
      );
    }
  }

  return findings;
}
