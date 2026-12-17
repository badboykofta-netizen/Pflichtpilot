# Pflichtpilot

Shopify-App für deutsche Händler: E-Rechnung (XRechnung/ZUGFeRD) für B2B, GPSR-Katalogprüfung und Compliance-Ampel.
Stack: Shopify CLI (React-Router-Template), Polaris Web Components, Prisma + SQLite. Alles Open Source, 0 € externe Kosten.

## Lokal starten

Voraussetzungen: Node 22.12+, Java 11+ (für den KoSIT-Validator), kostenloses Shopify-Partner-Konto mit Development Store.

```sh
npm install
npm run setup:kosit        # lädt KoSIT-Validator + XRechnung-Konfiguration nach tools/kosit
npx prisma migrate dev
npm run dev                # Shopify CLI: Anmeldung im Browser, Dev-Store auswählen
npm test                   # Tests inkl. KoSIT-Prüfung
```

Optional für E-Mail-Versand im Test: [Mailpit](https://github.com/axllent/mailpit) lokal starten (SMTP auf Port 1025), oder `SMTP_URL` setzen.

## Stand

| Meilenstein | Inhalt | Status |
|---|---|---|
| 1 | B2B-Erkennung + E-Rechnung (XRechnung UBL, ZUGFeRD PDF/A-3), KoSIT-geprüft | fertig |
| 2 | GPSR-Katalogprüfung mit Regel-Autofill + Theme-Block | fertig |
| 3 | Compliance-Ampel, Shopify-Billing-Stufen, DSGVO-Webhooks, Export | fertig |

## Rechtliche Umsetzung (Meilenstein 1)

- **Pflicht erkennen (§ 14 UStG, § 33 UStDV):** E-Rechnung ist Pflicht bei inländischem B2B über 250 € brutto. B2C, Kleinbeträge und Auslandskunden werden erkannt und begründet (`app/lib/b2b.ts`).
- **Pflichtangaben § 14 Abs. 4 UStG:** Name/Anschrift beider Parteien, USt-IdNr. oder Steuernummer, Datum, fortlaufende Nummer, Menge/Bezeichnung, Leistungsdatum, Entgelt je Steuersatz, Steuerbetrag, Hinweis bei Steuerbefreiung (§ 19 UStG, innergemeinschaftliche Lieferung, Ausfuhr).
- **Format:** XRechnung 3.0 (UBL) und ZUGFeRD/Factur-X Profil XRECHNUNG (PDF/A-3 mit CII). Beide werden vor dem Speichern mit dem offiziellen KoSIT-Validator geprüft; nur „gültig“ darf versendet werden.
- **Lückenlose Nummern:** Demo-Rechnungen verbrauchen keine Nummer; erneute Webhooks behalten die vergebene Nummer.
- **Bekannte Grenzen des Prototyps** (vor Go-Live zu lösen): Leistungsdatum = Bestelldatum; USt-IdNr. nur Formatprüfung (VIES-Abfrage folgt); keine Storno-/Korrekturrechnungen (Pflicht vor Go-Live); Archiv liegt in SQLite (für Go-Live: verschlüsselte, gesicherte Datenbank).

## Rechtliche Umsetzung (Meilenstein 2, GPSR)

- **Art. 19 VO (EU) 2023/988:** Prüfung je aktivem Produkt auf Hersteller (Name, Postanschrift, E-Mail/Web), EU-verantwortliche Person bei Herstellern außerhalb der EU, Bild und Kennung (SKU/GTIN/Produktart) sowie Warn- und Sicherheitshinweise.
- **Autofill:** Herstellerprofile + Regeln (Vendor, Tag, Produktart). Es werden nur leere Felder gefüllt, Händler-Angaben nie überschrieben. Daten liegen als Produkt-Metafelder `gpsr.*` im Shop.
- **Anzeige:** Theme-App-Block „GPSR-Angaben“ für die Produktseite.
- **Grenzen:** Ob Warnhinweise für ein Produkt nötig sind, kann die App nicht entscheiden (nur Hinweis „prüfen“). Die inhaltliche Richtigkeit der Angaben bleibt Verantwortung des Händlers.

## Rechtliche Umsetzung (Meilenstein 3)

- **Ampel:** Firmendaten, E-Rechnung, GPSR, Kontingent. Texte als „Prüfhilfe/Hinweis“, keine Rechts- oder Steuerberatung.
- **Abo:** Shopify Billing API (Free 20 / Starter 9 € 100 / Pro 19 € 500 / Business 29 € unbegrenzt E-Rechnungen pro Monat). Im Dev-Store nur Testabrechnung (`BILLING_LIVE` nicht gesetzt). Kontingente sind Annahmen.
- **Pflichtangaben-Sperre:** Fehlen Käuferangaben nach § 14 Abs. 4 UStG, wird keine Rechnung erzeugt (Status „Pflichtangaben fehlen“).
- **GoBD:** gültige Rechnungen werden nie überschrieben; SHA-256-Prüfsumme je Rechnung; lückenlose Nummern, Demo-Rechnungen außerhalb der Folge.
- **Export (GoBD, Data Act):** ZIP mit Original-XML, PDF und CSV aller Daten; Hinweis vor Deinstallation auf der Startseite.
- **DSGVO:** `customers/data_request`, `customers/redact` (B2C anonymisieren, B2B-Rechnungen wegen § 14b UStG behalten), `shop/redact` (alles löschen). HMAC prüft `authenticate.webhook` (401 bei ungültiger Signatur). Jede Anfrage wird protokolliert. Kein Tracking, keine Cookies außer Shopify-Sitzung. Berechtigungen: nur `read_orders`, `write_products`.
- **Lizenzen:** `npm run licenses` erzeugt [LICENSES.md](LICENSES.md). Offen: `@e-invoice-eu/core` und `@esgettext/runtime` stehen unter WTFPL (sehr freizügig, aber nicht MIT/Apache).
