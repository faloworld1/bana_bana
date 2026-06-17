import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

export default function Header() {
  return (
    <header className="bg-bana-green-dark text-white">
      <div className="max-w-4xl mx-auto px-4 py-6 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-bana-gold flex items-center justify-center text-bana-green-dark font-bold text-lg">
            BB
          </div>
          <span className="text-xl font-bold tracking-tight">{APP_NAME}</span>
        </Link>
        <span className="text-xs bg-white/15 px-3 py-1 rounded-full">
          🇸🇳 Sénégal
        </span>
      </div>
    </header>
  );
}
