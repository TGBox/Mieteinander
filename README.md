# Mieteinander

WG-App mit Konten, Putzplan, Abwesenheiten und Aufgaben. React und TypeScript, dazu PocketBase als Server und Datenbank.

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

Dort lassen sich Passwörter zurücksetzen und Sicherungen herunterladen. PocketBase sichert jede Nacht um 3 Uhr (UTC) und behält sieben Stände, allerdings auf demselben Rechner.

## So funktioniert der Putzplan

- Geplant werden die laufende und die nächsten drei Wochen.
- Eingeteilt wird, wer mindestens vier Tage der Woche da ist. Abwesenheiten trägt man unter „Unsere WG“ ein, mit oder ohne Enddatum.
- Jede Person bekommt den Raum, den sie am längsten nicht hatte. Sind mehr Leute da als Räume, hat reihum jemand frei. Sind es weniger, übernimmt jemand zwei.
- Reist jemand mitten in der Woche ab, werden nur die Dienste dieser Person neu verteilt. Wer dazukommt, ist ab der nächsten Woche dabei.
- Erledigtes und Getauschtes bleibt bei jeder Neuplanung stehen.

Die Regeln stehen in `shared/planner.ts`, die Tests daneben.

## Entwickeln

```
npm install
npm test                # Rotation
npm run dev             # Oberfläche mit Live-Neuladen, braucht einen Server auf Port 8091
npm run lint
npm run format
npm run build
```

Die Servertests starten ein echtes PocketBase: `POCKETBASE_BIN=/pfad/zu/pocketbase npm run test:server`

| Ordner                      | Inhalt                                                         |
| --------------------------- | -------------------------------------------------------------- |
| `web/`                      | Oberfläche                                                     |
| `shared/`                   | Rotation und Datumsrechnung, von Server und Oberfläche genutzt |
| `pocketbase/pb_migrations/` | Tabellen und Rechte                                            |
| `pocketbase/pb_hooks/`      | Einladungscode, Protokoll, Planung                             |
| `tests/`                    | Servertests                                                    |
