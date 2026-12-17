// Export aller Rechnungen als ZIP (Archivierung beim Händler, z. B. vor Deinstallation).
import type { LoaderFunctionArgs } from "react-router";
import { zipSync, strToU8 } from "fflate";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const rows = await prisma.invoice.findMany({
    where: { shop: session.shop, number: { not: null }, NOT: { number: { startsWith: "DEMO-" } } },
    orderBy: { createdAt: "asc" },
  });
  const files: Record<string, Uint8Array> = {};
  const index = ["Nummer;Bestellung;Kunde;Brutto;Status;Erstellt;SHA-256"];
  for (const r of rows) {
    if (r.pdf) files[`${r.number}.pdf`] = new Uint8Array(r.pdf);
    if (r.xml) files[`${r.number}-xrechnung.xml`] = strToU8(r.xml);
    index.push([r.number, r.orderName, r.buyerName ?? "", r.gross?.toFixed(2), r.status, r.createdAt.toISOString(), r.hash ?? ""].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";"));
  }
  files["rechnungen.csv"] = strToU8(index.join("\n"));
  // Data Act / Portabilität: alle übrigen Daten ebenfalls als CSV
  const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const [settings, gpsr, profiles] = await Promise.all([
    prisma.shopSettings.findUnique({ where: { shop: session.shop } }),
    prisma.gpsrProductStatus.findMany({ where: { shop: session.shop } }),
    prisma.gpsrProfile.findMany({ where: { shop: session.shop } }),
  ]);
  if (settings) files["einstellungen.csv"] = strToU8(Object.keys(settings).join(";") + "\n" + Object.values(settings).map(csv).join(";"));
  files["gpsr-produkte.csv"] = strToU8(["Produkt-ID;Titel;Status;Offene Punkte", ...gpsr.map((g) => [g.productId, g.title, g.severity, g.issues].map(csv).join(";"))].join("\n"));
  files["gpsr-herstellerprofile.csv"] = strToU8(["Name;Anschrift;Kontakt;Land;EU-Verantwortlicher;Anschrift EU;Kontakt EU;Warnhinweise", ...profiles.map((p) => [p.name, p.address, p.contact, p.country, p.euRpName, p.euRpAddress, p.euRpContact, p.warnings].map(csv).join(";"))].join("\n"));
  return new Response(zipSync(files), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="pflichtpilot-rechnungen-${new Date().toISOString().slice(0, 10)}.zip"`,
    },
  });
};
