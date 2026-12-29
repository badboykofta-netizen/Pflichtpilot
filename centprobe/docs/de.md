# Centprobe auf Deutsch

Zwei Stück zu 1,99 € kosten 3,98 €. Rechnet man zuerst den Bruttopreis in
einen auf Cent gerundeten Nettostückpreis um, entstehen 1,67 € pro Stück. Auf
3,34 € netto entfallen im Modell gerundet 0,63 € Steuer. Das Ergebnis beträgt
3,97 €. Schon der nächste Nettocent ergibt 3,99 € brutto.

## Loslegen

Wechsle ins Verzeichnis `centprobe`. Mit Node.js 24 brauchst du keine Pakete
nachzuinstallieren.

```sh
node --test
node scripts/demo.mjs
node scripts/sweep.mjs 0
```

Öffne anschließend `out/centprobe.html`. Wechsle zwischen den drei Beispielen.
Die Schaltfläche „Fall verkleinern“ entfernt überflüssige Zeilen aus dem
Pflichtpilot-Beispiel und setzt einen neuen Gesamtwert für den Testfall.
Das Original bleibt unberührt.

## Rückgabewerte

Die Befehle in der [Übersicht](../README.md) liefern JSON. 0 bedeutet Erfolg,
1 eine Abweichung oder einen Prüfhinweis, 2 einen Eingabefehler. Die Prüfung
rechnet ausschließlich mit dem beschriebenen Modell. Sie ersetzt keine
Validierung der E-Rechnung. Verwende nur künstliche Daten. Beträge und Mengen
bleiben beim Export erhalten.
