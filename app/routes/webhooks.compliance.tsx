// DSGVO-Pflicht-Webhooks (für den App Store verpflichtend).
import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

type Payload = {
  customer?: { id: number; email?: string };
  orders_requested?: number[];
  orders_to_redact?: number[];
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  const p = payload as Payload;
  const orderIds = (p.orders_to_redact ?? p.orders_requested ?? []).map(String);
  let action = "";

  switch (topic) {
    case "CUSTOMERS_DATA_REQUEST": {
      // Gespeichert sind nur Rechnungsdaten. Der Händler sieht sie unter „Rechnungen“ und kann sie exportieren.
      const n = await prisma.invoice.count({ where: { shop, orderId: { in: orderIds } } });
      action = `${n} Rechnungsdatensätze betroffen; Auskunft über Export in der App`;
      break;
    }
    case "CUSTOMERS_REDACT": {
      // Rechnungen an Unternehmer: gesetzliche Aufbewahrung (§ 14b UStG, § 147 AO), Löschung nach
      // Art. 17 Abs. 3 lit. b DSGVO ausgeschlossen. Privatkunden-Einträge haben keinen Grund → anonymisieren.
      const r = await prisma.invoice.updateMany({
        where: { shop, orderId: { in: orderIds }, status: "b2c" },
        data: { buyerName: null, buyerEmail: null },
      });
      action = `${r.count} B2C-Einträge anonymisiert; B2B-Rechnungen wegen Aufbewahrungspflicht behalten`;
      break;
    }
    case "SHOP_REDACT": {
      // 48 h nach Deinstallation: alle Daten des Shops löschen (Auftragsverarbeitung endet).
      // Der Händler wird in der App vorher auf den Export seiner Rechnungen hingewiesen.
      await prisma.$transaction([
        prisma.invoice.deleteMany({ where: { shop } }),
        prisma.shopSettings.deleteMany({ where: { shop } }),
        prisma.gpsrRule.deleteMany({ where: { shop } }),
        prisma.gpsrProfile.deleteMany({ where: { shop } }),
        prisma.gpsrProductStatus.deleteMany({ where: { shop } }),
        prisma.shopPlan.deleteMany({ where: { shop } }),
      ]);
      action = "Alle Shop-Daten gelöscht";
      break;
    }
  }
  await prisma.privacyRequest.create({
    data: { shop, topic, payload: JSON.stringify({ customer: p.customer?.id ?? null, orders: orderIds }), action },
  });
  return new Response();
};
