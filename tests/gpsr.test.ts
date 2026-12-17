import { describe, expect, it } from "vitest";
import { autofill, checkProduct, findProfile, type CatalogProduct, type Profile, type Rule } from "../app/lib/gpsr";

const base: CatalogProduct = { id: "gid://shopify/Product/1", title: "Spielzeugauto", vendor: "ToyCo", productType: "Spielzeug", tags: ["kinder"], imageCount: 1, identifiers: ["TC-1"], gpsr: {} };
const cn: Profile = { id: "p1", name: "ToyCo Ltd.", address: "1 Road, Shenzhen", contact: "info@toyco.cn", country: "CN", euRpName: "EU Rep GmbH", euRpAddress: "Weg 2, 10115 Berlin, DE", euRpContact: "rep@eurep.de", warnings: "Achtung! Nicht für Kinder unter 36 Monaten geeignet." };
const rules: Rule[] = [{ field: "tag", value: "Kinder", profileId: "p1", priority: 0 }];

describe("GPSR", () => {
  it("leeres Produkt hat Pflichtlücken", () => {
    const codes = checkProduct(base).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["MFR_NAME", "MFR_ADDRESS", "MFR_CONTACT", "WARNINGS"]));
  });
  it("Regel findet Profil (Tag, Groß/Klein egal)", () => {
    expect(findProfile(base, rules)).toBe("p1");
  });
  it("Autofill füllt alles inkl. EU-Verantwortlicher, Produkt danach vollständig", () => {
    const filled = { ...base, gpsr: autofill(base, cn) };
    expect(filled.gpsr.manufacturer_address).toBe("1 Road, Shenzhen, CN");
    expect(checkProduct(filled, "CN")).toEqual([]);
  });
  it("überschreibt keine vorhandenen Angaben", () => {
    const p = { ...base, gpsr: { manufacturer_name: "Eigene Angabe" } };
    expect(autofill(p, cn).manufacturer_name).toBeUndefined();
  });
  it("Nicht-EU-Hersteller ohne EU-Verantwortliche ist Fehler", () => {
    const p = { ...base, gpsr: { manufacturer_name: "X", manufacturer_address: "Road 1, Shenzhen, CN", manufacturer_contact: "x@x.cn", warnings: "-" } };
    expect(checkProduct(p).map((i) => i.code)).toEqual(["EU_RP"]);
  });
  it("ohne Bild und Kennung ist Fehler", () => {
    const p = { ...base, imageCount: 0, identifiers: [], productType: "" };
    expect(checkProduct(p).map((i) => i.code)).toEqual(expect.arrayContaining(["IMAGE", "IDENT"]));
  });
});
