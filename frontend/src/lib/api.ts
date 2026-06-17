import { VisionResult } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function identifyProduct(file: File): Promise<VisionResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${API_URL}/api/vision/identify`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error("Erreur identification produit");
  return res.json();
}

export async function transcribeAudio(blob: Blob): Promise<{ texte: string }> {
  const form = new FormData();
  form.append("file", blob, "audio.webm");
  const res = await fetch(`${API_URL}/api/speech/transcribe`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error("Erreur transcription vocale");
  return res.json();
}

export function compressImage(file: File, maxSize = 800, quality = 0.7): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let { width, height } = img;
      if (width > height) {
        if (width > maxSize) {
          height = (height * maxSize) / width;
          width = maxSize;
        }
      } else if (height > maxSize) {
        width = (width * maxSize) / height;
        height = maxSize;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas non supporté"));
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (blob) resolve(blob);
          else reject(new Error("Compression échouée"));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => reject(new Error("Image invalide"));
    img.src = url;
  });
}
