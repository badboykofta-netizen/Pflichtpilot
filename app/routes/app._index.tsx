import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { kositAvailable } from "../lib/einvoice/kosit.server";
import { planLimit } from "../lib/plans";

type Light = "red" | "yellow" | "green";
type Row = { title: string; light: Light; text: string; href: string; cta: string };

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [settings, plan, problems, used, b2bCount, gpsr] = await Promise.all([
    prisma.shopSettings.findUnique({ where: { shop }, select: { shop: true } }),
    prisma.shopPlan.findUnique({ where: { shop } }),
    prisma.invoice.count({ where: { shop, status: { in: ["invalid", "error", "missing_settings", "missing_data", "limit"] } } }),
    prisma.invoice.count({ where: { shop, status: "valid", createdAt: { gte: monthStart }, NOT: { number: { startsWith: "DEMO-" } } } }),
    prisma.invoice.count({ where: { shop, isB2B: true } }),
    prisma.gpsrProductStatus.groupBy({ by: ["severity"], where: { shop }, _count: true }),
  ]);
  const g = Object.fromEntries(gpsr.map((x) => [x.severity, x._count])) as Record<string, number>;
  const limit = planLimit(plan?.plan);
  const planName = plan?.plan ?? "Free";

  const rows: Row[] = [
    settings
      ? { title: "Firmendaten", light: "green", text: "Pflichtangaben für Rechnungen hinterlegt.", href: "/app/settings", cta: "Ändern" }
      : { title: "Firmendaten", light: "red", text: "Fehlen. Ohne sie entsteht keine E-Rechnung.", href: "/app/settings", cta: "Eintragen" },
    problems > 0
      ? { title: "E-Rechnung", light: "red", text: `${problems} Bestellung(en) ohne gültige E-Rechnung.`, href: "/app/invoices", cta: "Ansehen" }
      : !kositAvailable()
        ? { title: "E-Rechnung", light: "yellow", text: "Prüfprogramm (KoSIT) nicht eingerichtet, Rechnungen ungeprüft.", href: "/app/invoices", cta: "Ansehen" }
        : { title: "E-Rechnung", light: b2bCount ? "green" : "yellow", text: b2bCount ? "Alle Firmenbestellungen haben eine geprüfte E-Rechnung." : "Noch keine Firmenbestellung. Tipp: Demo-Rechnung in den Einstellungen.", href: "/app/invoices", cta: "Ansehen" },
    !gpsr.length
      ? { title: "Produktsicherheit (GPSR)", light: "yellow", text: "Katalog noch nicht geprüft.", href: "/app/gpsr", cta: "Jetzt prüfen" }
      : g.error
        ? { title: "Produktsicherheit (GPSR)", light: "red", text: `${g.error} Produkt(e) mit Pflichtlücken.`, href: "/app/gpsr", cta: "Beheben" }
        : g.warning
          ? { title: "Produktsicherheit (GPSR)", light: "yellow", text: `${g.warning} Produkt(e) zu prüfen (Warnhinweise).`, href: "/app/gpsr", cta: "Prüfen" }
          : { title: "Produktsicherheit (GPSR)", light: "green", text: "Alle aktiven Produkte vollständig.", href: "/app/gpsr", cta: "Ansehen" },
    {
      title: `Abo: ${planName}`,
      light: used >= limit ? "red" : used >= limit * 0.8 ? "yellow" : "green",
      text: `${used} von ${limit === Infinity ? "unbegrenzt" : limit} E-Rechnungen in diesem Monat.`,
      href: "/app/billing",
      cta: used >= limit * 0.8 ? "Upgrade" : "Abo",
    },
  ];
  return { rows };
};

const TONE = { red: "critical", yellow: "warning", green: "success" } as const;
const WORD = { red: "Handeln", yellow: "Prüfen", green: "In Ordnung" } as const;

export default function Index() {
  const { rows } = useLoaderData<typeof loader>();
  const worst: Light = rows.some((r) => r.light === "red") ? "red" : rows.some((r) => r.light === "yellow") ? "yellow" : "green";
  return (
    <s-page heading="Compliance-Ampel">
      <s-banner tone={TONE[worst]} heading={`Gesamtstatus: ${WORD[worst]}`}>
        Prüfhilfe für E-Rechnung und Produktsicherheit. Keine Rechts- oder Steuerberatung.
      </s-banner>
      <s-section padding="none">
        <s-table>
          <s-table-header-row>
            <s-table-header>Bereich</s-table-header>
            <s-table-header>Status</s-table-header>
            <s-table-header>Hinweis</s-table-header>
            <s-table-header>Aktion</s-table-header>
          </s-table-header-row>
          <s-table-body>
            {rows.map((r) => (
              <s-table-row key={r.title}>
                <s-table-cell>{r.title}</s-table-cell>
                <s-table-cell><s-badge tone={TONE[r.light]}>{WORD[r.light]}</s-badge></s-table-cell>
                <s-table-cell>{r.text}</s-table-cell>
                <s-table-cell><s-link href={r.href}>{r.cta}</s-link></s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>
      <s-section heading="Vor dem Deinstallieren">
        <s-paragraph>
          Rechnungen müssen Sie 8 Jahre aufbewahren. Nach der Deinstallation löscht Pflichtpilot alle Daten Ihres Shops.
          Laden Sie vorher alle Rechnungen (XML und PDF) und Daten als CSV herunter.
        </s-paragraph>
        <s-link href="/app/invoices/export" target="_blank">Alles exportieren (ZIP)</s-link>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
