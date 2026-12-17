import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { processOrder } from "../lib/invoices.server";
import type { ShopifyOrderPayload } from "../lib/b2b";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  // Shopify erwartet schnell 200; Verarbeitung läuft im Hintergrund weiter.
  processOrder(shop, payload as ShopifyOrderPayload).catch((e) =>
    console.error(`E-Rechnung für ${shop} fehlgeschlagen`, e),
  );
  return new Response(null, { status: 200 });
};
