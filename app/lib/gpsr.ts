// GPSR-Prüfung (Verordnung (EU) 2023/988, Art. 19: Angaben beim Fernabsatz).
// Reine Logik, ohne Shopify-Abhängigkeit.
//
// Art. 19 verlangt im Online-Angebot:
//  a) Hersteller: Name, eingetragener Handelsname/Marke, Post- und E-Mail/Web-Adresse
//  b) bei Hersteller außerhalb der EU: verantwortliche Person in der EU (Art. 16), gleiche Angaben
//  c) Angaben zur Identifizierung: Abbildung, Art des Produkts, sonstige Kennung
//  d) Warnhinweise/Sicherheitsinformationen in Landessprache (soweit nach Recht nötig)

import { EU_COUNTRIES } from "./b2b";

export const GPSR_NAMESPACE = "gpsr";
export const GPSR_KEYS = [
  "manufacturer_name",
  "manufacturer_address",
  "manufacturer_contact",
  "eu_rp_name",
  "eu_rp_address",
  "eu_rp_contact",
  "warnings",
] as const;
export type GpsrKey = (typeof GPSR_KEYS)[number];
export type GpsrData = Partial<Record<GpsrKey, string>>;

export type CatalogProduct = {
  id: string;
  title: string;
  vendor: string;
  productType: string;
  tags: string[];
  imageCount: number;
  identifiers: string[]; // SKU, GTIN/Barcode
  gpsr: GpsrData;
};

export type Profile = {
  id: string;
  name: string; // Hersteller
  address: string;
  contact: string; // E-Mail oder Website
  country: string; // Sitz des Herstellers (ISO)
  euRpName?: string | null;
  euRpAddress?: string | null;
  euRpContact?: string | null;
  warnings?: string | null;
};

export type Rule = {
  field: "vendor" | "tag" | "productType";
  value: string;
  profileId: string;
  priority: number;
};

export type Issue = { code: string; severity: "error" | "warning"; text: string };

const has = (v?: string | null) => Boolean(v && v.trim());
const CONTACT = /(@|https?:\/\/|www\.)/i;

/** Ist der Hersteller laut Adresse in der EU? Unbekannt → null. */
export function manufacturerInEU(address?: string, country?: string): boolean | null {
  if (country) return EU_COUNTRIES.includes(country.toUpperCase());
  if (!address) return null;
  const m = address.trim().match(/\b([A-Z]{2})\s*$/);
  return m ? EU_COUNTRIES.includes(m[1]) : null;
}

export function checkProduct(p: CatalogProduct, profileCountry?: string): Issue[] {
  const g = p.gpsr;
  const issues: Issue[] = [];
  if (!has(g.manufacturer_name))
    issues.push({ code: "MFR_NAME", severity: "error", text: "Herstellername fehlt" });
  if (!has(g.manufacturer_address))
    issues.push({ code: "MFR_ADDRESS", severity: "error", text: "Postanschrift des Herstellers fehlt" });
  if (!has(g.manufacturer_contact) || !CONTACT.test(g.manufacturer_contact!))
    issues.push({ code: "MFR_CONTACT", severity: "error", text: "E-Mail oder Website des Herstellers fehlt" });

  const inEU = manufacturerInEU(g.manufacturer_address, profileCountry);
  if (inEU === false && !(has(g.eu_rp_name) && has(g.eu_rp_address) && has(g.eu_rp_contact)))
    issues.push({ code: "EU_RP", severity: "error", text: "Hersteller außerhalb der EU: verantwortliche Person in der EU fehlt" });
  if (inEU === null && has(g.manufacturer_address) && !has(g.eu_rp_name))
    issues.push({ code: "MFR_COUNTRY", severity: "warning", text: "Land des Herstellers unklar (Ländercode ans Ende der Adresse, z. B. „DE“)" });

  if (p.imageCount === 0)
    issues.push({ code: "IMAGE", severity: "error", text: "Produktbild fehlt (Identifizierung)" });
  if (!p.identifiers.some(has) && !has(p.productType))
    issues.push({ code: "IDENT", severity: "error", text: "Keine Kennung (SKU/GTIN) und keine Produktart" });
  if (!has(g.warnings))
    issues.push({ code: "WARNINGS", severity: "warning", text: "Keine Warn- oder Sicherheitshinweise (prüfen, ob für das Produkt nötig)" });
  return issues;
}

export function findProfile(p: CatalogProduct, rules: Rule[]): string | null {
  const norm = (s: string) => s.trim().toLowerCase();
  const hit = [...rules]
    .sort((a, b) => b.priority - a.priority)
    .find((r) => {
      const v = norm(r.value);
      if (r.field === "vendor") return norm(p.vendor) === v;
      if (r.field === "productType") return norm(p.productType) === v;
      return p.tags.some((t) => norm(t) === v);
    });
  return hit?.profileId ?? null;
}

/** Füllt nur leere Felder auf; vorhandene Händler-Angaben werden nie überschrieben. */
export function autofill(p: CatalogProduct, profile: Profile): GpsrData {
  const from: GpsrData = {
    manufacturer_name: profile.name,
    manufacturer_address: `${profile.address}${profile.address.trim().match(/\b[A-Z]{2}$/) ? "" : `, ${profile.country}`}`,
    manufacturer_contact: profile.contact,
    eu_rp_name: profile.euRpName ?? undefined,
    eu_rp_address: profile.euRpAddress ?? undefined,
    eu_rp_contact: profile.euRpContact ?? undefined,
    warnings: profile.warnings ?? undefined,
  };
  const changes: GpsrData = {};
  for (const k of GPSR_KEYS) if (!has(p.gpsr[k]) && has(from[k])) changes[k] = from[k]!.trim();
  return changes;
}

export function summarize(results: { issues: Issue[] }[]) {
  const errors = results.filter((r) => r.issues.some((i) => i.severity === "error")).length;
  const warnings = results.filter(
    (r) => !r.issues.some((i) => i.severity === "error") && r.issues.length > 0,
  ).length;
  return { total: results.length, errors, warnings, ok: results.length - errors - warnings };
}
