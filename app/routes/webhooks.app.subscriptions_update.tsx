import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, payload } = await authenticate.webhook(request);
  const sub = (payload as { app_subscription?: { name: string; status: string } }).app_subscription;
  if (sub) {
    const plan = sub.status === "ACTIVE" ? sub.name : "Free";
    await prisma.shopPlan.upsert({ where: { shop }, create: { shop, plan }, update: { plan } });
  }
  return new Response();
};
