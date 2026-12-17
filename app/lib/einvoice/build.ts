// Wandelt eine Shopify-Bestellung in das interne Rechnungsformat von
// @e-invoice-eu/core (UBL-nahes JSON) um. Daraus entstehen XRechnung und ZUGFeRD.
import type { Invoice } from "@e-invoice-eu/core";
import { EU_COUNTRIES, type B2BResult, type ShopifyOrderPayload } from "../b2b";

export type SellerSettings = {
  name: string;
  street: string;
  zip: string;
  city: string;
  country: string; // ISO, z. B. "DE"
  vatId?: string | null; // USt-IdNr.
  taxNumber?: string | null; // Steuernummer (falls keine USt-IdNr.)
  email: string;
  phone: string;
  contactName: string;
  iban?: string | null;
  bic?: string | null;
  kleinunternehmer?: boolean;
};

export type InvoiceMeta = { number: string; issueDate: string };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const amt = (n: number) => r2(n).toFixed(2);

type Line = {
  name: string;
  sku?: string | null;
  qty: number;
  unitNet: number;
  base: number;
  allowance: number;
  net: number;
  cat: string;
  percent: number;
  exemption?: { code?: string; reason: string };
};

const KLEINUNTERNEHMER =
  "Kein Ausweis von Umsatzsteuer, da Kleinunternehmer gemäß § 19 UStG";

function taxCategory(
  rate: number,
  seller: SellerSettings,
  b2b: B2BResult,
): Pick<Line, "cat" | "percent" | "exemption"> {
  if (seller.kleinunternehmer)
    return { cat: "E", percent: 0, exemption: { reason: KLEINUNTERNEHMER } };
  if (rate > 0) return { cat: "S", percent: r2(rate * 100) };
  const c = b2b.buyerCountry;
  if (c && c !== seller.country && EU_COUNTRIES.includes(c) && b2b.vatId)
    return {
      cat: "K",
      percent: 0,
      exemption: {
        code: "VATEX-EU-IC",
        reason: "Steuerfreie innergemeinschaftliche Lieferung",
      },
    };
  if (c && !EU_COUNTRIES.includes(c))
    return {
      cat: "G",
      percent: 0,
      exemption: { code: "VATEX-EU-G", reason: "Steuerfreie Ausfuhrlieferung" },
    };
  return { cat: "Z", percent: 0 };
}

export function computeLines(
  order: ShopifyOrderPayload,
  seller: SellerSettings,
  b2b: B2BResult,
): Line[] {
  const raw = [
    ...order.line_items.map((li) => ({
      name: li.title,
      sku: li.sku,
      qty: li.quantity,
      price: Number(li.price),
      rate: (li.tax_lines ?? []).reduce((s, t) => s + Number(t.rate), 0),
      discount: (li.discount_allocations ?? []).reduce(
        (s, d) => s + Number(d.amount),
        0,
      ),
    })),
    ...(order.shipping_lines ?? [])
      .filter((s) => Number(s.price) > 0)
      .map((s) => ({
        name: `Versand: ${s.title}`,
        sku: null,
        qty: 1,
        price: Number(s.price),
        rate: (s.tax_lines ?? []).reduce((a, t) => a + Number(t.rate), 0),
        discount: (s.discount_allocations ?? []).reduce(
          (a, d) => a + Number(d.amount),
          0,
        ),
      })),
  ];

  return raw
    .filter((l) => l.qty > 0)
    .map((l) => {
      const divisor = order.taxes_included ? 1 + l.rate : 1;
      const unitNet = r2(l.price / divisor);
      const base = r2(unitNet * l.qty);
      const allowance = r2(l.discount / divisor);
      return {
        name: l.name,
        sku: l.sku,
        qty: l.qty,
        unitNet,
        base,
        allowance,
        net: r2(base - allowance),
        ...taxCategory(l.rate, seller, b2b),
      };
    });
}

const taxCat = (l: Pick<Line, "cat" | "percent">) => ({
  "cbc:ID": l.cat,
  "cbc:Percent": String(l.percent),
  "cac:TaxScheme": { "cbc:ID": "VAT" },
});

export function buildInvoice(
  order: ShopifyOrderPayload,
  seller: SellerSettings,
  b2b: B2BResult,
  meta: InvoiceMeta,
): { invoice: Invoice; totals: { net: number; tax: number; gross: number } } {
  const cur = order.currency;
  const lines = computeLines(order, seller, b2b);
  if (!lines.length) throw new Error("Bestellung hat keine Positionen");

  // Steuer je Kategorie und Satz (EN 16931 BR-CO-17: Betrag = Basis × Satz)
  const groups = new Map<string, { l: Line; taxable: number }>();
  for (const l of lines) {
    const key = `${l.cat}|${l.percent}`;
    const g = groups.get(key) ?? { l, taxable: 0 };
    g.taxable = r2(g.taxable + l.net);
    groups.set(key, g);
  }
  const subtotals = [...groups.values()].map((g) => ({
    ...g,
    tax: r2((g.taxable * g.l.percent) / 100),
  }));
  const net = r2(lines.reduce((s, l) => s + l.net, 0));
  const tax = r2(subtotals.reduce((s, g) => s + g.tax, 0));
  const gross = r2(net + tax);
  const paid = ["paid", "partially_refunded"].includes(order.financial_status ?? "");
  const prepaid = paid ? gross : 0;

  const addr = order.billing_address ?? order.shipping_address ?? {};
  const ship = order.shipping_address ?? addr;
  const buyerName = b2b.companyName || addr.name || "Unbekannt";
  const buyerEmail = order.email || order.customer?.email || seller.email;
  const due = new Date(meta.issueDate);
  due.setDate(due.getDate() + 14);
  const dueDate = due.toISOString().slice(0, 10);
  const gateways = order.payment_gateway_names?.join(", ") || order.gateway || "Shopify";

  const notes = [`Bestellung ${order.name}`];
  for (const g of subtotals)
    if (g.l.exemption && !g.l.exemption.code) notes.push(g.l.exemption.reason);

  const sellerTax = [
    ...(seller.vatId
      ? [{ "cbc:CompanyID": seller.vatId, "cac:TaxScheme": { "cbc:ID": "VAT" } }]
      : []),
    ...(seller.taxNumber
      ? [{ "cbc:CompanyID": seller.taxNumber, "cac:TaxScheme": { "cbc:ID": "FC" } }]
      : []),
  ];

  const invoice = {
    "ubl:Invoice": {
      "cbc:CustomizationID":
        "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0",
      "cbc:ProfileID": "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0",
      "cbc:ID": meta.number,
      "cbc:IssueDate": meta.issueDate,
      ...(paid ? {} : { "cbc:DueDate": dueDate }),
      "cbc:InvoiceTypeCode": "380",
      "cbc:Note": notes,
      "cbc:DocumentCurrencyCode": cur,
      "cbc:BuyerReference": order.name,
      "cac:OrderReference": { "cbc:ID": order.name },
      "cac:AccountingSupplierParty": {
        "cac:Party": {
          "cbc:EndpointID": seller.email,
          "cbc:EndpointID@schemeID": "EM",
          // BR-CO-26: ohne USt-IdNr. braucht es eine Verkäuferkennung (BT-29)
          ...(!seller.vatId && seller.taxNumber
            ? { "cac:PartyIdentification": [{ "cbc:ID": seller.taxNumber }] }
            : {}),
          "cac:PartyName": { "cbc:Name": seller.name },
          "cac:PostalAddress": {
            "cbc:StreetName": seller.street,
            "cbc:CityName": seller.city,
            "cbc:PostalZone": seller.zip,
            "cac:Country": { "cbc:IdentificationCode": seller.country },
          },
          ...(sellerTax.length ? { "cac:PartyTaxScheme": sellerTax } : {}),
          "cac:PartyLegalEntity": { "cbc:RegistrationName": seller.name },
          "cac:Contact": {
            "cbc:Name": seller.contactName,
            "cbc:Telephone": seller.phone,
            "cbc:ElectronicMail": seller.email,
          },
        },
      },
      "cac:AccountingCustomerParty": {
        "cac:Party": {
          "cbc:EndpointID": buyerEmail,
          "cbc:EndpointID@schemeID": "EM",
          "cac:PartyName": { "cbc:Name": buyerName },
          "cac:PostalAddress": {
            "cbc:StreetName": addr.address1 || "-",
            ...(addr.address2 ? { "cbc:AdditionalStreetName": addr.address2 } : {}),
            "cbc:CityName": addr.city || "-",
            "cbc:PostalZone": addr.zip || "-",
            "cac:Country": {
              "cbc:IdentificationCode": b2b.buyerCountry || seller.country,
            },
          },
          ...(b2b.vatId
            ? {
                "cac:PartyTaxScheme": {
                  "cbc:CompanyID": b2b.vatId,
                  "cac:TaxScheme": { "cbc:ID": "VAT" },
                },
              }
            : {}),
          "cac:PartyLegalEntity": { "cbc:RegistrationName": buyerName },
        },
      },
      "cac:Delivery": {
        "cbc:ActualDeliveryDate": order.created_at.slice(0, 10),
        "cac:DeliveryLocation": {
          "cac:Address": {
            "cbc:CityName": ship.city || addr.city || "-",
            "cbc:PostalZone": ship.zip || addr.zip || "-",
            "cac:Country": {
              "cbc:IdentificationCode": (
                ship.country_code || b2b.buyerCountry || seller.country
              ).toUpperCase(),
            },
          },
        },
      },
      "cac:PaymentMeans": [
        seller.iban && !paid
          ? {
              "cbc:PaymentMeansCode": "58",
              "cac:PayeeFinancialAccount": {
                "cbc:ID": seller.iban.replace(/\s/g, ""),
                "cbc:Name": seller.name,
                ...(seller.bic
                  ? { "cac:FinancialInstitutionBranch": { "cbc:ID": seller.bic } }
                  : {}),
              },
            }
          : {
              "cbc:PaymentMeansCode": "ZZZ",
              "cbc:PaymentMeansCode@name": `Zahlung über ${gateways}`,
            },
      ],
      "cac:PaymentTerms": {
        "cbc:Note": paid
          ? `Bereits bezahlt über ${gateways}.`
          : `Zahlbar ohne Abzug bis ${dueDate}.`,
      },
      "cac:TaxTotal": [
        {
          "cbc:TaxAmount": amt(tax),
          "cbc:TaxAmount@currencyID": cur,
          "cac:TaxSubtotal": subtotals.map((g) => ({
            "cbc:TaxableAmount": amt(g.taxable),
            "cbc:TaxableAmount@currencyID": cur,
            "cbc:TaxAmount": amt(g.tax),
            "cbc:TaxAmount@currencyID": cur,
            "cac:TaxCategory": {
              ...taxCat(g.l),
              ...(g.l.exemption?.code
                ? { "cbc:TaxExemptionReasonCode": g.l.exemption.code }
                : {}),
              ...(g.l.exemption
                ? { "cbc:TaxExemptionReason": g.l.exemption.reason }
                : {}),
              "cac:TaxScheme": { "cbc:ID": "VAT" },
            },
          })),
        },
      ],
      "cac:LegalMonetaryTotal": {
        "cbc:LineExtensionAmount": amt(net),
        "cbc:LineExtensionAmount@currencyID": cur,
        "cbc:TaxExclusiveAmount": amt(net),
        "cbc:TaxExclusiveAmount@currencyID": cur,
        "cbc:TaxInclusiveAmount": amt(gross),
        "cbc:TaxInclusiveAmount@currencyID": cur,
        ...(prepaid
          ? {
              "cbc:PrepaidAmount": amt(prepaid),
              "cbc:PrepaidAmount@currencyID": cur,
            }
          : {}),
        "cbc:PayableAmount": amt(gross - prepaid),
        "cbc:PayableAmount@currencyID": cur,
      },
      "cac:InvoiceLine": lines.map((l, i) => ({
        "cbc:ID": String(i + 1),
        "cbc:InvoicedQuantity": String(l.qty),
        "cbc:InvoicedQuantity@unitCode": "H87",
        "cbc:LineExtensionAmount": amt(l.net),
        "cbc:LineExtensionAmount@currencyID": cur,
        ...(l.allowance > 0
          ? {
              "cac:AllowanceCharge": [
                {
                  "cbc:ChargeIndicator": "false",
                  "cbc:AllowanceChargeReasonCode": "95",
                  "cbc:AllowanceChargeReason": "Rabatt",
                  "cbc:Amount": amt(l.allowance),
                  "cbc:Amount@currencyID": cur,
                },
              ],
            }
          : {}),
        "cac:Item": {
          "cbc:Name": l.name,
          ...(l.sku ? { "cac:SellersItemIdentification": { "cbc:ID": l.sku } } : {}),
          "cac:ClassifiedTaxCategory": taxCat(l),
        },
        "cac:Price": {
          "cbc:PriceAmount": amt(l.unitNet),
          "cbc:PriceAmount@currencyID": cur,
        },
      })),
    },
  } as unknown as Invoice;

  return { invoice, totals: { net, tax, gross } };
}
