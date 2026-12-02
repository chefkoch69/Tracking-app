# Alte Design-Vorgaben (gelten nicht mehr)

> Archiv. Gültig ist nur [DESIGN.md](../DESIGN.md) (helles Design, D-022, und die Richtungsregel D-021).
> Die Abschnitte stehen hier nur, damit frühere Pull Requests und Gespräche nachvollziehbar bleiben.

## Nacht-Design (D-016, 01.12. bis 02.12.) – ersetzt durch D-022

Vorlage war ein Bild des Eigentümers: dunkles Blau (`#061421`), Karten als dunkles Glas
(`#0d2234` → `#12293d`) mit feiner türkiser Kante, Akzent Türkis (`#2ee6d6`), klare Schrift (Nunito) ohne
Handschrift. Die App war immer dunkel; nur Export und Druck blieben hell. Umsetzung: `src/styles/18-nacht.css`.
Seit D-022 greifen diese Regeln nicht mehr, weil `<html data-theme="light">` fest gesetzt ist.

„Heute“ oben: Körpervorschau neben „Mein Befinden“ mit Kurzsatz und drei Balken, vier Kacheln mit
Vergleich zum Vortag, Beschwerdeliste mit Stärke und „seit N Tagen“, türkiser Hauptknopf „Beschwerde
eintragen“ und „Körperkarte öffnen“. Die Abläufe darunter („Eintragen“, „Mein Tag“) sind geblieben.

## Erste Festlegung (D-006, 30.11.) – ersetzt durch D-016, dann D-022

Vorbild war die Bedienlogik und Optik heller Tagebuch-Screenshots (blaues Band, weiße Karten, Tasten mit
Kante). Schrift, Farben und Symbole blieben im Stil von vor dem Umbau:

| Baustein | Festlegung damals |
|---|---|
| Überschriften | Shantell Sans (handschriftlich, fett) |
| Fließtext | Nunito |
| Band oben | ruhiges Blau-Grau mit gelbem Strich unter dem Titel (`10-soft.css`) |
| Symbole | gezeichnete Linien mit leichtem Krakel-Effekt (`Doodle`, Filter `#sketchy`) |
| Hintergrund, Karten, Hauptknopf | hell, weiße Karten, türkiser Knopf (`10-soft.css`) |

Bausteine damals: großer türkiser „Fertig“-Knopf im Fenster von unten; Skalen mit Zahl in der Farbe ihrer
Stufe „grün → rot“ (die Richtung ist seit D-021 umgekehrt: links schlecht, rechts gut).

## Dunkelmodus (nie umgesetzt)

Geplant war die gleiche Struktur mit Fläche `#12141f`, Karten `#1c1f2e`, Band `#20255e` → `#33508f`.
Die App hat keinen Dunkelmodus und folgt nicht der Systemeinstellung; die Regeln für
`:root:not([data-theme="light"])` und `[data-theme="dark"]` in `src/styles/` sind ungenutzte Reste.
