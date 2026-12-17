// Shopify-Anbindung der GPSR-Prüfung: Katalog lesen, Metafelder schreiben, Ergebnis speichern.
import prisma from "../db.server";
import {
  GPSR_KEYS, GPSR_NAMESPACE, autofill, checkProduct, findProfile,
  type CatalogProduct, type GpsrData, type Rule,
} from "./gpsr";

type Admin = { graphql: (q: string, o?: { variables?: Record<string, unknown> }) => Promise<Response> };

const LABELS: Record<string, string> = {
  manufacturer_name: "Hersteller", manufacturer_address: "Hersteller-Anschrift",
  manufacturer_contact: "Hersteller-Kontakt (E-Mail/Web)", eu_rp_name: "EU-Verantwortliche Person",
  eu_rp_address: "EU-Verantwortliche Person: Anschrift", eu_rp_contact: "EU-Verantwortliche Person: Kontakt",
  warnings: "Warn- und Sicherheitshinweise",
};

async function gql<T>(admin: Admin, query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await admin.graphql(query, { variables });
  const json = (await res.json()) as { data: T; errors?: unknown };
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

/** Legt Metafeld-Definitionen an (sichtbar im Shopify-Admin, lesbar im Theme). Idempotent. */
export async function ensureDefinitions(admin: Admin) {
  for (const key of GPSR_KEYS) {
    await gql(admin, `#graphql
      mutation def($d: MetafieldDefinitionInput!) {
        metafieldDefinitionCreate(definition: $d) { userErrors { code } }
      }`, {
      d: {
        name: `GPSR: ${LABELS[key]}`, namespace: GPSR_NAMESPACE, key, ownerType: "PRODUCT",
        type: "multi_line_text_field", access: { storefront: "PUBLIC_READ" },
      },
    });
  }
}

export async function fetchCatalog(admin: Admin): Promise<CatalogProduct[]> {
  const out: CatalogProduct[] = [];
  let after: string | null = null;
  do {
    type Page = { products: { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: {
      id: string; title: string; vendor: string; productType: string; tags: string[];
      media: { nodes: { id: string }[] }; variants: { nodes: { sku: string | null; barcode: string | null }[] };
      metafields: { nodes: { key: string; value: string }[] };
    }[] } };
    const data: Page = await gql<Page>(admin, `#graphql
      query catalog($after: String) {
        products(first: 100, after: $after, query: "status:active") {
          pageInfo { hasNextPage endCursor }
          nodes {
            id title vendor productType tags
            media(first: 1) { nodes { id } }
            variants(first: 10) { nodes { sku barcode } }
            metafields(namespace: "${GPSR_NAMESPACE}", first: 20) { nodes { key value } }
          }
        }
      }`, { after });
    for (const n of data.products.nodes)
      out.push({
        id: n.id, title: n.title, vendor: n.vendor, productType: n.productType, tags: n.tags,
        imageCount: n.media.nodes.length,
        identifiers: n.variants.nodes.flatMap((v) => [v.sku ?? "", v.barcode ?? ""]).filter(Boolean),
        gpsr: Object.fromEntries(n.metafields.nodes.map((m) => [m.key, m.value])) as GpsrData,
      });
    after = data.products.pageInfo.hasNextPage ? data.products.pageInfo.endCursor : null;
  } while (after);
  return out;
}

async function loadRules(shop: string) {
  const [profiles, rules] = await Promise.all([
    prisma.gpsrProfile.findMany({ where: { shop } }),
    prisma.gpsrRule.findMany({ where: { shop } }),
  ]);
  return { profiles: new Map(profiles.map((p) => [p.id, p])), rules: rules as Rule[] };
}

/** Prüft den Katalog; mit apply=true werden leere Felder per Regel aufgefüllt. */
export async function scanCatalog(admin: Admin, shop: string, apply = false) {
  const catalog = await fetchCatalog(admin);
  const { profiles, rules } = await loadRules(shop);
  let filled = 0;

  if (apply) {
    await ensureDefinitions(admin);
    const sets: { ownerId: string; namespace: string; key: string; type: string; value: string }[] = [];
    for (const p of catalog) {
      const pid = findProfile(p, rules);
      const profile = pid ? profiles.get(pid) : undefined;
      if (!profile) continue;
      const changes = autofill(p, profile);
      if (Object.keys(changes).length) filled++;
      for (const [key, value] of Object.entries(changes)) {
        sets.push({ ownerId: p.id, namespace: GPSR_NAMESPACE, key, type: "multi_line_text_field", value: value! });
        p.gpsr[key as keyof GpsrData] = value;
      }
    }
    for (let i = 0; i < sets.length; i += 25) {
      const r = await gql<{ metafieldsSet: { userErrors: { message: string }[] } }>(admin, `#graphql
        mutation set($m: [MetafieldsSetInput!]!) { metafieldsSet(metafields: $m) { userErrors { message } } }`,
        { m: sets.slice(i, i + 25) });
      if (r.metafieldsSet.userErrors.length) throw new Error(r.metafieldsSet.userErrors[0].message);
    }
  }

  const results = catalog.map((p) => {
    const pid = findProfile(p, rules);
    const issues = checkProduct(p, pid ? profiles.get(pid)?.country : undefined);
    const severity = issues.some((i) => i.severity === "error") ? "error" : issues.length ? "warning" : "ok";
    return { productId: p.id, title: p.title, vendor: p.vendor, issues, severity, hasRule: Boolean(pid) };
  });

  await prisma.$transaction([
    prisma.gpsrProductStatus.deleteMany({ where: { shop } }),
    ...results.map((r) => prisma.gpsrProductStatus.create({
      data: { shop, productId: r.productId, title: r.title, issues: JSON.stringify(r.issues), severity: r.severity },
    })),
  ]);
  return { results, filled };
}
