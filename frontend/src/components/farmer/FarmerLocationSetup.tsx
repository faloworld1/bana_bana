"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { getBrowserLocation } from "@/lib/location";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";

export default function FarmerLocationSetup() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      const { data, error: loadError } = await createClient()
        .from("farmer_locations")
        .select("user_id")
        .eq("user_id", profile.id)
        .maybeSingle();
      if (loadError) {
        setError(loadError.message);
        return;
      }
      setSaved(Boolean(data));
    };
    void load();
  }, [profile]);

  const saveLocation = async () => {
    if (!profile) return;
    setBusy(true);
    setError("");
    const result = await getBrowserLocation();
    if (!result.ok) {
      setError(messages.gpsUnavailable);
      setBusy(false);
      return;
    }

    const { error: saveError } = await createClient()
      .from("farmer_locations")
      .upsert(
        {
          user_id: profile.id,
          latitude: result.coordinates.latitude,
          longitude: result.coordinates.longitude,
        },
        { onConflict: "user_id" }
      );
    if (saveError) {
      setError(saveError.message);
    } else {
      setSaved(true);
    }
    setBusy(false);
  };

  return (
    <section className="mb-5 rounded-2xl bg-white p-4 shadow-sm" aria-live="polite">
      <p className="mb-3 text-sm text-gray-600">{messages.gpsHint}</p>
      {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={saveLocation}
        disabled={busy}
        className="min-h-16 w-full rounded-xl bg-bana-green px-4 font-bold text-white disabled:opacity-60"
      >
        📍 {busy ? messages.loading : saved ? messages.gpsCaptured : messages.captureGps}
      </button>
    </section>
  );
}
