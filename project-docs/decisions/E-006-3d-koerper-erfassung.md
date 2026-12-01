# E-006 · 3D-Körperkarte und Beschwerdeerfassung

Bezug: FB-03/04 und Aufgabe #30. Ziel ist eine schnell auswählbare, nach Körperseite und Region nachvollziehbare Beobachtung. Die Modellvariante und der Exportweg stehen in E-005.

| Aufgabe | Verhalten und Abnahme | Stand |
| --- | --- | --- |
| Drehen | Horizontaler und vertikaler Fingerweg ergeben eine gemeinsame Rotation. Ziehen wählt keine Region. Nach Wechsel der vorgegebenen Ansicht wird erst nach Ende der Drehung ausgewählt. | Implementiert und mit echten Touch-Ereignissen im mobilen Browser geprüft |
| Zoomen und Ausschnitt | Zwei Finger zoomen und verschieben. Knöpfe öffnen Beine oder den gewählten Fuß, die Auswahl liefert eine Nahaufnahme statt nur einer größeren Gesamtfigur. „Ganze Figur“ setzt Abstand und Neigung zurück. | Implementiert. Fuß-Nahaufnahme und Auswahl am Modell geprüft |
| Körperregion | Erst die Oberfläche treffen, dann die passende Regions-ID bestimmen. Seite und Vorder-/Rückseite beachten. Bei kleineren Stellen gibt es zusätzlich beschriftete Tasten, damit sie auch ohne präzise Geste auswählbar sind. | Knie, Kniekehle, Handgelenk und einzelne Zehen geprüft. Weitere Feinregionen folgen nach Kalibrierung |
| Umstände | Mehrfachauswahl und eigener Text. Eingegebener Text bleibt beim Weitergehen erhalten und wird auch bei direktem Speichern übernommen. Gleiche Angaben werden innerhalb einer Auswahl nicht doppelt hinzugefügt. | Implementiert |
| Begleitbeschwerden | Mehrfachauswahl, eigene Bezeichnung und Schnellwahl für kalte Hände, kalte Füße und allgemeines Kälteempfinden. Angaben werden mit der Beschwerde gespeichert. | Implementiert und mit einem Rückenschmerz-Beispiel geprüft |
| Wiederfinden | Der Verlauf der ausgewählten Körperstelle zeigt Stärke, Qualität, Umstände, Begleitbeschwerden und Notiz. Die bestehenden Datensätze und Regions-IDs bleiben lesbar. | Implementiert. Neuladen und Wiederfinden von Freitext sowie Begleitbeschwerden im Browsertest |
| Korrigieren | Körperbeobachtung im Verlauf gezielt öffnen und Region, Stärke, Umstände oder Begleitbeschwerden ändern. Zeitstempel und andere Beobachtungen desselben Eintrags behalten. | Offen |
| Weitere anatomische Details | Hände und Gesicht zuerst anhand sichtbarer Modell-Landmarken kalibrieren. Feinregionen additiv ergänzen, alte allgemeine Regionen erhalten. Pro Teilansicht sind Stelle, Seite und historische Beobachtungen zu prüfen. | Offen |
| Geräteabnahme | Online-Vorschau ohne Produktionsbindungen, synthetische Einträge, 390-px-Ansicht und echter Test mit Safari auf dem iPhone. Modellgröße, Reaktionszeit beim Drehen und Lesbarkeit im Dunkelmodus überprüfen. | Chromium automatisiert. Echtes iPhone ausstehend |

Die großen beschrifteten Tasten sind die Alternative zur kleinen Trefferfläche am Mesh. Für Bedienelemente dient [W3C-Technik C44](https://www.w3.org/WAI/WCAG21/Techniques/css/C44) als Maßstab. Die Pointer-Ereignisse werden nur im Modellfenster verarbeitet, sodass die App außerhalb des Modells normal scrollt. [Pointer-Gesten](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events/Pinch_zoom_gestures)

Das knapp 488 kB große GLB bleibt beim Einstieg unverändert. Nahaufnahmen dürfen innerhalb des Pixelbudgets schärfer gerendert werden. Umstände und Begleitbeschwerden verwenden die vorhandenen Listen einer Körperbeobachtung. Es ist keine Datenmigration nötig. Die App speichert die Angaben als Beobachtungen und leitet daraus keine Ursache oder Diagnose ab.
