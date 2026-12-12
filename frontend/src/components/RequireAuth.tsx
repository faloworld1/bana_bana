"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { UserRole } from "@/lib/types";
import { withReturnPath } from "@/lib/returnPath";

export function RequireAuth({
  role,
  children,
}: {
  role?: UserRole;
  children: React.ReactNode;
}) {
  const { user, profile, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      // Revenir ici après la connexion (par exemple sur l'annonce ouverte depuis l'accueil).
      router.replace(withReturnPath("/auth/login", window.location.pathname + window.location.search));
      return;
    }
    if (role && profile && profile.role !== role) {
      router.replace(`/${profile.role}`);
    }
  }, [user, profile, loading, role, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-bana-green font-medium">Chargement...</div>
      </div>
    );
  }

  if (!user || (role && profile?.role !== role)) return null;

  return <>{children}</>;
}

export default RequireAuth;
