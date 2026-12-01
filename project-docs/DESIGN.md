# Verbindliches Design – „Mein Befinden“

Festgelegt vom Projekteigentümer am 30.11. Vorbild ist die **Bedienlogik und Optik** der hellen
Tagebuch-Screenshots (blaues Band, weiße Karten, Tasten mit Kante). Kein Maskottchen, keine fremden
Namen oder Logos. Umsetzung: Stil in `09-sketch-premium.css`/`10-soft.css`, neue Bausteine in `14-design.css`.

Neue Oberflächen halten sich an diese Regeln. Abweichungen nur nach Rücksprache mit dem Eigentümer.

## Grundlagen

**Entscheidung des Eigentümers (30.11., zweite Runde):** Schrift, Farben und Symbole bleiben im
bewährten Stil von vor dem Umbau. Übernommen werden nur die Bausteine und Abläufe (Fenster von unten,
Tasten mit Kante, Stimmung 1–10, Körper im Fenster).

| Baustein | Festlegung |
|---|---|
| Überschriften | **Shantell Sans** (handschriftlich, fett) |
| Fließtext | **Nunito** |
| Band oben | ruhiges Blau-Grau mit gelbem Strich unter dem Titel (`10-soft.css`) |
| Symbole | gezeichnete Linien mit leichtem Krakel-Effekt (`Doodle`, Filter `#sketchy`) |
| Hintergrund, Karten, Hauptknopf | wie in `10-soft.css` (hell, weiße Karten, türkiser Knopf) |

## Bausteine

- **Tageskarte:** runder Symbolkreis links (leer: grau mit „+“, ausgefüllt: Kategoriefarbe), Titel fett, darunter Wert in Grau, rechts „•••“. Antippen öffnet ein **Fenster von unten**.
- **Fenster von unten:** Griff oben, Titel mittig, ✕ rechts, unten großer türkiser „Fertig“-Knopf.
- **Skalen (0–4, 1–5, 1–10):** einzelne Tasten mit Kante (hell, 3 px Unterkante), Zahl in der Farbe ihrer Stufe (grün → rot). Gewählt = Taste farbig gefüllt, Zahl weiß.
- **Auswahl-Wörter (Gefühle, Auslöser):** graue Rechtecke mit abgerundeten Ecken; gewählt = blauer Rand, hellblau.
- **Listen (Suchen oder anlegen):** Suchfeld oben, darunter Liste mit Symbol links, Trennlinien.
- **Wirkungen:** Balken von der Mitte aus, grün/türkis = besser, rot = schlechter, Prozent rechts.
- **Tab-Leiste unten:** Symbol über Text, aktiv blau, inaktiv grau, keine Pille.
- **„Tag abschließen“:** Leiste über der Tab-Leiste, Schalter links, Großbuchstaben grau.

## Dunkelmodus

Gleiche Struktur, Fläche `#12141f`, Karten `#1c1f2e`, Band `#20255e` → `#33508f`.
