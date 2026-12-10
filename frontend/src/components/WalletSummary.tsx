"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/client";

interface WalletEntry {
  id: string;
  amount_xof: number;
  created_at: string;
}

export default function WalletSummary({ compact = false }: { compact?: boolean }) {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [entries, setEntries] = useState<WalletEntry[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      const { data, error: loadError } = await createClient()
        .from("wallet_ledger")
        .select("id,amount_xof,created_at")
        .eq("owner_id", profile.id)
        .order("created_at", { ascending: false });
      if (loadError) {
        setError(loadError.message);
        return;
      }
      setEntries((data as WalletEntry[]) ?? []);
      setError("");
    };
    void load();
  }, [profile]);

  const balance = entries.reduce((sum, entry) => sum + Number(entry.amount_xof), 0);

  return (
    <section id="portefeuille" className={`scroll-mt-24 rounded-2xl bg-white p-4 shadow-sm ${compact ? "mb-4" : ""}`}>
      <h2 className="font-bold text-bana-green">💰 {messages.demoWallet}</h2>
      <p className="mt-2 text-sm text-gray-600">{messages.walletBalance}</p>
      <p className="text-2xl font-bold">{balance.toLocaleString()} CFA</p>
      <p className="mt-1 text-xs text-amber-800">{messages.walletNoRealTransfer}</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </section>
  );
}
