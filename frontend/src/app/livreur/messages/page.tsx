"use client";

import { useEffect, useState } from "react";
import RoleNav, { RoleHeader } from "@/components/RoleNav";
import RequireAuth from "@/components/RequireAuth";
import ChatWindow from "@/components/messaging/ChatWindow";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { User } from "@/lib/types";
import { getAppMessages } from "@/lib/i18n";
import { useLocale } from "@/contexts/LocaleContext";

export default function LivreurMessagesPage() {
  const { profile } = useAuth();
  const { locale } = useLocale();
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
        ids.add(m.sender_id === profile.id ? m.receiver_id : m.sender_id);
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
    <RequireAuth role="livreur">
      <div className="min-h-screen bg-gray-50 pb-20">
        <RoleHeader title={getAppMessages(locale).navMessages} />
        <main className="max-w-lg mx-auto">
          {selected ? (
            <div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="m-2 min-h-12 rounded-xl bg-white px-4 text-lg font-semibold text-bana-green shadow-sm"
              >
                <span aria-hidden="true">← </span>
                {getAppMessages(locale).back}
              </button>
              <ChatWindow otherUser={selected} />
            </div>
          ) : contacts.length === 0 ? (
            <p className="py-12 text-center text-lg text-gray-700">{getAppMessages(locale).noMessages}</p>
          ) : (
            <div className="divide-y bg-white">
              {contacts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="w-full px-4 py-4 text-left hover:bg-gray-50 flex items-center gap-3"
                >
                  <span className="w-10 h-10 bg-bana-earth/20 rounded-full flex items-center justify-center">👤</span>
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
