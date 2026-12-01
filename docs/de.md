# Klereo

Überwachen und steuern Sie Ihren Klereo-Connect-Pool aus Gladys: Wassertemperatur, pH-Wert, Redox, Filterdruck, Filtration, Licht, Heizung und Zusatzgeräte.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Klereo** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- **Benutzername** und **Passwort**: die Zugangsdaten Ihres Klereo-Connect-Kontos (connect.klereo.fr). Das Passwort wird als Geheimnis gespeichert, und nur sein SHA-1-Hash wird an Klereo gesendet, wie in der Klereo-Web-App.
- **Aktualisierungsintervall**: wie oft der Pool gelesen wird, in Sekunden. Klereo aktualisiert seine Daten alle 10 Minuten und warnt, dass zu häufige Abfragen gesperrt werden können; das Minimum ist daher 600 s.

Klicken Sie auf **Verbindung testen**, um das Konto zu prüfen. Die Integration benötigt Internet (nur Cloud): Klereo Connect hat keine lokale API.

## Verwendung

Öffnen Sie **Erkennung** und fügen Sie Ihren Pool hinzu: ein Gerät pro Pool, mit

- schreibgeschützten Sensoren: Wasser-, Luft- und Technikraumtemperatur, pH, Redox und Filterdruck (soweit Ihre Box sie hat);
- Schaltern: Beleuchtung, Filtration, Heizung und Zusatzgeräte. Ein Schalter setzt den Ausgang manuell auf Ein oder Aus. Die Ausgänge pH-Korrektur, Desinfektion, Flockung und Hybrid-Desinfektion sind schreibgeschützt: Klereo verweigert ihre Steuerung unterhalb eines Profi-Kontos.

## Szenen und Dashboards

- **Auslöser „Pool-Warnung ausgelöst“**: wird gesendet, wenn Klereo eine neue Warnung meldet. Filter nach Pool und Warncode; Variablen `code` und `pool_name`.
- **Aktion „Pool-Ausgang schalten“**: schaltet Licht, Filtration, Heizung oder ein Zusatzgerät ein oder aus; Ausgabe `applied`.
- **Aktion „Pool aktualisieren“**: liest den Pool sofort (höchstens einmal pro Minute); Ausgabe `probes`.
- **Widget „Poolstatus“**: Wassertemperatur, pH und Redox (live), Filtration, Anzahl der Warnungen, eine Licht-Taste und eine Aktualisieren-Taste. Wählen Sie den Pool in den Widget-Einstellungen.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder öffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-klereo/issues).

Diese Integration ist nicht mit Klereo verbunden; sie nutzt dasselbe Cloud-Protokoll wie die Klereo-Connect-Web-App.
