# Verbindliches Design – „Mein Befinden“

> **Seit 02.12. gilt das helle Design (D-022)** nach dem Bild des Eigentümers: helle Fläche (`#f1f2f9`),
> weiße Karten mit weichem Schatten, Kopfband mit Verlauf von Violett (`#5559c6`) zu Blau (`#6fa0de`), Datum
> mittig mit runden Pfeilen, dunkelblaue Schrift (`#1f2b4d`), Überschriften in Handschrift (Shantell Sans).
> `<html data-theme="light">` schaltet das Nacht-Design ab; `src/styles/20-hell.css` gibt neueren Bausteinen helle
> Werte. Die 3D-Bühne bleibt dunkel (leuchtende Figur). Bewertungen: links schlecht (rot), rechts gut (grün) (D-021).
> Der Abschnitt zum Nacht-Design darunter gilt nicht mehr.

> **Seit 01.12. gilt das Nacht-Design (D-016).** Vorlage ist das Bild des Eigentümers: dunkles Blau
> (`#061421`), Karten als dunkles Glas (`#0d2234` → `#12293d`) mit feiner türkiser Kante, Akzent Türkis
> (`#2ee6d6`), klare Schrift (Nunito) ohne Handschrift. Die App ist immer dunkel; nur Export und Druck
> bleiben hell. Umsetzung: `src/styles/18-nacht.css` (kommt zuletzt).
>
> **„Heute“ oben:** Körpervorschau (Stellen des Tages leuchten in der Stärke-Farbe) neben „Mein Befinden“
> mit Kurzsatz und drei Balken (Stimmung, Schlaf, Beschwerden) · vier Kacheln (Schlaf, Energie,
> Beschwerden, Verlauf) mit Vergleich zum Vortag · Beschwerdeliste mit Stärke und „seit N Tagen“ ·
> türkiser Hauptknopf „Beschwerde eintragen“ und „Körperkarte öffnen“. Darunter bleiben „Eintragen“
> und „Mein Tag“. Die einfachen Gesichter für die Stimmung bleiben. Keine Diagnose-Wörter (D-009).
>
> Bausteine unten (Fenster von unten, Skala-Tasten, Tab-Leiste) gelten weiter, nur in den neuen Farben.
> Der Abschnitt „Grundlagen“ beschreibt den alten Stand (D-006) und gilt nicht mehr.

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
