import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { readFileSync } from "node:fs";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { normalizeVatId } from "../lib/b2b";
import { processOrder } from "../lib/invoices.server";

const FIELDS = [
  ["name", "Firmenname", true],
  ["street", "Straße und Hausnummer", true],
  ["zip", "PLZ", true],
  ["city", "Ort", true],
  ["vatId", "USt-IdNr. (z. B. DE123456789)", false],
  ["taxNumber", "Steuernummer (falls keine USt-IdNr.)", false],
  ["email", "Rechnungs-E-Mail", true],
  ["phone", "Telefon", true],
  ["contactName", "Ansprechpartner", true],
  ["iban", "IBAN (für Überweisung bei offenen Rechnungen)", false],
  ["bic", "BIC", false],
  ["invoicePrefix", "Präfix Rechnungsnummer", false],
] as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return prisma.shopSettings.findUnique({ where: { shop: session.shop } });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();

  if (form.get("intent") === "demo") {
    // Demo-Bestellung (B2B, 19 % + 7 %, Rabatt) durchspielen, ohne echten Kunden
    const order = JSON.parse(readFileSync("tests/fixtures/order-b2b-de.json", "utf8"));
    order.id = `demo-${Date.now()}`;
    order.name = `#DEMO-${String(Date.now()).slice(-4)}`;
    const inv = await processOrder(shop, order, { demo: true });
    return { demo: inv.status };
  }

  const get = (k: string) => String(form.get(k) ?? "").trim();
  const errors: string[] = [];
  for (const [k, label, req] of FIELDS) if (req && !get(k)) errors.push(`${label} fehlt`);
  const vatId = get("vatId") ? normalizeVatId(get("vatId")) : null;
  if (get("vatId") && !vatId) errors.push("USt-IdNr. hat ein ungültiges Format");
  if (!vatId && !get("taxNumber")) errors.push("USt-IdNr. oder Steuernummer ist Pflicht");
  if (errors.length) return { errors };

  const data = {
    name: get("name"), street: get("street"), zip: get("zip"), city: get("city"),
    vatId, taxNumber: get("taxNumber") || null, email: get("email"), phone: get("phone"),
    contactName: get("contactName"), iban: get("iban") || null, bic: get("bic") || null,
    invoicePrefix: get("invoicePrefix") || "RE-",
    kleinunternehmer: form.get("kleinunternehmer") === "on",
    autoSend: form.get("autoSend") === "on",
  };
  await prisma.shopSettings.upsert({ where: { shop }, create: { shop, ...data }, update: data });
  return { saved: true };
};

export default function Settings() {
  const s = useLoaderData<typeof loader>();
  const res = useActionData<typeof action>() as
    | { errors?: string[]; saved?: boolean; demo?: string }
    | undefined;
  const busy = useNavigation().state !== "idle";

  return (
    <s-page heading="Einstellungen E-Rechnung">
      {res?.errors && (
        <s-banner tone="critical" heading="Bitte prüfen">
          {res.errors.join(" · ")}
        </s-banner>
      )}
      {res?.saved && <s-banner tone="success">Gespeichert.</s-banner>}
      {res?.demo && (
        <s-banner tone={res.demo === "valid" ? "success" : "warning"}>
          Demo-Rechnung erstellt, Prüfergebnis: {res.demo}. Siehe „Rechnungen“.
        </s-banner>
      )}
      <s-section heading="Ihre Firmendaten (Pflichtangaben auf jeder Rechnung)">
        <Form method="post">
          <s-stack direction="block" gap="base">
            {FIELDS.map(([k, label, req]) => (
              <s-text-field
                key={k}
                name={k}
                label={label}
                required={req}
                defaultValue={(s?.[k] as string | null | undefined) ?? (k === "invoicePrefix" ? "RE-" : "")}
              />
            ))}
            <s-checkbox name="kleinunternehmer" label="Kleinunternehmer nach § 19 UStG (keine Umsatzsteuer)" defaultChecked={s?.kleinunternehmer} />
            <s-checkbox name="autoSend" label="Gültige E-Rechnungen automatisch an den Kunden senden" defaultChecked={s?.autoSend} />
            <s-button type="submit" variant="primary" loading={busy}>Speichern</s-button>
          </s-stack>
        </Form>
      </s-section>
      <s-section slot="aside" heading="Ausprobieren">
        <s-paragraph>Spielt eine Beispiel-Firmenbestellung durch und erzeugt eine geprüfte E-Rechnung.</s-paragraph>
        <Form method="post">
          <input type="hidden" name="intent" value="demo" />
          <s-button type="submit" disabled={!s} loading={busy}>Demo-Rechnung erzeugen</s-button>
        </Form>
      </s-section>
    </s-page>
  );
}
