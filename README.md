# Mieteinander

WG-App mit Konten, Putzplan, Aufgaben, Erinnerungen, Einkaufsliste, WG-Kasse, Kalender, Kochplan, Mitessen, Reservierungen, Post und Paketen, Großputz und WG-Treffen, Dokumenten, Zählerständen, Bus, Wetter, Müllabfuhr, Geschäften in der Nähe und Veranstaltungen. React und TypeScript, dazu PocketBase als Server und Datenbank.

## Starten

1. [Docker Desktop](https://www.docker.com/products/docker-desktop/) installieren und öffnen.
2. `.env.example` nach `.env` kopieren und einen Einladungscode eintragen.
3. Im Projektordner `docker compose up -d --build` ausführen. Der erste Start dauert einige Minuten.
4. http://localhost:8091 öffnen und mit dem Code ein Konto anlegen.

Aktualisieren: neuen Stand holen und Schritt 3 wiederholen. Die Daten liegen im Docker-Volume `wg-data` und bleiben erhalten. Vorsicht: `docker compose down -v` löscht sie.

### Verwaltung

Die Verwaltungsoberfläche liegt unter http://localhost:8091/_/. Zugang anlegen:

```
docker compose exec app pocketbase superuser upsert deine@mail.de EIN-LANGES-PASSWORT --dir=/data
```

Dort lassen sich Sicherungen von Hand anlegen und Passwörter zurücksetzen, wenn es in der App niemand kann, zum Beispiel weil erst ein Konto besteht.

### Umzug auf einen Linux-Server

1. Auf dem Server [Docker Engine mit Compose](https://docs.docker.com/engine/install/) installieren.
2. Auf dem bisherigen Rechner im Projektordner die App anhalten und die Daten einpacken:

   ```
   docker compose stop
   docker compose run --rm app sh -c "cd /data && tar -czf backups/umzug.tar.gz --exclude=./backups ."
   ```

   Danach liegt `umzug.tar.gz` im Sicherungsordner.

3. Auf dem Server die App holen. Der Sicherungsordner gehört der Benutzer-ID 1000, weil die App ohne Administratorrechte läuft:

   ```
   git clone https://github.com/TGBox/Mieteinander.git && cd Mieteinander
   mkdir -p backups && sudo chown 1000 backups
   ```

4. `.env` vom bisherigen Rechner und `umzug.tar.gz` in `backups/` kopieren, zum Beispiel mit `scp`. In der `.env` auf dem Server `WG_BACKUP_DIR` leeren oder anpassen.
5. Daten auspacken und starten:

   ```
   docker compose build
   docker compose run --rm app sh -c "cd /data && tar -xzf backups/umzug.tar.gz"
   docker compose up -d
   ```

6. Wenn auf dem Server alles da ist, bleibt die App auf dem bisherigen Rechner aus. Sonst laufen zwei getrennte Stände.

### Handyzugriff mit HTTPS

Dafür ist [Tailscale](https://tailscale.com/) vorbereitet, ein privates Netz für eure Geräte. Die App bekommt eine HTTPS-Adresse, die nur Geräte in diesem Netz erreichen, auch von unterwegs. Am Router muss nichts geöffnet werden.

1. Bei Tailscale ein Konto anlegen und in der Verwaltung unter „DNS“ MagicDNS und HTTPS-Zertifikate einschalten. Der Name der Adresse steht danach in öffentlichen Zertifikatslisten.
2. `docker compose --profile handy up -d` ausführen.
3. `docker compose --profile handy logs tailscale` zeigt einen Link. Im Browser öffnen und den Server bestätigen. Danach in der Verwaltung beim Gerät `mieteinander` „Disable key expiry“ wählen, sonst muss man die Anmeldung regelmäßig erneuern.
4. Tailscale auf den Handys installieren und die Mitbewohner in das Netz einladen.
5. `https://mieteinander.<euer-netz>.ts.net` öffnen und zum Home-Bildschirm hinzufügen.

### Datensicherung

Jede Nacht um 3 Uhr (UTC) entsteht eine ZIP-Datei mit allen Daten und Fotos, sieben Stände bleiben erhalten. Sie liegen in `backups/` oder in dem Ordner, der in `WG_BACKUP_DIR` steht. Am besten liegt der auf einer anderen Festplatte. Die Dateien sind nicht verschlüsselt.

Wiederherstellen ersetzt alle aktuellen Daten durch den Stand der Sicherung:

```
docker compose stop app
docker compose run --rm app sh -c 'cd /data && unzip -tq backups/NAME.zip && rm -rf *.db* storage && unzip -oq backups/NAME.zip'
docker compose up -d
```

## So funktioniert der Putzplan

- Geplant werden die laufende und die nächsten drei Wochen.
- Eingeteilt wird, wer mindestens vier Tage der Woche da ist. Abwesenheiten trägt man unter „Unsere WG“ ein, mit oder ohne Enddatum.
- Jede Person bekommt den Raum, den sie am längsten nicht hatte. Sind mehr Leute da als Räume, hat reihum jemand frei. Sind es weniger, übernimmt jemand zwei.
- Reist jemand mitten in der Woche ab, werden nur die Dienste dieser Person neu verteilt. Wer dazukommt, ist ab der nächsten Woche dabei.
- Erledigtes und Getauschtes bleibt bei jeder Neuplanung stehen.
- Den eigenen Putzdienst gibt man unter „Aufgaben“ ab, indem man jemanden fragt, auf Wunsch im Tausch gegen einen Dienst dieser Person. Er wechselt erst, wenn sie zusagt. Einen fremden Dienst kann man ohne Rückfrage selbst übernehmen, die andere Person bekommt dann eine Mitteilung.

- Zu jedem Raum lassen sich unter „Aufgaben“ Unteraufgaben festlegen. Sie sind jede Woche neu offen und werden einzeln abgehakt. Erst wenn alle erledigt sind, gilt der Raum als geputzt.

Die Regeln stehen in `shared/planner.ts`, die Tests daneben.

## Benachrichtigungen

- Jede Person stellt unter „Dein Konto“ ein, woran sie erinnert wird, ab welcher Uhrzeit und in welcher Ruhezeit nichts kommen soll.
- Alles landet unter der Glocke in der App. Zusätzlich kann jedes Gerät Push-Nachrichten einschalten.
- Push geht nur über HTTPS oder auf dem Rechner, auf dem die App läuft (`localhost`). Auf dem iPhone muss die App auf dem Home-Bildschirm liegen.
- Die Termine der Müllabfuhr holt der Server in Ulm selbst, sobald die Anschrift eingetragen ist, und prüft sie täglich. Von Hand Eingetragenes bleibt dabei stehen.
- An die Müllabfuhr erinnert die App am Abend vorher. War der Server da aus, holt sie es bis 9 Uhr nach.

## WG-Kasse

- Wer das WG-Konto verwaltet, trägt den Kontostand ein und beantwortet Geldanfragen. Die App überweist nichts.
- Wer auf der Einkaufsliste Dinge abhakt und den Betrag einträgt, legt damit einen Kauf an. Vorräte bleiben danach stehen und lassen sich wieder als leer markieren.
- Vorräte und Posten auf der Einkaufsliste sind für die ganze WG oder nur für eine Person. Im Vorrat sehen alle, wem etwas gehört, ändern kann es nur diese Person. Persönliches auf der Einkaufsliste sieht nur sie selbst in der App.
- Einen Kassenzettel kann man Posten für Posten eintragen und jeden der WG oder sich selbst zuordnen. Nur der WG-Teil zählt in Kasse und Statistik. Persönliche Posten mit Preis zeigt der Server nur der Person, die sie eingetragen hat.
- Ein Einkaufsvorschlag ist angenommen, sobald mehr als die Hälfte der Anwesenden dafür ist. Wer die App verwaltet, kann das auf zwei Drittel oder alle umstellen.

- Regelmäßige Ausgaben trägt die App am fälligen Tag selbst als Kauf ein. War der Server aus, holt sie es nach. Tage vor dem Anlegen bleiben leer.

## Kochplan, Umfragen, regelmäßige Aufgaben

- Zutaten stehen zeilenweise beim Essen. Was fehlt, kommt mit einem Tipp auf die Einkaufsliste, ohne dass jede Zutat eine Mitteilung auslöst.
- Der nächste Termin einer regelmäßigen Aufgabe zählt ab dem Tag, an dem sie wirklich erledigt wurde. Auf Wunsch ist danach die nächste anwesende Person dran.
- Antworten einer Umfrage lassen sich nach dem Start nicht mehr ändern. Beenden und löschen kann sie nur, wer sie gestartet hat.

## Hinweise zu Hausregeln

- Unter „Infos“, „Regeln“ stehen die Regeln der WG. Dort kann man eine Person darauf hinweisen, dass sie eine Hausregel nicht eingehalten hat. Nur sie sieht den Hinweis und kann ihn löschen.
- Bei anonymen Hinweisen speichert der Server nicht, von wem sie sind, auch nicht in der Datenbank, den Sicherungen oder seinem Protokoll. Für die Grenze von fünf Hinweisen am Tag zählt er nur im Arbeitsspeicher mit, wie viele jemand verschickt hat.
- Wer den Server betreibt, könnte den Datenverkehr trotzdem mitlesen oder den Code ändern. Auch Uhrzeit und Wortwahl können jemanden verraten.

## Passwort vergessen

- Unter „Passwort vergessen?“ fordert man mit der E-Mail-Adresse einen Code an. Jemand anderes aus der WG erzeugt ihn unter „Unsere WG“ und gibt ihn persönlich weiter. E-Mails verschickt die App nicht.
- Der Code gilt 30 Minuten, einmal und für höchstens fünf Versuche. Danach sind alle Geräte dieses Kontos abgemeldet.
- Eine Person aus der WG könnte sich so Zugang zu einem fremden Konto verschaffen, aber nicht unbemerkt: Anfrage, Code und neues Passwort stehen bei allen in den Mitteilungen, auch wenn sie abgeschaltet sind, und wer den Code erzeugt hat, steht im Verlauf.
- Kann niemand einen Code erzeugen, zum Beispiel weil es erst ein Konto gibt, setzt man das Passwort auf dem Windows-Rechner zurück, auf dem die App läuft. Das neue Passwort gibt man dort verdeckt ein, alle Daten bleiben erhalten:

  ```
  powershell -ExecutionPolicy Bypass -File deploy/passwort-zuruecksetzen.ps1
  ```

## Miete

- Unter „Geld“, „Konto & Miete“ stehen die Posten der Miete, zu gleichen Teilen oder mit eigenem Betrag je Person. Daraus ergeben sich Gesamtmiete und Anteile.
- Sobald die Fälligkeit festgelegt ist, hakt jede Person ihren Anteil jeden Monat ab. Wer das WG-Konto verwaltet, kann das für alle tun. Die App erinnert jede Person an ihren Betrag.
- Ein Häkchen merkt sich den damaligen Betrag, auch wenn sich die Miete später ändert.

## Verwaltung in der App, Schlüssel, Mitbewohnersuche

- Unter „Unsere WG“, „Verwaltung“ steht, wer die App verwaltet und wann ein Vorschlag angenommen ist. Ändern können das nur diese Personen. Solange niemand festgelegt ist, ist es das älteste Konto.
- Die Regel gilt für Einkaufsvorschläge und die Mitbewohnersuche. Umfragen zählen nur Stimmen und haben kein festes Ergebnis.
- Unter „Schlüssel“ steht, wer welchen Schlüssel hat und wo Ersatz liegt. Gäste sehen das nicht.
- Die Mitbewohnersuche sammelt Interessenten, Besichtigungen und Stimmen. Anders als bei Einkäufen lässt sich die eigene Stimme auch nach dem Ergebnis noch ändern. Die Angaben fremder Personen löscht ihr am besten, sobald ihr euch entschieden habt.

## Rezepte

- Ein Rezept ist für alle sichtbar oder nur für die Person, die es angelegt hat. Wer den Server verwaltet, kann auch private lesen.
- Favoriten setzt jede Person für sich, bei gemeinsamen Rezepten sehen die anderen sie.

## Mitessen

- Unter „Einkauf“, „Mitessen“ sagt man den anderen, dass Essen fertig ist, auf Wunsch mit Bildern, Kennzeichnung und Zutaten. Die Zutaten kommen aus einem Rezept oder werden eingetippt. Ein privates Rezept bleibt dabei privat.
- Wer gerade da ist, bekommt eine Mitteilung. Passt das Essen nicht zu den eigenen Angaben oder fehlt die Kennzeichnung, steht das dabei.
- Gibt es eine Zahl an Portionen, nimmt der Server nicht mehr Zusagen an. Nach dem nächsten Tag steht das Essen unter „Zuletzt gekocht“.
- Ernährung, Unverträglichkeiten, Rauchen und Alkohol sind freiwillige Angaben in „Dein Konto“. Nur die Mitbewohner sehen sie, Gäste nicht.

## Post und Pakete

- Einmal am Tag hakt jemand ab, dass der Briefkasten geleert ist. Das steht auf der Startseite im Block „Post“. Wer die Startseite angepasst hat, blendet ihn dort selbst ein.
- Ein erwartetes Paket kündigt man mit Tag und Zeitraum an. Andere tragen ein, ob sie dann zuhause sind, und bestätigen, dass es angekommen ist.
- Für wen ein Brief oder Paket bereitliegt, bekommt eine Mitteilung, auf Wunsch mit Notiz und Fotos. Als abgeholt markiert es nur diese Person oder wer es eingetragen hat.

## Großputz, WG-Treffen und Aktivitäten

- Für jeden Termin gibt es drei Antworten: dabei, lieber ein anderer Tag, verhindert. Vorschlagen können alle, festlegen kann nur, wer eingeladen hat.
- Ein wiederkehrender Großputz bleibt auf demselben Wochentag. Der nächste wird drei Wochen vorher angekündigt.
- Danach schreiben alle, die zugesagt haben, die Zusammenfassung aus Stichpunkten, Texten und Bildern. Fehlt sie, erinnert die App bis zu dreimal daran. Beim Abschicken bekommen alle anderen eine Mitteilung in der App.
- Beim Planen legt man fest, wie lange die Zusammenfassung bleibt. Danach löscht der Server sie samt Bildern.
- Aktivitäten wie ein Filmabend funktionieren genauso und stehen unter „WG“, „Aktivitäten“. Veranstaltungen aus Ulm lassen sich von dort direkt der WG vorschlagen.
- Bei WG-Treffen können alle Punkte ergänzen und jeden Punkt kommentieren.

## Farben

- Unter „Dein Konto“ wählt jede Person ihre Farbe im Putzrad und an den Einträgen, die alle sehen, und die Farben der App, die nur sie selbst sieht.
- Zu helle oder zu dunkle App-Farben passt die App so weit an, dass Text lesbar bleibt.
- Hell, Dunkel oder Automatisch (wie das Gerät) stellt man ebenfalls unter „Dein Konto“ ein. Das gilt nur für das jeweilige Gerät. Gedruckt wird immer hell.

## Kalender-Abo und Gästezugang

- Der Kalender in der App und das Abo auf dem Handy zeigen dieselben Einträge: alles, was die ganze WG betrifft, dazu deine eigenen Putzdienste, Aufgaben, Verträge und Essen. Welche das sind, steht nur in `shared/agenda.ts`.
- Eine Abwesenheit ohne Ende gilt überall bis auf Weiteres. Im Handykalender reicht sie ein Jahr voraus und verlängert sich bei jedem Abruf.
- Beides sind geheime Links, die ohne Anmeldung funktionieren und sich jederzeit löschen lassen. Danach sind sie sofort ungültig.
- Der Gästezugang zeigt WLAN, Hausregeln, Adresse und Busse, sonst nichts. Man kann ihn auf dem eigenen Handy zeigen, scannen lassen oder als Aushang drucken.
- Beide Links gehen nur auf Geräten, die den Server erreichen. Google Kalender ruft Abos über das Internet ab und scheitert deshalb an einer privaten Adresse. Das iPhone und Apps wie ICSx⁵ fragen selbst nach.

## Waschen, Zähler, Dokumente

- Waschmaschine und Bad kann immer nur eine Person zur selben Zeit reservieren. Nach dem Waschen erinnert die App ans Abhängen, bis zu viermal im Abstand von einem Tag.
- Ab dem zweiten Zählerstand zeigt die App den Verbrauch. Ist ein Stand niedriger als der vorige, gilt der Zähler als getauscht.
- Unter „Verträge“ steht, wer welchen Vertrag abgeschlossen hat. An die Kündigungsfrist erinnert die App nur diese Personen, oder alle, wenn niemand eingetragen ist.
- Dokumente und Fotos öffnen nur angemeldete Personen, Profilbilder ausgenommen. Auf dem Server liegen sie unverschlüsselt.

## Daten von außen

| Dienst                                                                                   | Wofür                 | Lizenz                           |
| ---------------------------------------------------------------------------------------- | --------------------- | -------------------------------- |
| [SWU](https://api.swu.de/mobility/)                                                      | Abfahrten in Ulm      | CC0                              |
| [Open-Meteo](https://open-meteo.com/)                                                    | Wetter                | CC BY 4.0, nur nicht kommerziell |
| [Entsorgungsbetriebe Ulm](https://www.ebu-ulm.de/abfall/abfuhrkalender.php) über AWIDO   | Abfuhrtermine         | keine Angabe                     |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) über Overpass                   | Geschäfte in der Nähe | ODbL                             |
| [Stadt Ulm](https://datenhub.ulm.de/ckan/dataset/veranstaltungsdaten-in-ulm-und-neu-ulm) | Veranstaltungen       | CC0                              |

Was die Dienste über euch erfahren: Beim Abfuhrkalender ruft der Server die ganze Straßenliste ab und fragt dann die Termine eurer Straße. Für die Umgebung schickt er nur die Postleitzahl und eine auf etwa einen Kilometer gerundete Position, die Entfernungen rechnet er selbst aus. Bei der Stadt Ulm und der SWU fragt er ohne Anschrift. Wann er welchen Dienst fragt, steht in `pocketbase/pb_hooks/lib/outside.js`.

Die Haltestellen beim ersten Start kommen aus `WG_BUS_STOPS` in der `.env`. Danach ändert ihr sie in der App unter „Bus“.

## Entwickeln

```
npm install
npm test                # Regeln in shared/
npm run dev             # Oberfläche mit Live-Neuladen, braucht einen Server auf Port 8091
npm run lint
npm run format
npm run build
```

Die Servertests starten ein echtes PocketBase mit leerer Datenbank. `tests/ui.test.ts` bedient die App mit zwei Testkonten in einem echten Browser und braucht dafür Google Chrome oder mit `BROWSER_CHANNEL=msedge` Microsoft Edge. Mit installiertem Go (unter Windows heißt das Programm `pocketbase.exe`):

```
cd server && go build -o pocketbase . && cd ..
POCKETBASE_BIN=$PWD/server/pocketbase npm run test:server
```

| Ordner                      | Inhalt                                                          |
| --------------------------- | --------------------------------------------------------------- |
| `web/`                      | Oberfläche                                                      |
| `web/src/areas.ts`          | Bereiche und Reiter der Navigation                              |
| `shared/`                   | Rechenregeln ohne Oberfläche, von Server und Oberfläche genutzt |
| `server/`                   | PocketBase mit Versand von Push-Nachrichten                     |
| `pocketbase/pb_migrations/` | Tabellen und Rechte                                             |
| `pocketbase/pb_hooks/`      | Regeln, Protokoll, Erinnerungen, Daten von außen                |
| `tests/`                    | Servertests                                                     |
