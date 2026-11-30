# Verbindliches Design – „Mein Befinden“

Festgelegt vom Projekteigentümer am 30.11. Vorbild ist die **Bedienlogik und Optik** der hellen
Tagebuch-Screenshots (blaues Band, weiße Karten, Tasten mit Kante). Kein Maskottchen, keine fremden
Namen oder Logos. Umsetzung: `src/styles/14-design.css` (lädt zuletzt und gewinnt).

Neue Oberflächen halten sich an diese Regeln. Abweichungen nur nach Rücksprache mit dem Eigentümer.

## Grundlagen

| Baustein | Festlegung |
|---|---|
| Schrift | **Montserrat** überall (500/600/700/800). Keine Handschrift, keine zweite Schrift. |
| Hintergrund | `#f2f2f7` hellgrau |
| Band oben | Verlauf `#3d43a6` → `#6e9edc`, weiße Schrift, unten abgerundet |
| Text | dunkles Blau `#1b2a55`, Nebentext `#8a91a8` |
| Hauptknopf | Türkis `#3bb5aa`, Pille, volle Breite in Fenstern („Fertig“) |
| Akzent / aktiv | Blau `#4560c4` |
| Karten | weiß, Radius 22 px, kein Rahmen, sehr leichter Schatten |
| Symbole | klare Linien, keine Krakel-Effekte |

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
