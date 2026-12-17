import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { PAID_PLANS, PLANS, type PlanName } from "../lib/plans";

// Testabrechnung, solange nicht ausdrücklich live geschaltet (Dev-Store: immer 0 €).
const isTest = process.env.BILLING_LIVE !== "true";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { billing, session } = await authenticate.admin(request);
  const { appSubscriptions } = await billing.check({ plans: [...PAID_PLANS], isTest });
  const plan = (appSubscriptions[0]?.name as PlanName) ?? "Free";
  await prisma.shopPlan.upsert({ where: { shop: session.shop }, create: { shop: session.shop, plan }, update: { plan } });
  return { plan, subscriptionId: appSubscriptions[0]?.id ?? null };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { billing, session } = await authenticate.admin(request);
  const f = await request.formData();
  const plan = String(f.get("plan"));
  if (plan === "Free") {
    const id = String(f.get("subscriptionId") || "");
    if (id) await billing.cancel({ subscriptionId: id, isTest, prorate: true });
    await prisma.shopPlan.upsert({ where: { shop: session.shop }, create: { shop: session.shop }, update: { plan: "Free" } });
    return null;
  }
  if (!PAID_PLANS.includes(plan as never)) throw new Response("Unbekannter Plan", { status: 400 });
  // Leitet zur Shopify-Bestätigungsseite weiter; Shopify berechnet und zahlt aus.
  return billing.request({ plan: plan as never, isTest });
};

export default function Billing() {
  const { plan, subscriptionId } = useLoaderData<typeof loader>();
  return (
    <s-page heading="Abo">
      <s-section>
        <s-paragraph>
          Abrechnung direkt über Ihre Shopify-Rechnung. Monatlich kündbar. Preise netto zzgl. USt., die Shopify ausweist.
          Privatkunden-Bestellungen zählen nie zum Kontingent.
        </s-paragraph>
      </s-section>
      <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
        {(Object.keys(PLANS) as PlanName[]).map((p) => (
          <s-section key={p} heading={PLANS[p].label}>
            <s-stack direction="block" gap="small">
              <s-heading>{PLANS[p].price} € / Monat</s-heading>
              <s-text>{PLANS[p].invoices === Infinity ? "Unbegrenzt" : PLANS[p].invoices} E-Rechnungen / Monat</s-text>
              <s-text>GPSR-Prüfung und Autofill</s-text>
              {plan === p ? (
                <s-badge tone="success">Aktuell</s-badge>
              ) : (
                <Form method="post">
                  <input type="hidden" name="plan" value={p} />
                  <input type="hidden" name="subscriptionId" value={subscriptionId ?? ""} />
                  <s-button type="submit" variant={p === "Pro" ? "primary" : "secondary"}>Wählen</s-button>
                </Form>
              )}
            </s-stack>
          </s-section>
        ))}
      </s-grid>
    </s-page>
  );
}
