// B2B-Erkennung für Shopify-Bestellungen (reine Logik, ohne Shopify-Abhängigkeit).
//
// Rechtslage (Stand 12/2026, §14 UStG): E-Rechnungspflicht gilt für Rechnungen
// zwischen inländischen Unternehmern. Ausgenommen sind B2C und
// Kleinbetragsrechnungen bis 250 € brutto (§33 UStDV).

export type OrderAddress = {
  company?: string | null;
  name?: string | null;
  address1?: string | null;
  address2?: string | null;
  zip?: string | null;
  city?: string | null;
  country_code?: string | null;
};

export type ShopifyOrderPayload = {
  id: number | string;
  admin_graphql_api_id?: string;
  name: string; // z. B. "#1001"
  email?: string | null;
  created_at: string;
  currency: string;
  taxes_included: boolean;
  total_price: string;
  financial_status?: string | null;
  gateway?: string | null;
  payment_gateway_names?: string[];
  billing_address?: OrderAddress | null;
  shipping_address?: OrderAddress | null;
  company?: { id?: number | string; location_id?: number | string } | null;
  note_attributes?: { name: string; value: string }[];
  customer?: { tax_exemptions?: string[]; email?: string | null } | null;
  line_items: {
    id: number | string;
    title: string;
    sku?: string | null;
    quantity: number;
    price: string; // Stückpreis (brutto wenn taxes_included)
    tax_lines?: { rate: number; price: string; title?: string }[];
    discount_allocations?: { amount: string }[];
  }[];
  shipping_lines?: {
    title: string;
    price: string;
    tax_lines?: { rate: number; price: string }[];
    discount_allocations?: { amount: string }[];
  }[];
};

export const EU_COUNTRIES = [
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR",
  "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO",
  "SE", "SI", "SK",
];

const VAT_ATTR = /(ust|vat|tax|steuer)[-_ ]?(id|nr|number|nummer)?/i;
// Grobe Formatprüfung (Länderpräfix + 2–12 Zeichen). Eine echte Prüfung per
// EU-VIES ist kostenlos, aber extern und kommt erst nach dem Prototyp.
const VAT_FORMAT = /^(?:[A-Z]{2}|EL)[A-Z0-9+*]{2,12}$/;

export function normalizeVatId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.replace(/[\s.\-]/g, "").toUpperCase();
  return VAT_FORMAT.test(v) ? v : null;
}

export type B2BResult = {
  isB2B: boolean;
  /** true = gesetzliche E-Rechnungspflicht (inländisches B2B über 250 € brutto) */
  eInvoiceRequired: boolean;
  vatId: string | null;
  companyName: string | null;
  buyerCountry: string | null;
  reasons: string[];
};

export function detectB2B(
  order: ShopifyOrderPayload,
  sellerCountry = "DE",
): B2BResult {
  const reasons: string[] = [];
  const addr = order.billing_address ?? order.shipping_address ?? null;

  const vatAttr = order.note_attributes?.find((a) => VAT_ATTR.test(a.name));
  const vatId = normalizeVatId(vatAttr?.value);
  const companyName = addr?.company?.trim() || null;
  const buyerCountry = addr?.country_code?.toUpperCase() || null;

  if (order.company) reasons.push("Shopify-B2B-Firmenkunde");
  if (vatId) reasons.push(`USt-IdNr. ${vatId}`);
  else if (vatAttr?.value)
    reasons.push(`USt-IdNr. „${vatAttr.value}“ hat ungültiges Format`);
  if (companyName) reasons.push(`Firmenname „${companyName}“`);
  if (order.customer?.tax_exemptions?.length)
    reasons.push("Kunde hat Steuerbefreiung hinterlegt");

  const isB2B = Boolean(
    order.company || vatId || companyName || order.customer?.tax_exemptions?.length,
  );

  let eInvoiceRequired = false;
  if (isB2B) {
    const gross = Number(order.total_price);
    if (buyerCountry && buyerCountry !== sellerCountry) {
      reasons.push(
        `Käufer in ${buyerCountry}: keine deutsche E-Rechnungspflicht, E-Rechnung freiwillig`,
      );
    } else if (gross <= 250) {
      reasons.push("Kleinbetrag bis 250 € brutto: E-Rechnung freiwillig");
    } else {
      eInvoiceRequired = true;
      reasons.push("Inländisches B2B über 250 €: E-Rechnung Pflicht");
    }
  } else {
    reasons.push("Privatkunde (B2C): keine E-Rechnung nötig");
  }

  return { isB2B, eInvoiceRequired, vatId, companyName, buyerCountry, reasons };
}
