"use client";

// Phone photos are often 4-12 MB. Re-encoding to a 2200px JPEG keeps
// documents readable at a fraction of the upload on mobile data. Anything the
// browser can't decode (e.g. HEIC outside Safari) is sent as it is.
export type Jpeg = { blob: Blob; width: number; height: number };

export async function toJpeg(file: Blob, maxSide = 2200, quality = 0.85): Promise<Jpeg | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    return blob ? { blob, width, height } : null;
  } catch {
    return null;
  }
}

// For a single photo upload: the compressed JPEG when that is smaller.
export async function prepareImage(file: File): Promise<{ blob: Blob; name: string }> {
  if (!file.type.startsWith("image/")) return { blob: file, name: file.name };
  const jpeg = await toJpeg(file);
  if (!jpeg || jpeg.blob.size >= file.size) return { blob: file, name: file.name };
  return { blob: jpeg.blob, name: file.name.replace(/\.[^.]+$/, "") + ".jpg" };
}
