import type { ChangeEvent } from "react";
import { localToday } from "../../shared/dates";
import { usage } from "../../shared/meters";
import { Cards } from "./Cards";
import { type HouseDocument, Hint, type Meter, pb } from "./api";
import { type Field, RecordCard, RecordForm } from "./forms";
import { toPhoto } from "./image";
import { DeleteButton, fullDay, shortDay } from "./ui";
import type { Run, Wg } from "./useWg";

const MAX_FILES = 10;
const DOCUMENT: Field[] = [
  {
    name: "title",
    label: "Was ist es?",
    required: true,
    max: 100,
    placeholder: "z. B. Mietvertrag, Rechnung Waschmaschine",
  },
  { name: "note", label: "Notiz (optional)", type: "area", max: 500 },
  {
    name: "deadline",
    label: "Frist (optional), z. B. Kündigung oder Garantieende",
    type: "date",
  },
  {
    name: "remind_days",
    label: "Vor der Frist erinnern",
    type: "pick",
    options: [
      [1, "1 Tag vorher"],
      [7, "1 Woche vorher"],
      [14, "2 Wochen vorher"],
      [30, "1 Monat vorher"],
      [90, "3 Monate vorher"],
    ],
  },
];
const METER: Field[] = [
  {
    name: "title",
    label: "Welcher Zähler?",
    required: true,
    max: 80,
    placeholder: "z. B. Strom, Kaltwasser Bad",
  },
  {
    name: "number",
    label: "Zählernummer (steht auf dem Gerät)",
    max: 60,
  },
  { name: "place", label: "Wo ist er?", max: 80, placeholder: "z. B. Keller" },
  {
    name: "unit",
    label: "Einheit",
    type: "choice",
    options: [
      ["kWh", "kWh (Strom, Wärme)"],
      ["m³", "m³ (Wasser, Gas)"],
      ["Einheiten", "Einheiten (Heizkostenverteiler)"],
    ],
  },
];
const READING: Field[] = [
  {
    name: "value",
    label: "Stand",
    type: "number",
    required: true,
    placeholder: "z. B. 1234,5",
  },
  { name: "day", label: "Abgelesen am", type: "date", required: true },
];
const SHOWN = 6;

const amount = (value: number) =>
  value.toLocaleString("de-DE", { maximumFractionDigits: 3 });

/** The files are protected, so every download needs a short-lived token. */
async function download(document: HouseDocument, file: string) {
  const token = await pb.files.getToken();
  window.location.assign(
    pb.files.getURL(document, file, { token, download: true }),
  );
}

/** "Mietvertrag_k3j2h1.pdf" without the part the server adds */
const fileName = (file: string) => file.replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1");

function DocumentRow({
  document: d,
  run,
}: {
  document: HouseDocument;
  run: Run;
}) {
  const update = (values: Record<string, unknown>) =>
    run(() => pb.collection("documents").update(d.id, values));

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    await run(async () => {
      if (d.files.length + files.length > MAX_FILES)
        throw new Hint(`Hier passen höchstens ${MAX_FILES} Dateien hinein.`);
      const values = new FormData();
      for (const file of files)
        if (file.type === "application/pdf") values.append("files+", file);
        else values.append("files+", await toPhoto(file), "foto.jpg");
      await pb.collection("documents").update(d.id, values);
    });
    input.value = "";
  }

  return (
    <div className="grow gap">
      <b>{d.title}</b>
      {d.note && <small className="lines">{d.note}</small>}
      {d.deadline && (
        <small className={d.deadline < localToday() ? "late" : ""}>
          Frist: {fullDay(d.deadline)}{" "}
          <button
            className="link small"
            onClick={() => update({ deadline: "" })}
          >
            Frist erledigt
          </button>
        </small>
      )}
      {d.files.map((file) => (
        <div className="row" key={file}>
          <button className="link" onClick={() => run(() => download(d, file))}>
            {fileName(file)}
          </button>
          <DeleteButton
            what={fileName(file)}
            onDelete={() => update({ "files-": [file] })}
          />
        </div>
      ))}
      {d.files.length < MAX_FILES && (
        <div className="buttons">
          <label className="secondary file">
            Datei hinzufügen
            <input
              type="file"
              accept="application/pdf,image/*"
              multiple
              onChange={addFiles}
            />
          </label>
        </div>
      )}
    </div>
  );
}

function MeterRow({ meter: m, wg, run }: { meter: Meter; wg: Wg; run: Run }) {
  const readings = wg.readings.filter((r) => r.meter === m.id);
  const used = usage(readings);
  return (
    <div className="grow gap">
      <b>{m.title}</b>
      <small>
        {[m.number && `Nr. ${m.number}`, m.place].filter(Boolean).join(" · ")}
      </small>
      {readings.slice(0, SHOWN).map((r) => {
        const period = used.find((u) => u.until === r.day);
        return (
          <div className="row" key={r.id}>
            <div className="grow">
              <span>
                {amount(r.value)} {m.unit}
              </span>
              <small>
                {fullDay(r.day)}
                {period &&
                  `, ${amount(period.used)} ${m.unit} seit ${shortDay(period.from)} (${period.perDay.toLocaleString("de-DE", { maximumFractionDigits: 2 })} am Tag)`}
              </small>
            </div>
            <DeleteButton
              what={`Stand vom ${shortDay(r.day)}`}
              onDelete={() => run(() => pb.collection("readings").delete(r.id))}
            />
          </div>
        );
      })}
      <details>
        <summary>Stand eintragen</summary>
        <RecordForm
          fields={READING}
          initial={{ day: localToday() }}
          onSave={(values) =>
            run(async () => {
              if (readings.some((r) => r.day === values.day))
                throw new Hint("Für diesen Tag gibt es schon einen Stand.");
              await pb
                .collection("readings")
                .create({ ...values, meter: m.id });
            })
          }
        />
      </details>
    </div>
  );
}

export function Documents({ wg, run }: { wg: Wg; run: Run }) {
  return (
    <Cards>
      <RecordCard
        title="Dokumente und Fristen"
        collection="documents"
        rows={wg.documents}
        fields={DOCUMENT}
        defaults={{ remind_days: 30 }}
        run={run}
        nameOf={(d) => d.title}
        add="Dokument hinzufügen"
        empty="Mietvertrag, Rechnungen, Garantien: alles an einem Ort, mit Erinnerung vor der Frist."
        render={(d) => <DocumentRow document={d} run={run} />}
      >
        <p className="muted">
          Alle in der WG können diese Dokumente öffnen. PDF-Dateien und Fotos
          fügst du nach dem Speichern hinzu.
        </p>
      </RecordCard>
      <RecordCard
        title="Zählerstände"
        collection="meters"
        rows={wg.meters}
        fields={METER}
        run={run}
        nameOf={(m) => m.title}
        add="Zähler hinzufügen"
        empty="Lege eure Zähler mit Nummer an. Ab dem zweiten Stand siehst du den Verbrauch."
        render={(m) => <MeterRow meter={m} wg={wg} run={run} />}
      />
    </Cards>
  );
}
