import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

// Übersicht. Wird in Meilenstein 3 zur Compliance-Ampel ausgebaut.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const [settings, valid, problems, b2c] = await Promise.all([
    prisma.shopSettings.findUnique({ where: { shop }, select: { shop: true } }),
    prisma.invoice.count({ where: { shop, status: "valid" } }),
    prisma.invoice.count({ where: { shop, status: { in: ["invalid", "error", "missing_settings"] } } }),
    prisma.invoice.count({ where: { shop, status: "b2c" } }),
  ]);
  return { hasSettings: Boolean(settings), valid, problems, b2c };
};

export default function Index() {
  const d = useLoaderData<typeof loader>();
  return (
    <s-page heading="Pflichtpilot">
      {!d.hasSettings && (
        <s-banner tone="warning" heading="Schritt 1: Firmendaten eintragen">
          Ohne Ihre Firmendaten kann keine E-Rechnung erstellt werden.{" "}
          <s-link href="/app/settings">Jetzt eintragen</s-link>
        </s-banner>
      )}
      <s-section heading="E-Rechnung">
        <s-stack direction="block" gap="base">
          <s-text>Gültige E-Rechnungen: {d.valid}</s-text>
          <s-text>Offene Probleme: {d.problems}</s-text>
          <s-text>Privatkunden (keine E-Rechnung nötig): {d.b2c}</s-text>
          <s-link href="/app/invoices">Alle Rechnungen ansehen</s-link>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
