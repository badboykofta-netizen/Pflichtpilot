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
| 2 | GPSR-Katalogprüfung mit Regel-Autofill | offen |
| 3 | Compliance-Ampel + Shopify-Billing-Stufen | offen |

## Rechtliche Umsetzung (Meilenstein 1)

- **Pflicht erkennen (§ 14 UStG, § 33 UStDV):** E-Rechnung ist Pflicht bei inländischem B2B über 250 € brutto. B2C, Kleinbeträge und Auslandskunden werden erkannt und begründet (`app/lib/b2b.ts`).
- **Pflichtangaben § 14 Abs. 4 UStG:** Name/Anschrift beider Parteien, USt-IdNr. oder Steuernummer, Datum, fortlaufende Nummer, Menge/Bezeichnung, Leistungsdatum, Entgelt je Steuersatz, Steuerbetrag, Hinweis bei Steuerbefreiung (§ 19 UStG, innergemeinschaftliche Lieferung, Ausfuhr).
- **Format:** XRechnung 3.0 (UBL) und ZUGFeRD/Factur-X Profil XRECHNUNG (PDF/A-3 mit CII). Beide werden vor dem Speichern mit dem offiziellen KoSIT-Validator geprüft; nur „gültig“ darf versendet werden.
- **Lückenlose Nummern:** Demo-Rechnungen verbrauchen keine Nummer; erneute Webhooks behalten die vergebene Nummer.
- **Bekannte Grenzen des Prototyps** (vor Go-Live zu lösen): Leistungsdatum = Bestelldatum; USt-IdNr. nur Formatprüfung (VIES-Abfrage folgt); GoBD-konforme 8-Jahres-Archivierung und DSGVO-Pflicht-Webhooks folgen in Meilenstein 3; keine Gutschriften/Stornorechnungen.
