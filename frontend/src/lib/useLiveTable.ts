"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { liveChannelName } from "@/lib/liveChannel";

/**
 * Recharge quand une table change (Realtime, filtré par la RLS de chaque abonné) ou quand
 * l'application revient à l'écran. Rechargements regroupés : pas dix appels de suite en 3G.
 */
export function useLiveTable(
  table: string,
  key: string | null | undefined,
  onChange: () => void,
  filter?: string
) {
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    if (!key) return;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => callback.current(), 1500);
    };
    // Nom unique par montage (compteur, pas l'heure) : un canal de même nom serait réutilisé.
    const channel = supabase
      .channel(liveChannelName(`live-${table}`, key))
      .on("postgres_changes", { event: "*", schema: "public", table, ...(filter ? { filter } : {}) }, reload)
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [table, key, filter]);
}
