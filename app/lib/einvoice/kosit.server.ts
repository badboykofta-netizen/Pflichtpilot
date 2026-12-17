// Prüfung mit dem offiziellen KoSIT-Validator (Open Source, lokal, 0 €).
// Einrichtung: `npm run setup:kosit` (lädt Validator + XRechnung-Konfiguration).
import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export type ValidationResult = {
  status: "valid" | "invalid" | "skipped";
  messages: string[];
};

const KOSIT_DIR = process.env.KOSIT_DIR || path.resolve("tools/kosit");

export function kositAvailable() {
  return existsSync(path.join(KOSIT_DIR, "validator.jar"));
}

export async function validateXml(xml: string): Promise<ValidationResult> {
  if (!kositAvailable())
    return { status: "skipped", messages: ["KoSIT-Validator nicht installiert (npm run setup:kosit)"] };

  const dir = await mkdtemp(path.join(tmpdir(), "kosit-"));
  try {
    const file = path.join(dir, "invoice.xml");
    await writeFile(file, xml);
    const code = await new Promise<number>((resolve) => {
      execFile(
        "java",
        [
          "-jar", path.join(KOSIT_DIR, "validator.jar"),
          "-s", path.join(KOSIT_DIR, "cfg/scenarios.xml"),
          "-r", path.join(KOSIT_DIR, "cfg"),
          "-o", dir,
          file,
        ],
        { timeout: 60_000 },
        (err) => resolve(err ? ((err as { code?: number }).code ?? 1) : 0),
      );
    });
    const reportName = (await readdir(dir)).find((f) => f.endsWith("-report.xml"));
    const report = reportName ? await readFile(path.join(dir, reportName), "utf8") : "";
    const messages = [...report.matchAll(/<(?:rep:message|svrl:text)[^>]*>([\s\S]*?)<\/(?:rep:message|svrl:text)>/g)]
      .map((m) => m[1].replace(/\s+/g, " ").trim())
      .slice(0, 20);
    const accepted = /<rep:assessment>\s*<rep:accept/.test(report) || (code === 0 && /accept/i.test(report));
    return { status: accepted ? "valid" : "invalid", messages };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
