"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import DriverVehicleSetup from "@/components/delivery/DriverVehicleSetup";
import DriverAssistant from "@/components/delivery/DriverAssistant";
import DriverPending from "@/components/delivery/DriverPending";
import WalletSummary from "@/components/WalletSummary";
import { say, stopSpeaking } from "@/components/voice/speak";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/contexts/LocaleContext";
import type { Delivery, DriverVehicle } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { type SpokenKey, spokenMessage } from "@/lib/spoken";
import { type AvailableMissionRow, missionFromRow, rpcErrorKey } from "@/lib/driverMissions";
import { elapsedSeconds, recordFieldEvent } from "@/lib/fieldTest";
import { asDriverStatus, type DriverStatus } from "@/lib/staff";
import { driverAlertableMissions, latestRequestGuard, newIds } from "@/lib/alerts";
import { liveChannelName } from "@/lib/liveChannel";
import AlertsPermission from "@/components/alerts/AlertsPermission";
import AlertSoundGate from "@/components/alerts/AlertSoundGate";
import SayButton from "@/components/voice/SayButton";
import { chimeDurationMs, signalAlert } from "@/components/alerts/signal";

type CodeError = { id: string; key: SpokenKey; at: number };

export default function LivreurPage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [vehicle, setVehicle] = useState<DriverVehicle | null>(null);
  const [vehicleChecked, setVehicleChecked] = useState(false);
  // Compte validé par l'équipe ? Sans validation, la base ne montre aucune mission.
  const [driverStatus, setDriverStatus] = useState<DriverStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [arrival, setArrival] = useState<{ id: string; code?: string } | null>(null);
  const [codeError, setCodeError] = useState<CodeError | null>(null);
  const [notice, setNotice] = useState<{ key: SpokenKey; ok: boolean } | null>(null);
  // Missions libres déjà vues (référence des alertes) et compteur d'alertes à jouer.
  const seenOpen = useRef<Set<string> | null>(null);
  const [missionAlert, setMissionAlert] = useState<{ n: number; id: string } | null>(null);
  const [missionNotice, setMissionNotice] = useState(false);
  const startRequest = useRef(latestRequestGuard());
  // Lus par load() et par l'alerte sans les rendre dépendants du rendu.
  const capacityRef = useRef<number | null>(null);
  capacityRef.current = vehicle?.capacite_kg ?? null;
  // Pendant une action ou la remise au client, l'alerte ne parle pas (elle couperait la phrase en cours).
  const quietRef = useRef(false);
  quietRef.current = busyId !== null || arrival !== null;
  // Test terrain : arrivée chez le client → livraison validée, et nombre d'essais du code.
  const handover = useRef(new Map<string, { startedAt: number; attempts: number; voice: boolean }>());
  const startHandover = (id: string, voice: boolean) => {
    if (!handover.current.has(id)) handover.current.set(id, { startedAt: Date.now(), attempts: 0, voice });
  };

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
    const isLatest = startRequest.current();
    setLoading(true);
    const supabase = createClient();
    const [status, mine, open] = await Promise.all([
      supabase.rpc("my_driver_status"),
      supabase
        .from("deliveries")
        .select(`*, order:orders(*, product:products(nom, localisation, commune))`)
        .eq("livreur_id", profile.id)
        .in("statut", ["acceptee", "en_cours"])
        .order("date_acceptation", { ascending: false }),
      supabase.rpc("available_missions"),
    ]);
    // Une réponse dépassée par un chargement plus récent ne s'affiche pas et ne sonne pas.
    if (!isLatest()) return;
    const verified = !status.error && asDriverStatus(status.data) === "valide";
    // Missions libres apparues depuis le dernier chargement (pas au premier) : alerte, seulement
    // pour celles que le véhicule peut porter et si le livreur peut encore en prendre.
    if (verified && !open.error) {
      const openRows = (open.data as AvailableMissionRow[]) || [];
      const alertable = driverAlertableMissions(openRows, capacityRef.current, (mine.data || []).length);
      const fresh = newIds(seenOpen.current, alertable);
      if (fresh.length > 0) setMissionAlert((prev) => ({ n: (prev?.n ?? 0) + 1, id: fresh[0] }));
      seenOpen.current = new Set(openRows.map((m) => m.id));
    }
    if (!status.error) setDriverStatus(asDriverStatus(status.data));
    // Compte non validé : available_missions refuse (driver_not_verified), ce n'est pas une panne.
    if (status.error || mine.error || (verified && open.error)) {
      setLoadFailed(true);
    } else {
      setLoadFailed(false);
      setDeliveries([
        ...((mine.data as Delivery[]) || []),
        ...(verified ? ((open.data as AvailableMissionRow[]) || []).map(missionFromRow) : []),
      ]);
    }
    setLoading(false);
  }, [profile]);

  useEffect(() => {
    void load();
    return stopSpeaking;
  }, [load]);

  // Nouvelle mission libre : son répété, vibration forte, notification en arrière-plan, puis la
  // phrase (sauf pendant une action) et un bandeau 🆕 qui s'efface seul.
  useEffect(() => {
    if (!missionAlert) return;
    signalAlert("mission", "Bana-Bana", messages.driverNewMission, `driver-mission-${missionAlert.id}`, "/livreur");
    setMissionNotice(true);
    const speak = setTimeout(() => {
      if (!quietRef.current) void say(spokenMessage(locale, "driverNewMission"), locale);
    }, chimeDurationMs("mission"));
    const hide = setTimeout(() => setMissionNotice(false), 10000);
    return () => {
      clearTimeout(speak);
      clearTimeout(hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une alerte par nouvelle mission, pas à chaque rendu
  }, [missionAlert]);

  // Nouvelles missions : un signal Realtime déclenche un rechargement (regroupé, pour ne pas recharger
  // dix fois en 3G). Une mission prise par un autre livreur ne m'est plus visible, donc pas de signal :
  // on recharge aussi au retour sur l'application (après un appel ou la carte).
  const loadRef = useRef(load);
  loadRef.current = load;
  const profileId = profile?.id;
  useEffect(() => {
    if (!profileId) return;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadRef.current(), 1500);
    };
    // Nom unique par montage : un canal du même nom encore en train de se fermer serait réutilisé, et muet.
    const channel = supabase
      .channel(liveChannelName("livreur-missions", profileId))
      .on("postgres_changes", { event: "*", schema: "public", table: "deliveries" }, reload)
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
  }, [profileId]);

  const run = async (id: string, rpc: string, params: Record<string, string>, successKey: SpokenKey) => {
    setBusyId(id);
    const { data, error } = await createClient().rpc(rpc, params);
    setBusyId(null);
    const measure = successKey === "driverDelivered" ? handover.current.get(id) : undefined;
    if (measure && !error) {
      // Une coupure réseau n'est pas un essai de code.
      measure.attempts += 1;
      const done = !error && data !== "invalid_code" && data !== "blocked";
      if (done || data === "blocked") {
        recordFieldEvent({
          tache: "livrer",
          resultat: done ? "reussi" : "echec",
          langue: locale,
          duree_s: elapsedSeconds(measure.startedAt),
          voix: measure.voice,
          essais_code: measure.attempts,
        });
        handover.current.delete(id);
      }
    }
    if (error) {
      announce(rpcErrorKey(error), false);
      if (error.hint === "driver_not_verified") void load();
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
          {vehicleChecked && vehicle && driverStatus === null && (
            loadFailed ? (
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
              <p className="animate-pulse py-8 text-center text-lg">{messages.loading}</p>
            )
          )}
          {vehicleChecked && vehicle && driverStatus && driverStatus !== "valide" && (
            <DriverPending status={driverStatus} onRefresh={() => void load()} refreshing={loading} />
          )}
          {/* Sans validation, seules mes missions déjà prises (à terminer) s'affichent. */}
          {vehicleChecked && vehicle && (driverStatus === "valide" || (driverStatus && deliveries.length > 0)) && (
            <>
              <DriverAssistant
                deliveries={deliveries}
                driverId={profile?.id}
                capacityKg={vehicle.capacite_kg}
                onAccept={(id) => void accept(id)}
                onStart={(id) => void start(id)}
                onArrived={(id, code) => {
                  startHandover(id, true);
                  setArrival({ id, code });
                }}
              />
              <WalletSummary compact />
              {driverStatus === "valide" && (
                <>
                  <AlertSoundGate />
                  <AlertsPermission large />
                </>
              )}
              {missionNotice && (
                <div role="status" className="flex items-center gap-3 rounded-2xl border-4 border-ink bg-bana-gold p-3 text-ink">
                  <span aria-hidden="true" className="text-4xl">🆕</span>
                  <p className="flex-1 text-lg font-bold">{messages.driverNewMission}</p>
                  <SayButton textKey="driverNewMission" className="bg-white" />
                </div>
              )}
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
                        onArrive={() => startHandover(d.id, false)}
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
