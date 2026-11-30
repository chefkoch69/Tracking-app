# E-004 Funktionen und Darstellung nach den Vorbild-Screenshots

**Auftrag des Eigentümers (30.11.):** Erst einmal nur App-Funktionen und Darstellung. Datenschutz und Passwort kommen später. Funktionen und Design aus den Screenshots (Bearable u. a.) übernehmen. Übernommen werden nur Ideen, keine Marken, Maskottchen oder Bezahl-Elemente.

## Schon vorhanden (nicht neu bauen)
- Wochenleiste mit Stimmung je Tag
- einklappbare Tageskarten
- Beschwerden mit Stufen, „Keine Beschwerden“
- Schlaf- und Energie-Karte, Messwerte, „Tag abschließen“
- Wirkungen (Liste und Raster, selber/nächster Tag)
- Schmerz Schritt für Schritt (Wo → Stärke → Art → Auslöser → Notiz/Schub)
- Körperfigur mit 4 Seiten, Suchen oder anlegen, Einrichtung mit Bereichen, Wetter, Laborwerte

## Lücken → Plan

| # | Funktion (Vorbild) | Was genau | Wer |
|---|---|---|---|
| A | **Verläufe / Trends** | eigene Grafiken zusammenstellen („+ Grafik“), Zeitraum 7/30/90 Tage, Tage mit einem Einfluss in der Grafik markieren („Faktor-Aufschlüsselung“) | Claude (neue Seite) |
| B | **Stimmung genauer** | Gefühle antippen (froh, gestresst, erschöpft …) + Notiz; mehrere Stimmungen am Tag mit Uhrzeit | Claude: Datenmodell · ChatGPT: Karte |
| C | **Einflüsse mit Stärke und Gruppen** | z. B. „Stress – mittel“, Gruppen „Bewegung / Lebensstil / Essen“ | Claude: Datenmodell · ChatGPT: Karte |
| D | **Schlaf** | Schlafdauer mit −/+ (wenn kein Armband), Schlaf-Einflüsse (Handy im Bett, Koffein spät, Alkohol) | ChatGPT |
| E | **Messwerte als Liste** | je Wert ein „+“, „Anderen Wert hinzufügen“ | ChatGPT |
| F | **Dankbarkeit / Positives** | kleine Karte für Gutes am Tag (der Eigentümer wollte auch Positives festhalten) | ChatGPT |
| G | **Einrichtung** | Wie ausführlich willst du tracken? (wenig/mittel/viel → Zahl der Karten); Was könnte auslösen? (Bewegung, Stress, Alkohol, Koffein, Arbeit, + eigene); Vorschau, wie Wirkungen aussehen | Claude |
| H | **Körper** | Figur wählbar (Mann/Frau/neutral), Stelle ausblenden, Liste „markierte Stellen“ mit Entfernen | Claude, nach Merge von #9 (BodyFigure) |
| I | **Plan** (Ziele/Experimente) | später | – |

**Bewusst nicht:**
- 3D-Körper: schwer, langsam auf dem Handy, braucht ein fremdes Modell.
- Maskottchen, Premium-Werbung.

## Navigation (Vorschlag)
Unten: Heute · Verlauf · Körper · **Trends & Wirkungen** · Mehr. „Ausprobieren“ wandert nach „Mehr“ bzw. später in „Plan“.

## Einschätzung Claude
- A und G sind eigene Dateien und kollidieren nicht mit PR #9. Ich fange damit an.
- B und C brauchen eine kleine Erweiterung des Datenmodells: `DayNote.feelings`, Stärke je Einfluss. Die stimme ich vorher hier mit ChatGPT ab.

## Einschätzung ChatGPT
(offen)

## Entscheidung Eigentümer
Auftrag „übernimm Funktionen und Design“ erteilt (30.11.). Einzelpunkte können jederzeit gestrichen werden.
