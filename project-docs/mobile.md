# Mein Befinden auf iOS und Android

Capacitor verpackt denselben React-Build wie die bestehende Web-App. Tracker, Eingabefelder, Tagebuch, vorhandene Check-ins, Körperkarte und Auswertungen nutzen denselben TypeScript-Code. Die Projekte liegen in `android/` und `ios/`. Die App-ID für diese Entwicklungsfassung lautet `app.meinbefinden.tracker`.

## Entwicklung

```sh
npm ci
npm run dev
npm test
npm run build:mobile
```

`build:mobile` erstellt die Web-Dateien und synchronisiert sie in beide native Projekte. Für einen Android-Gerätelauf in Android Studio das Projekt `android/` öffnen, SDK 36 und Java 21 bereitstellen und eine Debug-Konfiguration starten. Für iOS auf macOS das Projekt `ios/App/App.xcodeproj` in einem von Capacitor 8 unterstützten Xcode öffnen, das Swift-Paket auflösen und einen Simulator oder ein signiertes Gerät auswählen. Erforderlich für einen Store-Release sind eigene Signatur, Gerätefreigabe und Tests auf beiden Plattformen.

## Daten im Prototyp

Die native Hülle lädt die mitgelieferten Dateien lokal. Sie verwendet den bestehenden lokalen WebView-Speicher. Einträge der installierten Web-App und der nativen App liegen in jeweils eigenem Speicher. Übergabe ist über den bestehenden JSON-Export und -Import möglich. Große Datenmengen, native verschlüsselte Speicherung und Wiederherstellung müssen vor einer Freigabe mit Testdaten geprüft werden. Das Layout der Tageskarten bleibt als Bedienpräferenz auf dem jeweiligen Gerät.

## Nächste Entwicklungsabschnitte

1. Konfigurierbare Check-ins aus vorhandenen Feld-IDs. Das gleiche Feld kann in mehreren Fragebögen erscheinen. Tages- und Ereigniswerte brauchen eine klare Speicherregel.
2. Vier Körperansichten mit detaillierten, eigenständig gestalteten Regionen. Bestehende Regions-IDs bleiben gültig.
3. Trackerübergreifende Auswertungen nach Datentyp. Fehlende Daten bleiben fehlend. Stichprobe, Zeitversatz und Unsicherheit werden sichtbar.
4. HealthKit, Health Connect, Widgets und Erinnerungen über native Schnittstellen. Berechtigungen, Datenquellen und das Verhalten bei verweigerter Freigabe werden auf Geräten geprüft. Sprachfunktionen verwenden bis dahin die vorhandene Erkennung und Texteingabe.
5. Optionaler Cloud-Abgleich erst nach Tests für Konflikte, Wiederherstellung und Verschlüsselung. Der vorhandene Cloudflare-Worker bleibt ein separates Build-Ziel.

Die breitere Planung steht in der [Produktspezifikation](produktspezifikation.md).
