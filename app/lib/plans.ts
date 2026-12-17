// Abo-Stufen (Board-Report Phase 1). Kontingent = gültige E-Rechnungen je Kalendermonat.
// B2C-Bestellungen zählen nie. Kontingente der bezahlten Stufen sind Annahmen bis zur Abnahme.
export const PLANS = {
  Free: { price: 0, invoices: 20, label: "Free" },
  Starter: { price: 9, invoices: 100, label: "Starter" },
  Pro: { price: 19, invoices: 500, label: "Pro" },
  Business: { price: 29, invoices: Infinity, label: "Business" },
} as const;
export type PlanName = keyof typeof PLANS;
export const PAID_PLANS = ["Starter", "Pro", "Business"] as const;

export function planLimit(plan: string | null | undefined) {
  return (PLANS[(plan as PlanName) ?? "Free"] ?? PLANS.Free).invoices;
}
