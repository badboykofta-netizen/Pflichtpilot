import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const inv = await prisma.invoice.findFirst({ where: { id: params.id, shop: session.shop } });
  if (!inv?.number) throw new Response("Nicht gefunden", { status: 404 });
  if (params.format === "pdf" && inv.pdf)
    return new Response(Buffer.from(inv.pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${inv.number}.pdf"` },
    });
  if (params.format === "xml" && inv.xml)
    return new Response(inv.xml, {
      headers: { "Content-Type": "application/xml", "Content-Disposition": `attachment; filename="${inv.number}-xrechnung.xml"` },
    });
  throw new Response("Nicht gefunden", { status: 404 });
};
