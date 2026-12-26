import { Hint } from "./api";

type Size = { width: number; height: number };
/** Which part of the picture is drawn, and how large the result is */
type Frame = { x: number; y: number; from: Size; to: Size };

/** Draws the picture again as JPEG. This also removes the location stored in photos. */
async function redraw(
  file: File,
  frame: (image: Size) => Frame,
): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Hint("Dieses Bildformat kann der Browser nicht lesen.");
  });
  const { x, y, from, to } = frame(image);
  const canvas = document.createElement("canvas");
  canvas.width = to.width;
  canvas.height = to.height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, to.width, to.height);
  context.drawImage(
    image,
    x,
    y,
    from.width,
    from.height,
    0,
    0,
    to.width,
    to.height,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Hint("Das Bild ist beschädigt.")),
      "image/jpeg",
      0.88,
    ),
  );
}

const PORTRAIT = 512;
export const toPortrait = (file: File) =>
  redraw(file, ({ width, height }) => {
    const side = Math.min(width, height);
    return {
      x: (width - side) / 2,
      y: (height - side) / 2,
      from: { width: side, height: side },
      to: { width: PORTRAIT, height: PORTRAIT },
    };
  });

const LONG_SIDE = 1600;
export const toPhoto = (file: File) =>
  redraw(file, ({ width, height }) => {
    const scale = Math.min(1, LONG_SIDE / Math.max(width, height));
    return {
      x: 0,
      y: 0,
      from: { width, height },
      to: {
        width: Math.round(width * scale),
        height: Math.round(height * scale),
      },
    };
  });
