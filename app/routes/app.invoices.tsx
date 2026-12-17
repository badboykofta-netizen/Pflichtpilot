import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { sendInvoice } from "../lib/invoices.server";

const LABEL: Record<string, [string, "success" | "critical" | "warning" | "neutral"]> = {
  valid: ["Gültig (KoSIT)", "success"],
  invalid: ["Ungültig", "critical"],
  error: ["Fehler", "critical"],
  skipped: ["Nicht geprüft", "warning"],
  missing_settings: ["Firmendaten fehlen", "warning"],
  b2c: ["Privatkunde", "neutral"],
  limit: ["Kontingent erschöpft", "critical"],
  missing_data: ["Pflichtangaben fehlen", "critical"],
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  return prisma.invoice.findMany({
    where: { shop: session.shop },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, orderName: true, number: true, buyerName: true, gross: true,
      status: true, eInvoiceRequired: true, reasons: true, messages: true, sentAt: true, createdAt: true,
    },
  });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const id = String((await request.formData()).get("id"));
  await prisma.invoice.findFirstOrThrow({ where: { id, shop: session.shop } });
  try {
    await sendInvoice(id);
    return { ok: "Rechnung versendet." };
  } catch (e) {
    return { error: String(e) };
  }
};

export default function Invoices() {
  const rows = useLoaderData<typeof loader>();
  const res = useActionData<typeof action>() as { ok?: string; error?: string } | undefined;
  return (
    <s-page heading="Rechnungen">
      <s-link slot="secondary-actions" href="/app/invoices/export" target="_blank">Alle exportieren (ZIP)</s-link>
      {res?.ok && <s-banner tone="success">{res.ok}</s-banner>}
      {res?.error && <s-banner tone="critical">{res.error}</s-banner>}
      <s-section padding="none">
        {rows.length === 0 ? (
          <s-paragraph>Noch keine Bestellungen. Neue bezahlte Bestellungen erscheinen hier automatisch.</s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Bestellung</s-table-header>
              <s-table-header>Kunde</s-table-header>
              <s-table-header>Betrag</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Grund</s-table-header>
              <s-table-header>Aktion</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {rows.map((r) => {
                const [label, tone] = LABEL[r.status] ?? [r.status, "neutral"];
                const msgs: string[] = JSON.parse(r.messages);
                return (
                  <s-table-row key={r.id}>
                    <s-table-cell>{r.orderName}{r.number ? ` · ${r.number}` : ""}</s-table-cell>
                    <s-table-cell>{r.buyerName ?? "-"}</s-table-cell>
                    <s-table-cell>{r.gross?.toFixed(2)} €</s-table-cell>
                    <s-table-cell>
                      <s-badge tone={tone}>{label}</s-badge>
                      {r.eInvoiceRequired && <s-badge tone="info">Pflicht</s-badge>}
                    </s-table-cell>
                    <s-table-cell>
                      {(JSON.parse(r.reasons) as string[]).join(" · ")}
                      {msgs.length > 0 && r.status !== "valid" && <s-text tone="critical"> {msgs.slice(0, 2).join(" · ")}</s-text>}
                    </s-table-cell>
                    <s-table-cell>
                      {r.number && (
                        <s-stack direction="inline" gap="small-200">
                          <s-link href={`/app/invoices/${r.id}/pdf`} target="_blank">PDF</s-link>
                          <s-link href={`/app/invoices/${r.id}/xml`} target="_blank">XML</s-link>
                          {r.status === "valid" && (
                            <Form method="post">
                              <input type="hidden" name="id" value={r.id} />
                              <s-button type="submit" variant="tertiary">
                                {r.sentAt ? "Erneut senden" : "Senden"}
                              </s-button>
                            </Form>
                          )}
                        </s-stack>
                      )}
                    </s-table-cell>
                  </s-table-row>
                );
              })}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </s-page>
  );
}
