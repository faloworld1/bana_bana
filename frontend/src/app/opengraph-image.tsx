import { ImageResponse } from "next/og";
import { APP_NAME } from "@/lib/constants";
import { APP_MESSAGES, PAGE_META } from "@/lib/i18n";

// Aperçu de partage 1200 × 630 (WhatsApp, Facebook, X).
// Runtime edge : la version Node de next/og plante au build sous Windows (chemin de police invalide).
export const runtime = "edge";
export const alt = PAGE_META.shareImageAlt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const GREEN = "#0E7A4D";

function Sprout({ size: px }: { size: number }) {
  return (
    <svg width={px} height={px} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round">
      <path d="M12 21v-8" />
      <path d="M12 13c0-4 2.5-7 7-7 0 4.5-3 7-7 7Z" />
      <path d="M12 15c0-3-2-5.5-6-5.5 0 3.5 2.5 5.5 6 5.5Z" />
    </svg>
  );
}

export default function OpenGraphImage() {
  const messages = APP_MESSAGES.fr;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: GREEN,
          color: "#fff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 96,
              height: 96,
              borderRadius: 26,
              background: "rgba(255,255,255,0.16)",
            }}
          >
            <Sprout size={60} />
          </div>
          <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>{APP_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1.5, maxWidth: 1000 }}>
            {messages.homeHeadline}
          </div>
          <div style={{ fontSize: 34, opacity: 0.92 }}>{messages.homeSellText}</div>
        </div>
      </div>
    ),
    size,
  );
}
