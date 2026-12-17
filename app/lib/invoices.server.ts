// Ablauf je Bestellung: B2B erkennen → E-Rechnung erzeugen → KoSIT prüfen → speichern → optional senden.
import nodemailer from "nodemailer";
import { createHash } from "node:crypto";
import { planLimit } from "./plans";
import prisma from "../db.server";
import { detectB2B, type ShopifyOrderPayload } from "./b2b";
import { generateEInvoice } from "./einvoice/generate.server";
import type { SellerSettings } from "./einvoice/build";

export async function processOrder(
  shop: string,
  order: ShopifyOrderPayload,
  opts: { demo?: boolean } = {},
) {
  const orderId = String(order.id);
  const existing = await prisma.invoice.findUnique({ where: { shop_orderId: { shop, orderId } } });
  if (existing && existing.status === "valid") return existing; // Webhooks kommen ggf. doppelt

  const settings = await prisma.shopSettings.findUnique({ where: { shop } });
  const b2b = detectB2B(order, settings?.country ?? "DE");
  const addr = order.billing_address ?? order.shipping_address;
  const base = {
    shop,
    orderId,
    orderName: order.name,
    isB2B: b2b.isB2B,
    eInvoiceRequired: b2b.eInvoiceRequired,
    reasons: JSON.stringify(b2b.reasons),
    buyerName: b2b.companyName || addr?.name || null,
    buyerEmail: order.email ?? order.customer?.email ?? null,
    gross: Number(order.total_price),
  };
  const save = (data: Partial<typeof base> & Record<string, unknown>) =>
    prisma.invoice.upsert({
      where: { shop_orderId: { shop, orderId } },
      create: { ...base, ...data } as never,
      update: { ...base, ...data } as never,
    });

  if (!b2b.isB2B) return save({ status: "b2c" });
  if (!settings) return save({ status: "missing_settings" });

  // § 14 Abs. 4 UStG: ohne vollständige Käuferangaben wird keine Rechnung erzeugt.
  const missing = [
    !(b2b.companyName || addr?.name) && "Name/Firma des Käufers",
    !addr?.address1 && "Straße des Käufers",
    !addr?.zip && "PLZ des Käufers",
    !addr?.city && "Ort des Käufers",
    !b2b.buyerCountry && "Land des Käufers",
  ].filter(Boolean) as string[];
  if (missing.length)
    return save({ status: "missing_data", messages: JSON.stringify(missing.map((m) => `${m} fehlt`)) });

  // Fortlaufende Rechnungsnummer (§14 UStG); bei Wiederholung alte Nummer behalten
  // Abo-Kontingent (nur echte, gültige E-Rechnungen im laufenden Monat)
  if (!opts.demo && !existing?.number) {
    const plan = await prisma.shopPlan.findUnique({ where: { shop } });
    const start = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const used = await prisma.invoice.count({
      where: { shop, status: "valid", createdAt: { gte: start }, NOT: { number: { startsWith: "DEMO-" } } },
    });
    if (used >= planLimit(plan?.plan)) return save({ status: "limit" });
  }

  // Demo-Rechnungen dürfen die lückenlose Nummernfolge nicht verbrauchen.
  let number = existing?.number ?? (opts.demo ? `DEMO-${Date.now()}` : undefined);
  if (!number) {
    const s = await prisma.shopSettings.update({
      where: { shop },
      data: { nextNumber: { increment: 1 } },
    });
    number = `${s.invoicePrefix}${new Date().getFullYear()}-${String(s.nextNumber - 1).padStart(5, "0")}`;
  }

  try {
    const seller: SellerSettings = settings;
    const res = await generateEInvoice(order, seller, b2b, {
      number,
      issueDate: new Date().toISOString().slice(0, 10),
    });
    const inv = await save({
      number,
      status: res.validation.status,
      messages: JSON.stringify(res.validation.messages),
      xml: res.xrechnungXml,
      pdf: Buffer.from(res.zugferdPdf),
      hash: createHash("sha256").update(res.xrechnungXml).update(res.zugferdPdf).digest("hex"),
    });
    if (settings.autoSend && !opts.demo && res.validation.status === "valid") await sendInvoice(inv.id);
    return inv;
  } catch (e) {
    return save({ number, status: "error", messages: JSON.stringify([String(e)]) });
  }
}

// Versand per SMTP. Im Prototyp: lokaler Mailpit (smtp://localhost:1025), 0 €.
export async function sendInvoice(id: string) {
  const inv = await prisma.invoice.findUniqueOrThrow({ where: { id } });
  const settings = await prisma.shopSettings.findUniqueOrThrow({ where: { shop: inv.shop } });
  if (!inv.buyerEmail || !inv.pdf || !inv.xml) throw new Error("Keine E-Mail oder Rechnung vorhanden");
  const transport = nodemailer.createTransport(process.env.SMTP_URL || "smtp://localhost:1025");
  await transport.sendMail({
    from: `${settings.name} <${settings.email}>`,
    to: inv.buyerEmail,
    subject: `Rechnung ${inv.number} zu Bestellung ${inv.orderName}`,
    text: `Guten Tag,\n\nanbei erhalten Sie die E-Rechnung ${inv.number} als ZUGFeRD-PDF und XRechnung.\n\nMit freundlichen Grüßen\n${settings.name}`,
    attachments: [
      { filename: `${inv.number}.pdf`, content: Buffer.from(inv.pdf) },
      { filename: `${inv.number}-xrechnung.xml`, content: inv.xml },
    ],
  });
  return prisma.invoice.update({ where: { id }, data: { sentAt: new Date() } });
}
