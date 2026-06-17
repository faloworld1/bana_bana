"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { UserRole } from "@/lib/types";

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
      router.replace("/auth/login");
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
