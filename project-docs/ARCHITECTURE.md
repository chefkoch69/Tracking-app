# Architektur · Mein Befinden

Die bestehende React-/TypeScript-PWA bleibt ein modularer Monolith. Die App wird aus einem Repository gebaut. Fachlogik in `src/core/` arbeitet mit Daten. Browserzugriffe liegen an definierten Adaptergrenzen. Der bestehende LocalStorage-Adapter liegt noch in `core/model/storage.ts` neben der Schnittstelle.

| Verantwortung | Vorhandene Grundlage | Geplante Grenze |
| --- | --- | --- |
| Tracking, Tracker-Definitionen, Messgrößen, Beobachtungen | `core/model`, `core/fields`, `features/builder` | Feld-ID als Referenz. Gemeinsame Definition für Eingabe und Auswertung. |
| Check-ins, Ereignisse und Dashboard | `core/diary`, `features/today`, `features/entry` | Check-ins referenzieren Feld-IDs. Zeitpunkt, Tageswert und abgeleitete Zusammenfassung haben getrennte Semantik. Die Kartenanordnung bleibt derzeit gerätebezogen. |
| Körpermodell und Körperbeobachtungen | `core/body`, `features/body` | Regions-IDs bleiben über Darstellungen und Versionen stabil. |
| Erinnerungen und Gesundheitsintegrationen | Planung in `core/diary`, Plattformadapter in `src/platform`, Push im Worker | Zeitberechnungen und Parser im Kern. Berechtigungen, Netz und Gerätezugriff in Adaptern. |
| Auswertung, Experimente und Arztberichte | `core/analysis`, `core/diary/experiments.ts`, entsprechende Features | Berechnung im Kern, Darstellung und Export am Rand. Fehlende Werte bleiben fehlend. |
| Persistenz und Synchronisierung | `core/model/storage.ts`, Zustands-Store, Sync-Adapter, Worker mit D1 und KV | Lesekompatibilität und migrationssichere Formate. Abgleich per Revision. Lokale Erfassung bleibt bei fehlendem Netz verfügbar. |

## Regeln für Änderungen

- Bestehende Tracker-, Feld-, Eintrags- und Regions-IDs bei Umbenennung beibehalten. Label-Suchen gibt es noch in Vorlagen und Schnellabläufen. Neue Verknüpfungen verwenden IDs oder explizite stabile Rollen. Beim Umstellen werden vorhandene Werte über einen getesteten Fallback gelesen.
- Vor einem Formatwechsel Altbestand, Export/Import, Offline-Bearbeitung, Konflikte und Rückfall beschreiben. UI und Adapter hängen vom Kern ab. Neue Fachlogik bleibt frei von React sowie Browser- und Cloudflare-Objekten.
- Produktregeln und Release-Entscheidungen stehen in [PRODUCT](PRODUCT.md) und [DECISIONS](DECISIONS.md).

## Cloudflare-Umgebungen

| Umgebung | Ziel und Datenbindung | Stand |
| --- | --- | --- |
| Development | Vite lokal. Für Worker-Tests lokaler Runtime-Speicher mit eigenen lokalen D1-/KV-Dateien und Testpasswort. Ausschließlich synthetische Daten. | Web und automatisierte Worker-Tests vorhanden. |
| Staging | Eigener Worker mit eigener D1-Datenbank, eigenem KV und separaten Zugangsdaten. Auth, zwei Geräte, Offline-Sync, Backup/Restore und Rollback mit synthetischen Daten testen. | Geplant. Der statische Preview-PR ist zur UI-Prüfung gedacht. |
| Production | Worker `mein-befinden` mit den produktiven Anbindungen und Freigabe durch den Eigentümer. | Öffentlicher Login-Redirect bestätigt. Die ausgelieferte Commit-ID ist darüber nicht belegbar. |

Automatische PR-Prüfungen arbeiten mit Testdaten. Ein Preview darf keine Produktionsanbindung oder produktiven Zugangsdaten übernehmen. Eine eigene Staging-Konfiguration wird erst mit tatsächlich bereitgestellten isolierten Ressourcen verbunden.
