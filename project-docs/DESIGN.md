# Verbindliches Design – „Mein Befinden“

Es gilt **eine** Vorgabe: das **helle Design (D-022, 02.12.)** nach dem Bild des Eigentümers und die
**Richtungsregel für Bewertungen (D-035, ersetzt D-021)**. Frühere Fassungen (Nacht-Design D-016, erste Festlegung D-006,
geplanter Dunkelmodus) stehen nur noch in [archiv/DESIGN-alt.md](archiv/DESIGN-alt.md) und gelten nicht mehr.

Neue Oberflächen halten sich an diese Regeln. Abweichungen nur nach Rücksprache mit dem Eigentümer.
Kein Maskottchen, keine fremden Namen oder Logos, keine Diagnose-Wörter (D-009).

## 1. Grundlagen (D-022)

`index.html` setzt fest `<html lang="de" data-theme="light">`. Es gibt **keinen Dunkelmodus** und keine
Umschaltung nach der Systemeinstellung. Regeln für `:root:not([data-theme="light"])` in `src/styles/` sind
Reste des Nacht-Designs und greifen nicht.

| Baustein | Festlegung | Token / Datei |
|---|---|---|
| Fläche | helles Blaugrau `#f1f2f9` | `--soft-bg`, `--n-bg` (`20-hell.css`) |
| Karten | Weiß, weicher Schatten, runde Ecken | `--soft-card`, `--soft-shadow` (`10-soft.css`) |
| Kopfband | Verlauf Violett `#5559c6` → Blau `#6fa0de`, unten rund; auf „Heute“ Datum mittig, runde Pfeile (44 px) links und rechts | `--band-1`, `--band-2` (`20-hell.css`) |
| Schrift | dunkelblau `#1f2b4d`; Nebentext `#5f6680` (mindestens 4,5:1 auf Weiß und auf `#e9ecf7`) | `--soft-ink`, `--soft-muted` (`10-soft.css`, `22-a-global.css`) |
| Überschriften, Knöpfe, Reiter, Chips | Handschrift **Shantell Sans**, fett | `--hand` (`09-sketch-premium.css`) |
| Fließtext | **Nunito** | `--font` (`01-tokens.css`) |
| Hauptknopf (Speichern, Weiter, Fertig) | dunkles Türkis `#1f7a70`, weiße Schrift (5,2:1) | `--soft-accent` (`22-a-global.css`) |
| Blau für Auswahl und aktive Reiter | `#4a68b5` | `--soft-blue` (`10-soft.css`) |
| Löschen, Fehlertexte | Rot `#b4472f` (5,4:1) | `--bad` (`22-a-global.css`) |
| Symbole | gezeichnete Linien (`Doodle`) | `src/components/Doodle.tsx` |

Reihenfolge der Stile: `src/styles/index.css`; spätere Dateien überschreiben frühere. Helle Werte für die
`--n-*`-Farben neuerer Bausteine stehen in `20-hell.css`, Lesbarkeit (Kontrast) in `22-a-global.css`,
Anpassungen je Bereich in `22-b-heute.css` bis `22-e-arzt-mehr.css`.

## 2. Bausteine

- **Bewertungen (D-035, ersetzt D-021):** überall dieselbe Richtung – **links gut (grün), rechts schlecht (rot)**.
  Befinden (Stimmung, Schlaf, Energie): „sehr gut … sehr schlecht“ mit Gesichtern; Beschwerden: „keine … stark“
  mit Punkten; Stärke 0–10 am Körper: 0 links, 10 rechts; Wirkungsbalken: „besser“ nach links, „schlechter“
  nach rechts; Legenden gut → schlecht. Unter jeder Taste das Wort (kleine Tasten: die Wörter der Enden).
  Angezeigte Farben links → rechts `#4FAF92` → `#8DBA5E` → `#E9C35A` → `#EE9A6B` → `#E06A78`
  (`LEVEL_COLORS` in `src/core/fields/levelLook.ts` ist schlecht → gut gespeichert), neutrale Skalen `#7A86A8`
  ohne Richtung. Punkte in Kacheln zeigen nur die Menge. Nur die Darstellung folgt der Richtung, gespeicherte
  Werte bleiben gleich.
- **Skala-Tasten** (`LevelButtons`, `17-skala.css`): gleich große Tasten mit Kante, leicht in der Stufen-Farbe
  getönt. Gewählt = Taste in der Stufen-Farbe gefüllt, Schrift dunkel `#141b33` (auf allen Stufen mindestens 4,7:1).
- **Tageskarte:** runder Symbolkreis links (leer: grau mit „+“, ausgefüllt: Kategoriefarbe), Titel fett,
  darunter Wert in Grau, rechts „•••“. Antippen öffnet ein Fenster von unten.
- **Fenster von unten:** Griff oben, Titel mittig, ✕ rechts, unten breiter Hauptknopf „Fertig“ (`--soft-accent`).
- **Auswahl-Wörter (Chips):** graue Rechtecke mit runden Ecken; gewählt = blau gefüllt (`--soft-blue`), weiße Schrift.
- **Listen (Suchen oder anlegen):** Suchfeld oben, darunter Liste mit Symbol links, Trennlinien.
- **Wirkungen:** Balken von der Mitte aus, Richtung als Wort („besser“/„schlechter“), Prozent in einer Zeile.
  Zusammenhänge, keine Ursachen (D-009).
- **Tab-Leiste unten:** weiß, fünf gleich breite Reiter über die ganze Breite, Symbol über Text; aktiv blau
  (`--soft-blue`) mit leicht blau getöntem Symbolfeld, inaktiv grau (`10-soft.css`).
- **Tippflächen:** mindestens 44 px hoch und breit; Prüfung bei 390 px Breite (Playwright, `e2e/`).

## 3. Ausnahmen

- **3D-Bühne** (`.body3d-stage`): bleibt dunkel, damit die Figur leuchtet – Indigo (`#1d2050` → `#121433`)
  mit hellem Lavendel `#b6baff` für Kanten und gewählte Knöpfe (`20-hell.css`). Eingabefelder außerhalb der
  Bühne nutzen das helle Farbschema (`22-a-global.css`).
- **Druck und Arztbericht:** immer schwarze Schrift auf weißem Papier, ohne Karten-Schatten und Tab-Leiste
  (`@media print` in `20-hell.css`, `19-arzt.css`, `21-p6-arzt.css`). Exportierte HTML-Dateien nutzen dieselben
  Stile mit `data-theme="light"` (`src/platform/save.ts`).

## Prüfen

Bei Oberflächenänderungen prüfen: helles Design, Druckansicht, 3D-Bühne und große Tippflächen.
Einen Dunkelmodus gibt es nicht; das Kriterium „Hell- und Dunkelmodus“ unter „Fertig“ in
[AGENTS.md](../AGENTS.md) passt der Eigentümer an (offene Frage). Kontraste prüfen die Abläufe `e2e/anzeige-*.spec.ts`,
den Druck `e2e/diary.spec.ts` („Drucken: schwarze Schrift auf weißem Papier“).
