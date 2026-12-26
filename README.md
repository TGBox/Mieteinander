# Mieteinander

WG-App mit Konten, Putzplan, Aufgaben, Erinnerungen, WG-Kasse, wichtigen Infos, Bus und Wetter. React und TypeScript, dazu PocketBase als Server und Datenbank.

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

Dort lassen sich Passwörter zurücksetzen und Sicherungen von Hand anlegen.

### Auf einem Server

Voraussetzung sind Docker mit Compose und Git. Unter Linux den Sicherungsordner vor dem ersten Start anlegen, weil die App ohne Administratorrechte hineinschreibt:

```
git clone https://github.com/TGBox/Mieteinander.git && cd Mieteinander
mkdir -p backups && sudo chown 1000 backups
```

Dann `.env` anlegen und starten wie oben. Bestehende Daten kommen als Sicherung mit, siehe unten.

### Handyzugriff mit HTTPS

Dafür ist [Tailscale](https://tailscale.com/) vorbereitet, ein privates Netz für eure Geräte. Die App bekommt eine HTTPS-Adresse, die nur Geräte in diesem Netz erreichen, auch von unterwegs. Am Router muss nichts geöffnet werden.

1. Bei Tailscale ein Konto anlegen und in der Verwaltung unter „DNS“ MagicDNS und HTTPS-Zertifikate einschalten. Der Name der Adresse steht danach in öffentlichen Zertifikatslisten.
2. `docker compose --profile handy up -d` ausführen.
3. `docker compose --profile handy logs tailscale` zeigt einen Link. Im Browser öffnen und den Server bestätigen.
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

Die Regeln stehen in `shared/planner.ts`, die Tests daneben.

## Benachrichtigungen

- Jede Person stellt unter „Dein Konto“ ein, woran sie erinnert wird, ab welcher Uhrzeit und in welcher Ruhezeit nichts kommen soll.
- Alles landet unter der Glocke in der App. Zusätzlich kann jedes Gerät Push-Nachrichten einschalten.
- Push geht nur über HTTPS oder auf dem Rechner, auf dem die App läuft (`localhost`). Auf dem iPhone muss die App auf dem Home-Bildschirm liegen.
- An die Müllabfuhr erinnert die App am Abend vorher. War der Server da aus, holt sie es bis 9 Uhr nach.

## WG-Kasse

- Wer das WG-Konto verwaltet, trägt den Kontostand ein und beantwortet Geldanfragen. Die App überweist nichts.
- Wer auf der Einkaufsliste Dinge abhakt und den Betrag einträgt, legt damit einen Kauf an. Vorräte bleiben danach stehen und lassen sich wieder als leer markieren.
- Ein Einkaufsvorschlag ist angenommen, sobald mehr als die Hälfte der Anwesenden dafür ist.

## Daten von außen

| Dienst                                | Wofür            | Lizenz                           |
| ------------------------------------- | ---------------- | -------------------------------- |
| [SWU](https://api.swu.de/mobility/)   | Abfahrten in Ulm | CC0                              |
| [Open-Meteo](https://open-meteo.com/) | Wetter           | CC BY 4.0, nur nicht kommerziell |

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

Die Servertests starten ein echtes PocketBase mit leerer Datenbank. Mit installiertem Go (unter Windows heißt das Programm `pocketbase.exe`):

```
cd server && go build -o pocketbase . && cd ..
POCKETBASE_BIN=$PWD/server/pocketbase npm run test:server
```

| Ordner                      | Inhalt                                                          |
| --------------------------- | --------------------------------------------------------------- |
| `web/`                      | Oberfläche                                                      |
| `shared/`                   | Rechenregeln ohne Oberfläche, von Server und Oberfläche genutzt |
| `server/`                   | PocketBase mit Versand von Push-Nachrichten                     |
| `pocketbase/pb_migrations/` | Tabellen und Rechte                                             |
| `pocketbase/pb_hooks/`      | Regeln, Protokoll, Erinnerungen, Daten von außen                |
| `tests/`                    | Servertests                                                     |
