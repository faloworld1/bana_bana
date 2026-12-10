"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocale } from "@/contexts/LocaleContext";
import { getAppMessages } from "@/lib/i18n";
import type { DriverVehicle, VehicleType } from "@/lib/types";
import ConfirmBar from "@/components/voice/ConfirmBar";
import NumberStepper from "@/components/farmer/NumberStepper";

/** Même borne que la base (driver_vehicles.capacite_kg). */
const MAX_CAPACITY_KG = 40000;

export const VEHICLES: { type: VehicleType; icon: string; defaultCapacity: number; steps: number[] }[] = [
  { type: "tiak_tiak", icon: "🛵", defaultCapacity: 50, steps: [5, 10] },
  { type: "voiture", icon: "🚗", defaultCapacity: 500, steps: [50, 100] },
  { type: "camion", icon: "🚚", defaultCapacity: 5000, steps: [500, 1000] },
];

export const vehicleIcon = (type: VehicleType | null | undefined) =>
  VEHICLES.find((vehicle) => vehicle.type === type)?.icon ?? "📦";

interface Props {
  onChange: (vehicle: DriverVehicle | null) => void;
}

/** Choix du véhicule par image, puis charge maximale aux boutons ± (sans clavier). */
export default function DriverVehicleSetup({ onChange }: Props) {
  const { profile } = useAuth();
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const [vehicle, setVehicle] = useState<DriverVehicle | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<{ type: VehicleType; capacity: string } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile) return;
    void createClient()
      .from("driver_vehicles")
      .select("user_id,type,capacite_kg")
      .eq("user_id", profile.id)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError) setError(messages.orderActionFailed);
        const current = (data as DriverVehicle | null) ?? null;
        setVehicle(current);
        setEditing(!current);
        setLoaded(true);
        onChange(current);
      });
    // onChange et messages sont stables pour cet écran ; on ne recharge qu'au changement de profil.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const choose = (type: VehicleType) => {
    const preset = VEHICLES.find((item) => item.type === type);
    setDraft({ type, capacity: String(preset?.defaultCapacity ?? 50) });
  };

  const save = async () => {
    if (!profile || !draft) return;
    const capacity = Math.round(Number(draft.capacity) || 0);
    if (capacity < 1 || capacity > MAX_CAPACITY_KG) return;
    const row = { user_id: profile.id, type: draft.type, capacite_kg: capacity };
    const { error: saveError } = await createClient()
      .from("driver_vehicles")
      .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (saveError) {
      setError(messages.orderActionFailed);
      return;
    }
    setError("");
    setVehicle(row);
    setEditing(false);
    setDraft(null);
    onChange(row);
  };

  if (!loaded) return null;

  if (vehicle && !editing) {
    return (
      <section className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-sm">
        <p className="text-lg font-bold">
          <span aria-hidden="true" className="text-3xl">{vehicleIcon(vehicle.type)} </span>
          {messages[`vehicle_${vehicle.type}`]} · {vehicle.capacite_kg.toLocaleString("fr-FR")} kg
        </p>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="min-h-12 rounded-xl bg-gray-100 px-3 text-base font-semibold"
        >
          <span aria-hidden="true">🔄 </span>
          {messages.vehicleChange}
        </button>
      </section>
    );
  }

  const selected = VEHICLES.find((item) => item.type === draft?.type);
  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm" aria-labelledby="vehicle-title">
      <h2 id="vehicle-title" className="text-xl font-bold">{messages.vehicleChoose}</h2>
      <div className="grid grid-cols-3 gap-2">
        {VEHICLES.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => choose(item.type)}
            aria-pressed={draft?.type === item.type}
            className={`flex min-h-28 flex-col items-center justify-center rounded-2xl border-2 p-2 text-center font-bold ${
              draft?.type === item.type ? "border-bana-green bg-bana-green/10" : "border-gray-200"
            }`}
          >
            <span aria-hidden="true" className="text-5xl">{item.icon}</span>
            <span className="mt-1 text-base">{messages[`vehicle_${item.type}`]}</span>
          </button>
        ))}
      </div>
      {draft && selected && (
        <>
          <p className="text-lg font-semibold">
            {messages.vehicleCapacity} : <span className="text-2xl font-bold">{draft.capacity || 0} kg</span>
          </p>
          <NumberStepper
            value={draft.capacity}
            onChange={(value) =>
              setDraft({ ...draft, capacity: String(Math.min(MAX_CAPACITY_KG, Number(value) || 0)) })
            }
            steps={selected.steps}
            min={0}
            decreaseLabel={messages.decrease}
            increaseLabel={messages.increase}
            unit="kg"
          />
          <ConfirmBar
            onConfirm={() => void save()}
            onCancel={() => {
              setDraft(null);
              if (vehicle) setEditing(false);
            }}
            yesLabel={messages.yes}
            noLabel={messages.no}
          />
        </>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-base font-semibold text-red-700">
          <span aria-hidden="true">⛔ </span>
          {error}
        </p>
      )}
    </section>
  );
}
