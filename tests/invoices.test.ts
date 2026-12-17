import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import prisma from "../app/db.server";
import { processOrder } from "../app/lib/invoices.server";

const shop = "vitest-shop.myshopify.com";
const order = JSON.parse(readFileSync(new URL("./fixtures/order-b2b-de.json", import.meta.url), "utf8"));
const seller = JSON.parse(readFileSync(new URL("./fixtures/seller.json", import.meta.url), "utf8"));
const clean = () => Promise.all([
  prisma.invoice.deleteMany({ where: { shop } }),
  prisma.shopSettings.deleteMany({ where: { shop } }),
  prisma.shopPlan.deleteMany({ where: { shop } }),
]);

beforeAll(clean);
afterAll(clean);

describe("Ablauf je Bestellung", () => {
  it("ohne Firmendaten: keine Rechnung", async () => {
    expect((await processOrder(shop, { ...order, id: "a1" })).status).toBe("missing_settings");
  });
  it("Rechnung mit lückenloser Nummer, Wiederholung behält Nummer", async () => {
    await prisma.shopSettings.create({ data: { shop, ...seller } });
    const a = await processOrder(shop, { ...order, id: "a2" });
    const b = await processOrder(shop, { ...order, id: "a3" });
    expect([a.number, b.number]).toEqual([`RE-${new Date().getFullYear()}-00001`, `RE-${new Date().getFullYear()}-00002`]);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await processOrder(shop, { ...order, id: "a2" })).number).toBe(a.number);
  }, 120_000);
  it("Demo verbraucht keine Nummer", async () => {
    const d = await processOrder(shop, { ...order, id: "demo1" }, { demo: true });
    expect(d.number).toMatch(/^DEMO-/);
    const c = await processOrder(shop, { ...order, id: "a4" });
    expect(c.number).toBe(`RE-${new Date().getFullYear()}-00003`);
  }, 120_000);
  it("fehlende Käuferadresse blockiert", async () => {
    const r = await processOrder(shop, { ...order, id: "a5", billing_address: { ...order.billing_address, zip: "" } });
    expect(r.status).toBe("missing_data");
    expect(r.number).toBeNull();
  });
  it("B2C wird nur erfasst", async () => {
    const r = await processOrder(shop, { ...order, id: "a6", billing_address: { ...order.billing_address, company: "" }, note_attributes: [] });
    expect(r.status).toBe("b2c");
  });
  it("Kontingent Free (20) wird durchgesetzt", async () => {
    await prisma.shopPlan.create({ data: { shop, plan: "Free" } });
    await prisma.invoice.updateMany({ where: { shop }, data: {} });
    for (let i = 0; i < 17; i++)
      await prisma.invoice.create({ data: { shop, orderId: `x${i}`, orderName: "#x", number: `RE-X-${i}`, isB2B: true, eInvoiceRequired: true, reasons: "[]", status: "valid" } });
    expect((await processOrder(shop, { ...order, id: "a7" })).status).toBe("limit");
  });
});
