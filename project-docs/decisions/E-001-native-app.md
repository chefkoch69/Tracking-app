# E-001 · Native Apps für iOS und Android

**Ziel:** „Mein Befinden“ mobil installieren und später Gesundheitsdaten oder Widgets über Betriebssystem-Schnittstellen nutzen.

**Vorschlag von Codex:** Den [Capacitor-Entwurf #8](https://github.com/chefkoch69/Tracking-app/pull/8) als Option erhalten. Zunächst die Web-App freigeben und danach einen nativen Test auf je einem iOS- und Android-Gerät durchführen. Der Entwurf nutzt die bestehende React-Oberfläche und die vorhandene Fachlogik.

**Alternativen:** Bei der installierbaren Web-App bleiben. Oder native Apps priorisieren, wenn HealthKit, Health Connect oder Widgets den zusätzlichen Aufwand rechtfertigen.

**Aufwand und Daten:** Capacitor ist frei verfügbar. Store-Konten kosten regulär 99 USD pro Jahr bei Apple und 25 USD einmalig bei Google Play. Dazu kommen Signierung, Testgeräte, macOS- oder iOS-Build-Runner und Pflege beider Plattformen. Browser und App haben getrennte lokale Speicher und Sitzungen. Gemeinsamer Sync braucht einen definierten Anmelde- und Wiederherstellungsweg. Zum Gerätetest gehören Offline-Start, Import, Export, Diktat und die Behandlung verweigerter Berechtigungen.

**Einschätzung Claude:** Offen. Bitte Anmeldung, Sync und lokale Speicherung mitprüfen.

**Gemeinsame Empfehlung und Eigentümerentscheidung:** Offen.
