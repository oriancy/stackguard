import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

function getInput(name: string, fallback = ""): string {
  const envKey = `INPUT_${name.replace(/ /g, "_").toUpperCase()}`;
  const val = process.env[envKey];
  return val !== undefined && val.trim().length > 0 ? val.trim() : fallback;
}

function setOutput(name: string, value: string): void {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  fs.appendFileSync(outPath, `${name}=${value}${os.EOL}`, "utf8");
}

function main(): void {
  const targetPath = getInput("path", ".");
  const failOn = getInput("fail-on", "error");
  const format = getInput("format", "text");
  const configPath = getInput("config", "");
  const sarifFile = getInput("sarif-file", "");
  const markdownFile = getInput("markdown-file", "");
  const htmlFile = getInput("html-file", "");
  const clientName = getInput("client", "");
  const agencyName = getInput("agency", "");
  const licenseKey = getInput("license-key", process.env.STACKGUARD_LICENSE_KEY || "");

  const cliScript = path.resolve(__dirname, "cli.js");
  const tmpJson = path.join(os.tmpdir(), `stackguard-action-${process.pid}.json`);

  const args: string[] = [cliScript, targetPath, "--format", format, "--fail-on", failOn, "--json-out", tmpJson];
  if (configPath) {
    args.push("--config", configPath);
  }
  if (sarifFile) {
    args.push("--sarif-out", sarifFile);
  }
  if (markdownFile) {
    args.push("--markdown-out", markdownFile);
  }
  if (htmlFile) {
    args.push("--html-out", htmlFile);
  }
  if (clientName) {
    args.push("--client", clientName);
  }
  if (agencyName) {
    args.push("--agency", agencyName);
  }
  if (!licenseKey) {
    args.push("--free");
  }

  const env: NodeJS.ProcessEnv = { ...process.env };
  if (licenseKey) {
    env.STACKGUARD_LICENSE_KEY = licenseKey;
  }

  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env,
  });

  let findingsCount = 0;
  try {
    if (fs.existsSync(tmpJson)) {
      const data = JSON.parse(fs.readFileSync(tmpJson, "utf8")) as {
        results?: Array<{ findings?: unknown[] }>;
      };
      for (const r of data.results || []) {
        findingsCount += Array.isArray(r.findings) ? r.findings.length : 0;
      }
      fs.rmSync(tmpJson, { force: true });
    }
  } catch {
    // Best-effort count extraction
  }

  setOutput("findings-count", String(findingsCount));
  setOutput("sarif-file", sarifFile && fs.existsSync(path.resolve(sarifFile)) ? sarifFile : "");
  setOutput(
    "compliance-report",
    markdownFile && fs.existsSync(path.resolve(markdownFile)) ? markdownFile : "",
  );
  setOutput(
    "html-report",
    htmlFile && fs.existsSync(path.resolve(htmlFile)) ? htmlFile : "",
  );

  process.exit(result.status ?? 1);
}

main();
