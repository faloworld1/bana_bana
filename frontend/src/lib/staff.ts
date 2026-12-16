"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Vrai si la personne connectée fait partie de l'équipe (table `staff`, gérée en SQL).
 * Confort d'interface seulement : chaque fonction d'équipe revérifie en base (is_staff()).
 */
export function useIsStaff(): boolean | null {
  const { profile } = useAuth();
  const [isStaff, setIsStaff] = useState<boolean | null>(null);
  const profileId = profile?.id;

  useEffect(() => {
    if (!profileId) {
      setIsStaff(null);
      return;
    }
    let active = true;
    void createClient()
      .rpc("is_staff")
      .then(({ data, error }) => {
        if (active) setIsStaff(!error && data === true);
      });
    return () => {
      active = false;
    };
  }, [profileId]);

  return isStaff;
}

export type DriverStatus = "en_attente" | "valide" | "refuse";

export function asDriverStatus(value: unknown): DriverStatus {
  return value === "valide" || value === "refuse" ? value : "en_attente";
}
