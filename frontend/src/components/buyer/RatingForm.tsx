"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FR } from "@/lib/i18n";
import { useAuth } from "@/contexts/AuthContext";

interface Props {
  orderId: string;
  vendeurId: string;
  onRated?: () => void;
}

export default function RatingForm({ orderId, vendeurId, onRated }: Props) {
  const { profile } = useAuth();
  const [note, setNote] = useState(5);
  const [commentaire, setCommentaire] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setLoading(true);
    setError("");
    const supabase = createClient();
    const { error: insertError } = await supabase.from("ratings").insert({
      order_id: orderId,
      acheteur_id: profile.id,
      vendeur_id: vendeurId,
      note,
      commentaire: commentaire || null,
    });
    if (insertError) {
      setError(insertError.message);
      setLoading(false);
      return;
    }
    setDone(true);
    setLoading(false);
    onRated?.();
  };

  if (done) return <p className="text-green-600 text-sm">✓ Merci pour votre note !</p>;

  return (
    <form onSubmit={submit} className="space-y-3 mt-3 p-3 bg-gray-50 rounded-xl">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-sm font-medium">{FR.rate}</p>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setNote(n)}
            className={`text-2xl ${n <= note ? "text-bana-gold" : "text-gray-300"}`}
          >
            ★
          </button>
        ))}
      </div>
      <textarea
        value={commentaire}
        onChange={(e) => setCommentaire(e.target.value)}
        placeholder="Commentaire (optionnel)"
        className="w-full px-3 py-2 rounded-lg border text-sm"
        rows={2}
      />
      <button
        type="submit"
        disabled={loading}
        className="bg-bana-green text-white px-4 py-2 rounded-lg text-sm font-medium"
      >
        Envoyer
      </button>
    </form>
  );
}
