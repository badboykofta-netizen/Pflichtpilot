// Erzeugt LICENSES.md: alle Laufzeit-Abhängigkeiten mit Lizenz. Aufruf: npm run licenses
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const tree = JSON.parse(execSync("npm ls --omit=dev --all --json --long", { maxBuffer: 1e8 }).toString());
const seen = new Map();
(function walk(deps = {}) {
  for (const [name, d] of Object.entries(deps)) {
    if (!d.path || seen.has(`${name}@${d.version}`)) continue;
    let lic = "UNBEKANNT";
    try { const pj = JSON.parse(readFileSync(path.join(d.path, "package.json"), "utf8")); lic = typeof pj.license === "string" ? pj.license : pj.license?.type ?? "UNBEKANNT"; } catch {}
    seen.set(`${name}@${d.version}`, lic);
    walk(d.dependencies);
  }
})(tree.dependencies);
const OK = /^(\(?(MIT|MIT-0|Apache-2\.0|ISC|BSD-2-Clause|BSD-3-Clause|0BSD|BlueOak-1\.0\.0|Unlicense|CC0-1\.0|Python-2\.0)( OR |\)?$))+/;
const rows = [...seen].sort().map(([p, l]) => `| ${p} | ${l} | ${OK.test(l) ? "" : "**prüfen**"} |`);
const flagged = rows.filter((r) => r.includes("prüfen"));
writeFileSync("LICENSES.md", `# Lizenzliste (Laufzeit-Abhängigkeiten)\n\nErzeugt mit \`npm run licenses\`. Zusätzlich: KoSIT-Validator und XRechnung-Konfiguration (Apache-2.0), nur lokal geladen.\n\n${flagged.length} Paket(e) außerhalb von MIT/Apache-2.0/BSD/ISC.\n\n| Paket | Lizenz | |\n|---|---|---|\n${rows.join("\n")}\n`);
console.log(`${seen.size} Pakete, ${flagged.length} zu prüfen:\n${flagged.join("\n")}`);
