import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { detectB2B, type ShopifyOrderPayload } from "../app/lib/b2b";
import { generateEInvoice } from "../app/lib/einvoice/generate.server";
import { kositAvailable } from "../app/lib/einvoice/kosit.server";

const load = (f: string) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8"));
const order: ShopifyOrderPayload = load("order-b2b-de.json");
const seller = load("seller.json");
const meta = { number: "RE-2026-0001", issueDate: "2026-12-15" };

describe("B2B-Erkennung", () => {
  it("erkennt Firma + USt-IdNr. und Pflicht", () => {
    const r = detectB2B(order);
    expect(r).toMatchObject({ isB2B: true, eInvoiceRequired: true, vatId: "DE123456789" });
  });
  it("B2C ohne Firma ist keine E-Rechnung", () => {
    const r = detectB2B({ ...order, billing_address: { ...order.billing_address, company: "" }, note_attributes: [] });
    expect(r.isB2B).toBe(false);
  });
  it("Kleinbetrag bis 250 € ist freiwillig", () => {
    expect(detectB2B({ ...order, total_price: "120.00" }).eInvoiceRequired).toBe(false);
  });
  it("Auslandskunde ist keine deutsche Pflicht", () => {
    const r = detectB2B({ ...order, billing_address: { ...order.billing_address, country_code: "AT" } });
    expect(r).toMatchObject({ isB2B: true, eInvoiceRequired: false });
  });
});

describe("E-Rechnung", () => {
  const cases: [string, ShopifyOrderPayload, object][] = [
    ["bezahlt, 19 % + 7 %, Rabatt, Versand", order, seller],
    ["offen, Überweisung", { ...order, financial_status: "pending" }, seller],
    ["Kleinunternehmer", order, { ...seller, vatId: null, taxNumber: "143/123/12345", kleinunternehmer: true }],
    ["innergemeinschaftlich (AT, 0 %)", {
      ...order,
      billing_address: { ...order.billing_address, country_code: "AT", zip: "1010", city: "Wien" },
      note_attributes: [{ name: "VAT ID", value: "ATU12345678" }],
      taxes_included: false,
      line_items: order.line_items.map((l) => ({ ...l, tax_lines: [{ rate: 0, price: "0.00" }] })),
      shipping_lines: [{ title: "DHL", price: "9.90", tax_lines: [{ rate: 0, price: "0.00" }] }],
    }, seller],
  ];
  it.each(cases)("%s ist KoSIT-gültig", async (_n, o, s) => {
    const res = await generateEInvoice(o, s as never, detectB2B(o), meta);
    expect(res.xrechnungXml).toContain("xrechnung_3.0");
    expect(Buffer.from(res.zugferdPdf.slice(0, 5)).toString()).toBe("%PDF-");
    if (kositAvailable()) expect(res.validation, res.validation.messages.join("\n")).toMatchObject({ status: "valid" });
  }, 120_000);
});
