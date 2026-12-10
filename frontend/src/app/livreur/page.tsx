"use client";

import { useCallback, useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import DriverVehicleSetup from "@/components/delivery/DriverVehicleSetup";
import DriverAssistant from "@/components/delivery/DriverAssistant";
import WalletSummary from "@/components/WalletSummary";
import { say, stopSpeaking } from "@/components/voice/speak";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/contexts/LocaleContext";
import type { Delivery, DriverVehicle } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { type SpokenKey, spokenMessage } from "@/lib/spoken";
import { type AvailableMissionRow, missionFromRow, rpcErrorKey } from "@/lib/driverMissions";

type CodeError = { id: string; key: SpokenKey; at: number };

export default function LivreurPage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [vehicle, setVehicle] = useState<DriverVehicle | null>(null);
  const [vehicleChecked, setVehicleChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [arrival, setArrival] = useState<{ id: string; code?: string } | null>(null);
  const [codeError, setCodeError] = useState<CodeError | null>(null);
  const [notice, setNotice] = useState<{ key: SpokenKey; ok: boolean } | null>(null);

  const announce = useCallback(
    (key: SpokenKey, ok: boolean) => {
      setNotice({ key, ok });
      void say(spokenMessage(locale, key), locale);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ok ? 80 : [80, 60, 80]);
    },
    [locale]
  );

  // Mes missions : lecture directe (la base ne me montre que les miennes, avec la commande).
  // Missions libres : fonction SQL qui ne renvoie ni GPS ni identité de l'acheteur.
  const load = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    const supabase = createClient();
    const [mine, open] = await Promise.all([
      supabase
        .from("deliveries")
        .select(`*, order:orders(*, product:products(nom, localisation, commune))`)
        .eq("livreur_id", profile.id)
        .in("statut", ["acceptee", "en_cours"])
        .order("date_acceptation", { ascending: false }),
      supabase.rpc("available_missions"),
    ]);
    if (mine.error || open.error) {
      setLoadFailed(true);
    } else {
      setLoadFailed(false);
      setDeliveries([
        ...((mine.data as Delivery[]) || []),
        ...((open.data as AvailableMissionRow[]) || []).map(missionFromRow),
      ]);
    }
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    void load();
    return stopSpeaking;
  }, [load]);

  const run = async (id: string, rpc: string, params: Record<string, string>, successKey: SpokenKey) => {
    setBusyId(id);
    const { data, error } = await createClient().rpc(rpc, params);
    setBusyId(null);
    if (error) {
      announce(rpcErrorKey(error), false);
    } else if (data === "invalid_code" || data === "blocked") {
      // Erreur affichée et dite dans le clavier, là où le livreur regarde.
      const key: SpokenKey = data === "blocked" ? "driverCodeBlocked" : "driverCodeInvalid";
      setCodeError({ id, key, at: Date.now() });
      void say(spokenMessage(locale, key), locale);
      return;
    } else {
      setCodeError(null);
      announce(successKey, true);
    }
    await load();
  };

  const accept = (id: string) => run(id, "accept_delivery", { p_delivery_id: id }, "driverAccepted");
  const start = (id: string) =>
    run(id, "advance_delivery", { p_delivery_id: id, p_next_status: "en_cours" }, "driverOnTheWay");
  const complete = (id: string, code: string) =>
    run(id, "advance_delivery", { p_delivery_id: id, p_next_status: "terminee", p_code: code }, "driverDelivered");

  // Mes missions d'abord, puis celles que mon véhicule peut porter, puis les trop lourdes.
  const rank = (delivery: Delivery): number => {
    if (delivery.livreur_id === profile?.id) return 0;
    const weight = Number(delivery.order?.quantite ?? 0);
    return vehicle && weight > vehicle.capacite_kg ? 2 : 1;
  };
  const visible = [...deliveries].sort((a, b) => rank(a) - rank(b));

  return (
    <RequireAuth role="livreur">
      <div className="min-h-screen bg-gray-50 pb-24">
        <RoleHeader title={messages.driverMissions} />
        <main className="mx-auto max-w-lg space-y-3 px-4 py-4">
          <DriverVehicleSetup
            onChange={(value) => {
              setVehicle(value);
              setVehicleChecked(true);
            }}
          />
          {/* Premier usage : une seule tâche à l'écran, choisir son véhicule. */}
          {vehicleChecked && vehicle && (
            <>
              <DriverAssistant
                deliveries={deliveries}
                driverId={profile?.id}
                capacityKg={vehicle.capacite_kg}
                onAccept={(id) => void accept(id)}
                onStart={(id) => void start(id)}
                onArrived={(id, code) => setArrival({ id, code })}
              />
              <WalletSummary compact />
              {notice && (
                <p
                  role={notice.ok ? "status" : "alert"}
                  className={`rounded-xl px-4 py-3 text-lg font-semibold ${
                    notice.ok ? "bg-bana-green/10 text-bana-green" : "bg-red-50 text-red-700"
                  }`}
                >
                  <span aria-hidden="true">{notice.ok ? "✅ " : "⛔ "}</span>
                  {messages[notice.key]}
                </p>
              )}
              {loading && deliveries.length === 0 ? (
                <p className="animate-pulse py-8 text-center text-lg">{messages.loading}</p>
              ) : loadFailed ? (
                <div role="alert" className="space-y-3 rounded-2xl bg-red-50 p-4 text-center">
                  <p className="text-lg font-semibold text-red-700">
                    <span aria-hidden="true" className="block text-4xl">📶</span>
                    {messages.driverLoadFailed}
                  </p>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="min-h-14 w-full rounded-xl bg-bana-green text-xl font-bold text-white"
                  >
                    <span aria-hidden="true">🔄 </span>
                    {messages.retry}
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void load()}
                    disabled={loading}
                    aria-label={messages.retry}
                    className="flex min-h-12 w-full items-center justify-center rounded-xl bg-white text-2xl shadow-sm disabled:opacity-60"
                  >
                    <span aria-hidden="true" className={loading ? "animate-spin" : ""}>🔄</span>
                  </button>
                  {visible.length === 0 ? (
                    <p className="py-12 text-center text-lg text-gray-700">
                      <span aria-hidden="true" className="block text-5xl">🛵</span>
                      {messages.driverNoMission}
                    </p>
                  ) : (
                    visible.map((d) => (
                      <DeliveryCard
                        key={d.id}
                        delivery={d}
                        capacityKg={vehicle.capacite_kg}
                        showActions
                        busy={busyId === d.id}
                        onAccept={() => void accept(d.id)}
                        onStart={() => void start(d.id)}
                        onComplete={(code) => void complete(d.id, code)}
                        arrived={arrival?.id === d.id}
                        spokenCode={arrival?.id === d.id ? arrival.code : undefined}
                        codeError={codeError?.id === d.id ? messages[codeError.key] : undefined}
                        codeErrorAt={codeError?.id === d.id ? codeError.at : undefined}
                      />
                    ))
                  )}
                </>
              )}
            </>
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
