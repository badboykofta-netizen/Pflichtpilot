// Lesbare PDF-Ansicht der Rechnung. Wird danach von @e-invoice-eu/core zu
// PDF/A-3 mit eingebetteter XML (ZUGFeRD/Factur-X) umgewandelt.
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import type { SellerSettings } from "./build";
import type { B2BResult, ShopifyOrderPayload } from "../b2b";
import { computeLines } from "./build";

const eur = (n: number, cur: string) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: cur }).format(n);

export async function renderInvoicePdf(
  order: ShopifyOrderPayload,
  seller: SellerSettings,
  b2b: B2BResult,
  meta: { number: string; issueDate: string },
  totals: { net: number; tax: number; gross: number },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let y = 800;
  const text = (s: string, x: number, opts: { b?: boolean; size?: number } = {}) =>
    page.drawText(s, { x, y, size: opts.size ?? 10, font: opts.b ? bold : font, color: rgb(0, 0, 0) });

  text(`${seller.name} · ${seller.street} · ${seller.zip} ${seller.city}`, 50, { size: 8 });
  y -= 30;
  const addr = order.billing_address ?? order.shipping_address ?? {};
  for (const l of [b2b.companyName, addr.name, addr.address1, `${addr.zip ?? ""} ${addr.city ?? ""}`, b2b.buyerCountry])
    if (l && l.trim()) { text(l, 50); y -= 13; }
  if (b2b.vatId) { text(`USt-IdNr.: ${b2b.vatId}`, 50); y -= 13; }

  y -= 20;
  text(`Rechnung ${meta.number}`, 50, { b: true, size: 16 });
  y -= 18;
  text(`Datum: ${meta.issueDate} · Bestellung ${order.name}`, 50);
  y -= 30;
  text("Pos", 50, { b: true }); text("Artikel", 80, { b: true }); text("Menge", 330, { b: true });
  text("Einzel netto", 380, { b: true }); text("Gesamt netto", 480, { b: true });
  y -= 16;
  computeLines(order, seller, b2b).forEach((l, i) => {
    text(String(i + 1), 50);
    text(l.name.slice(0, 45), 80);
    text(String(l.qty), 330);
    text(eur(l.unitNet, order.currency), 380);
    text(eur(l.net, order.currency), 480);
    y -= 14;
    if (l.allowance > 0) { text(`Rabatt -${eur(l.allowance, order.currency)}`, 80, { size: 8 }); y -= 12; }
  });
  y -= 10;
  for (const [k, v, b] of [["Netto", totals.net, false], ["Umsatzsteuer", totals.tax, false], ["Gesamt", totals.gross, true]] as const) {
    text(k, 380, { b }); text(eur(v, order.currency), 480, { b }); y -= 14;
  }
  y -= 20;
  if (seller.kleinunternehmer) { text("Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG", 50, { size: 8 }); y -= 12; }
  text(`USt-IdNr. ${seller.vatId ?? "-"} · Steuernr. ${seller.taxNumber ?? "-"} · ${seller.email} · ${seller.phone}`, 50, { size: 8 });
  y -= 12;
  if (seller.iban) text(`IBAN ${seller.iban}${seller.bic ? ` · BIC ${seller.bic}` : ""}`, 50, { size: 8 });
  y = 40;
  text("E-Rechnung (ZUGFeRD/XRechnung) erstellt mit Pflichtpilot", 50, { size: 7 });

  doc.setTitle(`Rechnung ${meta.number}`);
  doc.setAuthor(seller.name);
  return doc.save();
}
