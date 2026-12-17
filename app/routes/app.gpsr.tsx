import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { scanCatalog } from "../lib/gpsr.server";
import type { Issue } from "../lib/gpsr";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const [profiles, rules, status] = await Promise.all([
    prisma.gpsrProfile.findMany({ where: { shop }, orderBy: { name: "asc" } }),
    prisma.gpsrRule.findMany({ where: { shop }, include: { profile: { select: { name: true } } }, orderBy: { priority: "desc" } }),
    prisma.gpsrProductStatus.findMany({ where: { shop }, orderBy: [{ severity: "asc" }, { title: "asc" }] }),
  ]);
  return { profiles, rules, status };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  const f = await request.formData();
  const get = (k: string) => String(f.get(k) ?? "").trim();
  switch (get("intent")) {
    case "scan":
    case "apply": {
      const { results, filled } = await scanCatalog(admin, shop, get("intent") === "apply");
      return { msg: `${results.length} Produkte geprüft${get("intent") === "apply" ? `, ${filled} automatisch ergänzt` : ""}.` };
    }
    case "profile": {
      const country = get("country").toUpperCase();
      if (!get("name") || !get("address") || !get("contact") || !/^[A-Z]{2}$/.test(country))
        return { err: "Hersteller, Anschrift, Kontakt und Ländercode (z. B. DE, CN) sind Pflicht." };
      await prisma.gpsrProfile.create({
        data: {
          shop, name: get("name"), address: get("address"), contact: get("contact"), country,
          euRpName: get("euRpName") || null, euRpAddress: get("euRpAddress") || null,
          euRpContact: get("euRpContact") || null, warnings: get("warnings") || null,
        },
      });
      return { msg: "Herstellerprofil angelegt." };
    }
    case "rule": {
      const profile = await prisma.gpsrProfile.findFirst({ where: { id: get("profileId"), shop } });
      if (!profile || !get("value")) return { err: "Profil und Wert sind Pflicht." };
      await prisma.gpsrRule.create({
        data: { shop, field: get("field"), value: get("value"), profileId: profile.id, priority: Number(get("priority") || 0) },
      });
      return { msg: "Regel angelegt." };
    }
    case "deleteProfile":
      await prisma.gpsrProfile.deleteMany({ where: { id: get("id"), shop } });
      return { msg: "Profil gelöscht." };
    case "deleteRule":
      await prisma.gpsrRule.deleteMany({ where: { id: get("id"), shop } });
      return { msg: "Regel gelöscht." };
  }
  return null;
};

const FIELD_LABEL: Record<string, string> = { vendor: "Hersteller/Vendor", tag: "Tag", productType: "Produktart" };

export default function Gpsr() {
  const { profiles, rules, status } = useLoaderData<typeof loader>();
  const res = useActionData<typeof action>() as { msg?: string; err?: string } | null | undefined;
  const busy = useNavigation().state !== "idle";
  const count = (s: string) => status.filter((x) => x.severity === s).length;

  return (
    <s-page heading="Produktsicherheit (GPSR)">
      <s-button slot="primary-action" variant="primary" loading={busy} onClick={() => (document.getElementById("apply") as HTMLFormElement)?.requestSubmit()}>
        Regeln anwenden
      </s-button>
      {res?.msg && <s-banner tone="success">{res.msg}</s-banner>}
      {res?.err && <s-banner tone="critical">{res.err}</s-banner>}

      <s-section heading="Katalog-Status">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Seit 13.12.2024 muss jedes Online-Angebot Hersteller, ggf. EU-Verantwortliche Person, Produktkennung und
            Sicherheitshinweise zeigen (Verordnung (EU) 2023/988, Art. 19).
          </s-paragraph>
          <s-stack direction="inline" gap="base">
            <s-badge tone="critical">{count("error")} mit Pflichtlücken</s-badge>
            <s-badge tone="warning">{count("warning")} zu prüfen</s-badge>
            <s-badge tone="success">{count("ok")} vollständig</s-badge>
          </s-stack>
          <s-stack direction="inline" gap="base">
            <Form method="post"><input type="hidden" name="intent" value="scan" /><s-button type="submit" loading={busy}>Katalog prüfen</s-button></Form>
            <Form method="post" id="apply"><input type="hidden" name="intent" value="apply" /><s-button type="submit" loading={busy}>Leere Felder per Regel auffüllen</s-button></Form>
          </s-stack>
          <s-paragraph>Hinweis: Dies ist eine Prüfhilfe. Ob ein Produkt Warnhinweise braucht und ob die Angaben stimmen, prüfen Sie selbst. Vorhandene Angaben werden nie überschrieben. Anzeige im Shop: Theme-Editor → Produktseite → Block „GPSR-Angaben“ hinzufügen.</s-paragraph>
        </s-stack>
      </s-section>

      {status.length > 0 && (
        <s-section heading="Produkte" padding="none">
          <s-table>
            <s-table-header-row>
              <s-table-header>Produkt</s-table-header>
              <s-table-header>Status</s-table-header>
              <s-table-header>Offene Punkte</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {status.map((s) => (
                <s-table-row key={s.productId}>
                  <s-table-cell>
                    <s-link href={`shopify://admin/products/${s.productId.split("/").pop()}`} target="_top">{s.title}</s-link>
                  </s-table-cell>
                  <s-table-cell>
                    <s-badge tone={s.severity === "error" ? "critical" : s.severity === "warning" ? "warning" : "success"}>
                      {s.severity === "error" ? "Lücke" : s.severity === "warning" ? "Prüfen" : "OK"}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>{(JSON.parse(s.issues) as Issue[]).map((i) => i.text).join(" · ") || "-"}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>
      )}

      <s-section heading="Herstellerprofile">
        <s-stack direction="block" gap="base">
          {profiles.map((p) => (
            <s-stack key={p.id} direction="inline" gap="base">
              <s-text>{p.name} ({p.country}) · {p.contact}{p.euRpName ? ` · EU-Verantwortlicher: ${p.euRpName}` : ""}</s-text>
              <Form method="post"><input type="hidden" name="intent" value="deleteProfile" /><input type="hidden" name="id" value={p.id} /><s-button type="submit" variant="tertiary" tone="critical">Löschen</s-button></Form>
            </s-stack>
          ))}
          <Form method="post">
            <input type="hidden" name="intent" value="profile" />
            <s-stack direction="block" gap="small">
              <s-text-field name="name" label="Hersteller (Name/Marke)" required />
              <s-text-field name="address" label="Postanschrift" required />
              <s-text-field name="contact" label="E-Mail oder Website" required />
              <s-text-field name="country" label="Land des Herstellers (ISO, z. B. DE, CN)" required />
              <s-text-field name="euRpName" label="EU-Verantwortliche Person (nur bei Hersteller außerhalb der EU)" />
              <s-text-field name="euRpAddress" label="Anschrift EU-Verantwortliche Person" />
              <s-text-field name="euRpContact" label="E-Mail/Website EU-Verantwortliche Person" />
              <s-text-area name="warnings" label="Standard-Warnhinweise (Deutsch)" />
              <s-button type="submit">Profil anlegen</s-button>
            </s-stack>
          </Form>
        </s-stack>
      </s-section>

      <s-section heading="Regeln (welches Profil für welche Produkte)">
        <s-stack direction="block" gap="base">
          {rules.map((r) => (
            <s-stack key={r.id} direction="inline" gap="base">
              <s-text>{FIELD_LABEL[r.field]} = „{r.value}“ → {r.profile.name} (Priorität {r.priority})</s-text>
              <Form method="post"><input type="hidden" name="intent" value="deleteRule" /><input type="hidden" name="id" value={r.id} /><s-button type="submit" variant="tertiary" tone="critical">Löschen</s-button></Form>
            </s-stack>
          ))}
          {profiles.length > 0 && (
            <Form method="post">
              <input type="hidden" name="intent" value="rule" />
              <s-stack direction="inline" gap="small">
                <s-select name="field" label="Wenn">
                  <s-option value="vendor">Hersteller/Vendor</s-option>
                  <s-option value="tag">Tag</s-option>
                  <s-option value="productType">Produktart</s-option>
                </s-select>
                <s-text-field name="value" label="gleich" required />
                <s-select name="profileId" label="dann Profil">
                  {profiles.map((p) => <s-option key={p.id} value={p.id}>{p.name}</s-option>)}
                </s-select>
                <s-number-field name="priority" label="Priorität" defaultValue="0" />
                <s-button type="submit">Regel anlegen</s-button>
              </s-stack>
            </Form>
          )}
        </s-stack>
      </s-section>
    </s-page>
  );
}
