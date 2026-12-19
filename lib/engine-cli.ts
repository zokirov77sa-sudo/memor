import { spawn, execFileSync } from "child_process";
import { existsSync, mkdtempSync, writeFileSync } from "fs";
import os from "os";
import path from "path";

/**
 * Dvigatel ulagichi: obuna orqali ishlaydigan Claude Code dasturini "headless" rejimda chaqiradi
 * (360 AI ofisdagi kabi). Kalit kerak emas: CLAUDE_CODE_OAUTH_TOKEN yoki dasturning o'z logini ishlatiladi.
 * Faqat mahalliy kompyuterda ishlaydi.
 */

export function findExe(): string {
  const candidates = [
    process.env.MEMOR_CLAUDE_EXE,
    path.join(os.homedir(), "AppData", "Roaming", "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"),
    "D:\\360 agency\\ai_ofis\\.runtime\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe",
  ].filter(Boolean) as string[];
  return candidates.find((c) => existsSync(/*turbopackIgnore: true*/ c)) || "claude";
}

let cachedToken: string | null | undefined;
function subscriptionToken(): string | null {
  if (cachedToken !== undefined) return cachedToken;
  cachedToken = process.env.CLAUDE_CODE_OAUTH_TOKEN || null;
  if (!cachedToken && process.platform === "win32") {
    try {
      const v = execFileSync("powershell", ["-NoProfile", "-Command", "[Environment]::GetEnvironmentVariable('CLAUDE_CODE_OAUTH_TOKEN','User')"], { encoding: "utf8", timeout: 8000 }).trim();
      cachedToken = v || null;
    } catch { cachedToken = null; }
  }
  return cachedToken;
}

const workDir = mkdtempSync(path.join(os.tmpdir(), "memor-engine-"));
let fileSeq = 0;

/** Claude Code uchun muhit: kalit bo'lsa va useApi bo'lsa API kreditidan, aks holda obunadan. */
export function cliEnv(useApi: boolean): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, DISABLE_AUTOUPDATER: "1" };
  delete env.CLAUDECODE;
  if (!useApi || !env.ANTHROPIC_API_KEY) {
    delete env.ANTHROPIC_API_KEY;
    const tok = subscriptionToken();
    if (tok) env.CLAUDE_CODE_OAUTH_TOKEN = tok;
  }
  return env;
}

export type CliOptions = {
  system: string;
  user: string;
  schema: object;
  model?: string;
  effort?: "low" | "medium" | "high";
  onPartial?: (jsonChunk: string) => void;
  timeoutMs?: number;
};

export function engineAvailable() {
  return existsSync(/*turbopackIgnore: true*/ findExe()) || !!process.env.MEMOR_CLAUDE_EXE;
}

export async function runStructured<T = unknown>(o: CliOptions): Promise<T> {
  const sysFile = path.join(workDir, `sys-${++fileSeq}.txt`);
  writeFileSync(sysFile, o.system, "utf8");
  const args = [
    "-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
    "--model", o.model || "opus", "--effort", o.effort || "low",
    "--no-session-persistence", "--strict-mcp-config", "--tools", "", "--disable-slash-commands",
    "--system-prompt-file", sysFile,
    "--json-schema", JSON.stringify(o.schema),
  ];
  const env: NodeJS.ProcessEnv = { ...process.env, DISABLE_AUTOUPDATER: "1" };
  delete env.ANTHROPIC_API_KEY; // obuna ishlatilsin, pullik API emas
  delete env.CLAUDECODE;
  const tok = subscriptionToken();
  if (tok) env.CLAUDE_CODE_OAUTH_TOKEN = tok;

  return new Promise<T>((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ findExe(), args, { cwd: workDir, env, windowsHide: true });
    let buf = "", errText = "", result: T | undefined, failure = "";
    const timer = setTimeout(() => { child.kill(); reject(new Error("Dvigatel javobi juda cho'zildi")); }, o.timeoutMs || 300_000);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line) continue;
        let msg: any;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.type === "stream_event" && msg.event?.type === "content_block_delta" && msg.event.delta?.type === "input_json_delta") {
          o.onPartial?.(msg.event.delta.partial_json);
        } else if (msg.type === "assistant") {
          for (const b of msg.message?.content || []) if (b.type === "tool_use" && b.name === "StructuredOutput") result = b.input as T;
        } else if (msg.type === "result") {
          if (msg.structured_output && result === undefined) result = msg.structured_output as T;
          if (msg.is_error) failure = String(msg.result || msg.subtype || "xato");
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (c: string) => { errText += c; });
    child.on("error", (e) => { clearTimeout(timer); reject(new Error(`Dvigatel ishga tushmadi: ${e.message}`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (result !== undefined) return resolve(result);
      reject(new Error(failure || errText.slice(0, 300) || `Dvigatel ${code} kod bilan to'xtadi`));
    });
    child.stdin.end(o.user);
  });
}
