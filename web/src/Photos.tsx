import type { ChangeEvent } from "react";
import type { RecordModel } from "pocketbase";
import { Hint, pb } from "./api";
import { toPhoto } from "./image";
import { DeleteButton } from "./ui";
import type { Run } from "./useWg";

export type WithPhotos = RecordModel & { photos: string[] };

/** Smaller copies without the location stored in the originals */
export function shrink(files: File[], max: number): Promise<File[]> {
  if (files.length > max)
    throw new Hint(`Hier passen höchstens ${max} Fotos hinein.`);
  return Promise.all(
    files.map(async (file) => new File([await toPhoto(file)], "foto.jpg")),
  );
}

/** Small pictures that open in full size */
export function PhotoList({
  record,
  title,
  onDelete,
}: {
  record: WithPhotos;
  title: string;
  /** Without it the pictures cannot be deleted */
  onDelete?: (photo: string) => unknown;
}) {
  if (record.photos.length === 0) return null;
  return (
    <div className="photos">
      {record.photos.map((photo, i) => (
        <div key={photo}>
          <a
            href={pb.files.getURL(record, photo)}
            target="_blank"
            rel="noreferrer"
          >
            <img
              src={pb.files.getURL(record, photo, { thumb: "160x160" })}
              alt={`Foto ${i + 1} zu ${title}`}
            />
          </a>
          {onDelete && (
            <DeleteButton
              what={`Foto ${i + 1}`}
              onDelete={() => onDelete(photo)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function AddPhotos({
  record,
  max,
  run,
}: {
  record: WithPhotos;
  max: number;
  run: Run;
}) {
  const free = max - record.photos.length;
  async function add(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    await run(async () =>
      pb
        .collection(record.collectionName)
        .update(record.id, { "photos+": await shrink(files, free) }),
    );
    input.value = "";
  }
  if (free <= 0) return null;
  return (
    <label className="secondary file">
      Foto hinzufügen
      <input type="file" accept="image/*" multiple onChange={add} />
    </label>
  );
}
