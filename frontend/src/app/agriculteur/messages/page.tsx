"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import ChatWindow from "@/components/messaging/ChatWindow";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { User } from "@/lib/types";
import { WOLOF } from "@/lib/i18n";

export default function AgriculteurMessagesPage() {
  const { profile } = useAuth();
  const [contacts, setContacts] = useState<User[]>([]);
  const [selected, setSelected] = useState<User | null>(null);

  useEffect(() => {
    if (!profile) return;
    const load = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from("messages")
        .select("sender_id, receiver_id")
        .or(`sender_id.eq.${profile.id},receiver_id.eq.${profile.id}`);

      const ids = new Set<string>();
      data?.forEach((m) => {
        const other = m.sender_id === profile.id ? m.receiver_id : m.sender_id;
        ids.add(other);
      });

      if (ids.size === 0) return;
      const { data: users } = await supabase
        .from("users")
        .select("id, role, nom, commune, avatar_url, note_moyenne, nombre_notes")
        .in("id", Array.from(ids));
      setContacts((users as User[]) || []);
    };
    load();
  }, [profile]);

  return (
    <RequireAuth role="agriculteur">
      <div className="min-h-screen bg-bana-cream pb-20">
        <RoleHeader title={WOLOF.messages} />
        <main className="max-w-lg mx-auto">
          {selected ? (
            <div>
              <button
                onClick={() => setSelected(null)}
                className="px-4 py-2 text-bana-green text-sm"
              >
                ← Retour
              </button>
              <ChatWindow otherUser={selected} />
            </div>
          ) : contacts.length === 0 ? (
            <p className="text-center py-12 text-gray-500">Amul bataaxal</p>
          ) : (
            <div className="divide-y">
              {contacts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="w-full px-4 py-4 text-left hover:bg-white flex items-center gap-3"
                >
                  <span className="w-10 h-10 bg-bana-green/20 rounded-full flex items-center justify-center">
                    👤
                  </span>
                  <span className="font-medium">{c.nom}</span>
                </button>
              ))}
            </div>
          )}
        </main>
        <RoleNav />
      </div>
    </RequireAuth>
  );
}
