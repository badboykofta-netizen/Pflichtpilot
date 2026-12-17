import { InvoiceService } from "@e-invoice-eu/core";
import type { B2BResult, ShopifyOrderPayload } from "../b2b";
import { buildInvoice, type InvoiceMeta, type SellerSettings } from "./build";
import { renderInvoicePdf } from "./pdf";
import { validateXml, type ValidationResult } from "./kosit.server";

const quiet = { log() {}, warn() {}, error: console.error };

export type GeneratedInvoice = {
  xrechnungXml: string; // XRechnung UBL
  zugferdPdf: Uint8Array; // ZUGFeRD/Factur-X (Profil XRECHNUNG), PDF/A-3
  totals: { net: number; tax: number; gross: number };
  validation: ValidationResult;
};

export async function generateEInvoice(
  order: ShopifyOrderPayload,
  seller: SellerSettings,
  b2b: B2BResult,
  meta: InvoiceMeta,
): Promise<GeneratedInvoice> {
  const { invoice, totals } = buildInvoice(order, seller, b2b, meta);
  const service = new InvoiceService(quiet);

  const xrechnungXml = (await service.generate(invoice, {
    format: "XRECHNUNG-UBL",
    lang: "de-de",
  })) as string;

  const pdf = await renderInvoicePdf(order, seller, b2b, meta, totals);
  const zugferdPdf = (await service.generate(invoice, {
    format: "Factur-X-XRechnung",
    lang: "de-de",
    pdf: { buffer: pdf, filename: `${meta.number}.pdf`, mimetype: "application/pdf" },
    customMetadata: { creator: "Pflichtpilot", producer: "Pflichtpilot" },
  })) as Uint8Array;

  // Validiert werden beide Syntaxen: UBL direkt, CII = XML im ZUGFeRD-PDF.
  const ciiXml = (await service.generate(invoice, {
    format: "XRECHNUNG-CII",
    lang: "de-de",
  })) as string;
  const [ubl, cii] = await Promise.all([validateXml(xrechnungXml), validateXml(ciiXml)]);
  const validation: ValidationResult = {
    status:
      ubl.status === "invalid" || cii.status === "invalid"
        ? "invalid"
        : ubl.status === "skipped"
          ? "skipped"
          : "valid",
    messages: [...ubl.messages.map((m) => `UBL: ${m}`), ...cii.messages.map((m) => `CII: ${m}`)],
  };

  return { xrechnungXml, zugferdPdf, totals, validation };
}
