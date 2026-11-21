import { supabase } from "./supabase";
import type { EntryType } from "./types";

// Everything uploaded to a case lives in this Supabase Storage bucket,
// in a folder named after the case: evidence/<case id>/<random id>-<file name>
export const BUCKET = "evidence";
export const MAX_PDF_BYTES = 20 * 1024 * 1024; // keep in sync with storage.sql
// Photos are shrunk before uploading, so they can start out much bigger
export const MAX_PHOTO_BYTES = 60 * 1024 * 1024;
export const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const TYPE_BY_EXT: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  pdf: "application/pdf",
};

// Windows sometimes hands over a file with no type, so fall back to its extension
function typeOf(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return TYPE_BY_EXT[ext] ?? "";
}

// Which kind of card a file becomes, or null if it isn't allowed
export function kindOf(file: File): Extract<EntryType, "image" | "pdf"> | null {
  const type = typeOf(file);
  if (type === "application/pdf") return "pdf";
  if (IMAGE_TYPES.includes(type)) return "image";
  return null;
}

// Checks a file before uploading; returns a message if it can't be used
export function problemWith(file: File): string | null {
  const kind = kindOf(file);
  if (!kind) {
    return /\.(heic|heif)$/i.test(file.name)
      ? `"${file.name}" is an iPhone HEIC photo, which browsers can't show. Export it as JPG first.`
      : `"${file.name}" isn't an image or PDF.`;
  }
  if (kind === "pdf" && file.size > MAX_PDF_BYTES) return `"${file.name}" is over 20 MB.`;
  if (kind === "image" && file.size > MAX_PHOTO_BYTES) return `"${file.name}" is over 60 MB.`;
  return null;
}

// "Dyatlov tent photo (2).JPG" -> "Dyatlov tent photo (2)"
export function titleFromName(name: string) {
  return name.replace(/\.[^.]+$/, "").trim() || "Untitled";
}

// ---------- Shrinking photos before upload ----------
// Phone and camera photos are often 5-15 MB, which is slow to upload and can
// make the upload fail partway. A polaroid on the board never needs more than
// ~2400px, so big photos are resized in the browser and saved as WebP.
// Re-saving also turns the photo upright (phones store rotation separately)
// and drops hidden details like the GPS location the photo was taken at.
const MAX_SIDE = 2400;
const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024;

async function shrinkPhoto(file: File): Promise<File> {
  if (typeOf(file) === "image/gif") return file; // would lose its animation

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file; // couldn't read it here; upload the original instead
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= SHRINK_ABOVE_BYTES) {
    bitmap.close();
    return file; // already small enough
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
}

export async function uploadEvidence(caseId: string, original: File): Promise<string> {
  const file = kindOf(original) === "image" ? await shrinkPhoto(original) : original;

  // Storage keys can't contain some characters, so keep names simple
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const path = `${caseId}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await supabase()
    .storage.from(BUCKET)
    .upload(path, file, { contentType: typeOf(file), upsert: false });
  if (error) {
    const reason = /failed to fetch|network/i.test(error.message)
      ? "the connection to Supabase dropped partway through. Check your internet and try again."
      : error.message;
    throw new Error(`Couldn't upload "${original.name}": ${reason}`);
  }
  return path;
}

export function fileUrl(path: string) {
  return supabase().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function removeFiles(paths: (string | null | undefined)[]) {
  const real = paths.filter((p): p is string => Boolean(p));
  if (real.length === 0) return;
  const { error } = await supabase().storage.from(BUCKET).remove(real);
  if (error) throw new Error(`Couldn't delete stored files: ${error.message}`);
}
