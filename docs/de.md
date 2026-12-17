# LichtBlick

Verträge und dynamische Strompreise von LichtBlick im Viertelstundentakt.

## Installation

Öffne in Gladys **Integrationen** und dann den Store für externe Integrationen. Suche **LichtBlick** und klicke auf **Installieren**. Warte, bis der Container gestartet ist.

## Konfiguration

Öffne den Tab **Konfiguration** und gib E-Mail und Passwort deines LichtBlick-Kundenkontos ein (nur Deutschland). Mit **LichtBlick-Anmeldung testen** prüfst du sie. Optionale Einstellungen: eine Vertragsnummer (leer = alle Stromverträge), die Schwelle für günstige Preise in EUR/kWh und das Aktualisierungsintervall.

Die Integration nutzt denselben Cloud-Dienst wie die LichtBlick-App. Er ist inoffiziell und LichtBlick kann ihn jederzeit ändern. Dein Passwort bleibt im Container der Integration und wird nie protokolliert.

## Nutzung

Jeder Stromvertrag wird zu einem Gerät mit sechs Preissensoren in EUR/kWh: aktueller Preis, nächster Preis, Durchschnitt, niedrigster und höchster Preis des Tages sowie Durchschnitt von morgen (verfügbar, sobald LichtBlick die Preise für morgen veröffentlicht, meist nachmittags). Die Preise werden standardmäßig alle 15 Minuten gelesen.

## Szenen und Dashboards

**Auslöser:** _Preis unter Schwelle_ (der aktuelle Preis ist gerade unter deine Schwelle gefallen) und _Preise für morgen verfügbar_.

**Aktion:** _Preise aktualisieren_ liest die Preise sofort und liefert den aktuellen Preis und die Anzahl der Zeitfenster.

**Widget:** _Strompreise_ zeigt den aktuellen und nächsten Preis sowie den niedrigsten und höchsten Preis des Tages.

## Hilfe

Eine Frage oder ein Problem? Frage im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffne ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-lichtblick/issues).
