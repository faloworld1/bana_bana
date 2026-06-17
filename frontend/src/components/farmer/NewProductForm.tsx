"use client";

import { useRef, useState } from "react";
import { compressImage, identifyProduct, transcribeAudio } from "@/lib/api";
import { WOLOF } from "@/lib/i18n";
import { VisionResult } from "@/lib/types";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";

export default function NewProductForm() {
  const { profile } = useAuth();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [identifying, setIdentifying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [form, setForm] = useState({
    nom: "",
    categorie: "legumes",
    prix_kg: "",
    quantite: "",
    localisation: profile?.commune || "",
    commune: profile?.commune || "",
  });

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
    setIdentifying(true);
    setError("");
    try {
      const compressed = await compressImage(file);
      const compressedFile = new File([compressed], "photo.jpg", { type: "image/jpeg" });
      const result: VisionResult = await identifyProduct(compressedFile);
      setForm((f) => ({
        ...f,
        nom: result.nom_wolof || result.nom,
        categorie: result.categorie,
      }));
    } catch {
      setError("Identification échouée — remplissez manuellement");
    } finally {
      setIdentifying(false);
    }
  };

  const startVoice = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => chunksRef.current.push(e.data);
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stream.getTracks().forEach((t) => t.stop());
        try {
          const { texte } = await transcribeAudio(blob);
          if (texte) setForm((f) => ({ ...f, nom: texte }));
        } catch {
          setError("Reconnaissance vocale indisponible");
        }
        setRecording(false);
      };
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone non accessible");
    }
  };

  const stopVoice = () => mediaRecorderRef.current?.stop();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !photo) {
      setError("Jël nataal bi laaj!");
      return;
    }
    setSubmitting(true);
    setError("");
    const supabase = createClient();

    try {
      const compressed = await compressImage(photo);
      const path = `${profile.id}/${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("product-photos")
        .upload(path, compressed, { contentType: "image/jpeg" });

      if (uploadErr) throw uploadErr;

      const { data: urlData } = supabase.storage
        .from("product-photos")
        .getPublicUrl(path);

      const { error: insertErr } = await supabase.from("products").insert({
        user_id: profile.id,
        nom: form.nom,
        categorie: form.categorie,
        prix_kg: parseFloat(form.prix_kg),
        quantite: parseFloat(form.quantite),
        localisation: form.localisation,
        commune: form.commune,
        photo_url: urlData.publicUrl,
        statut: "disponible",
      });

      if (insertErr) throw insertErr;
      router.push("/agriculteur");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : WOLOF.error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 pb-24">
      {error && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl text-sm">{error}</div>
      )}

      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="w-full aspect-video bg-bana-green/10 border-2 border-dashed border-bana-green rounded-2xl flex flex-col items-center justify-center gap-2 active:bg-bana-green/20"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="w-full h-full object-cover rounded-2xl" />
        ) : (
          <>
            <span className="text-5xl">📷</span>
            <span className="text-lg font-bold text-bana-green">{WOLOF.takePhoto}</span>
            <span className="text-sm text-gray-500">{WOLOF.photoHint}</span>
          </>
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhoto}
      />

      {identifying && (
        <p className="text-center text-bana-green animate-pulse">{WOLOF.loading}</p>
      )}

      <div>
        <label className="block text-lg font-bold mb-1">{WOLOF.productName}</label>
        <div className="flex gap-2">
          <input
            required
            value={form.nom}
            onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
            className="flex-1 px-4 py-4 rounded-xl border-2 border-gray-200 text-lg focus:border-bana-green outline-none"
          />
          <button
            type="button"
            onClick={recording ? stopVoice : startVoice}
            className={`px-4 rounded-xl font-bold text-white ${
              recording ? "bg-red-500 animate-pulse" : "bg-bana-orange"
            }`}
          >
            🎤
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-1">{WOLOF.voiceConfirm}</p>
      </div>

      <div>
        <label className="block text-lg font-bold mb-1">{WOLOF.category}</label>
        <select
          value={form.categorie}
          onChange={(e) => setForm((f) => ({ ...f, categorie: e.target.value }))}
          className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 text-lg bg-white"
        >
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.labelWolof} — {c.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-lg font-bold mb-1">{WOLOF.price}</label>
        <input
          type="number"
          required
          min="1"
          value={form.prix_kg}
          onChange={(e) => setForm((f) => ({ ...f, prix_kg: e.target.value }))}
          className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 text-lg"
          inputMode="numeric"
        />
      </div>

      <div>
        <label className="block text-lg font-bold mb-1">{WOLOF.quantity}</label>
        <input
          type="number"
          required
          min="0.1"
          step="0.1"
          value={form.quantite}
          onChange={(e) => setForm((f) => ({ ...f, quantite: e.target.value }))}
          className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 text-lg"
          inputMode="decimal"
        />
      </div>

      <div>
        <label className="block text-lg font-bold mb-1">{WOLOF.location}</label>
        <input
          required
          value={form.localisation}
          onChange={(e) => setForm((f) => ({ ...f, localisation: e.target.value }))}
          className="w-full px-4 py-4 rounded-xl border-2 border-gray-200 text-lg"
        />
      </div>

      <button
        type="submit"
        disabled={submitting || !photo}
        className="w-full bg-bana-green text-white py-5 rounded-2xl text-xl font-bold disabled:opacity-50 active:scale-[0.98] transition-transform"
      >
        {submitting ? WOLOF.loading : `✓ ${WOLOF.publish}`}
      </button>
    </form>
  );
}
