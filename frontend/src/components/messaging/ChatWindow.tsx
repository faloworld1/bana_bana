"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Message, User } from "@/lib/types";
import { useAuth } from "@/contexts/AuthContext";

interface ChatProps {
  otherUser: User;
  orderId?: string;
}

export default function ChatWindow({ otherUser, orderId }: ChatProps) {
  const { profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const supabase = createClient();

  const loadMessages = async () => {
    if (!profile) return;
    const { data } = await supabase
      .from("messages")
      .select("*, sender:users!messages_sender_id_fkey(id, nom)")
      .or(
        `and(sender_id.eq.${profile.id},receiver_id.eq.${otherUser.id}),and(sender_id.eq.${otherUser.id},receiver_id.eq.${profile.id})`
      )
      .order("timestamp", { ascending: true });
    setMessages((data as Message[]) || []);

    await supabase
      .from("messages")
      .update({ lu: true })
      .eq("receiver_id", profile.id)
      .eq("sender_id", otherUser.id)
      .eq("lu", false);
  };

  useEffect(() => {
    loadMessages();
    if (!profile) return;

    const channel = supabase
      .channel(`chat-${profile.id}-${otherUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const msg = payload.new as Message;
          if (
            (msg.sender_id === profile.id && msg.receiver_id === otherUser.id) ||
            (msg.sender_id === otherUser.id && msg.receiver_id === profile.id)
          ) {
            setMessages((prev) => [...prev, msg]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile, otherUser.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !profile || sending) return;
    setSending(true);
    await supabase.from("messages").insert({
      sender_id: profile.id,
      receiver_id: otherUser.id,
      contenu: text.trim(),
      order_id: orderId || null,
    });
    setText("");
    setSending(false);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-12rem)]">
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map((m) => {
          const mine = m.sender_id === profile?.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] px-4 py-2 rounded-2xl text-sm ${
                  mine
                    ? "bg-bana-green text-white rounded-br-sm"
                    : "bg-gray-100 text-gray-800 rounded-bl-sm"
                }`}
              >
                {m.contenu}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form onSubmit={send} className="flex gap-2 p-3 border-t bg-white">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Écrire un message..."
          className="flex-1 px-4 py-2 rounded-full border border-gray-200 outline-none focus:border-bana-green text-sm"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="bg-bana-green text-white px-4 py-2 rounded-full font-medium disabled:opacity-50"
        >
          ➤
        </button>
      </form>
    </div>
  );
}
