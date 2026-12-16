import Link from "next/link";
import { APP_NAME } from "@/lib/constants";

/** Marque : une pousse dans un carré arrondi, puis le nom. */
export default function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex min-h-12 shrink-0 items-center gap-2" aria-label={APP_NAME}>
      <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-bana-green text-white">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 21v-8" />
          <path d="M12 13c0-4 2.5-7 7-7 0 4.5-3 7-7 7Z" />
          <path d="M12 15c0-3-2-5.5-6-5.5 0 3.5 2.5 5.5 6 5.5Z" />
        </svg>
      </span>
      {!compact && <span className="text-[1.3rem] font-extrabold tracking-tight text-bana-green">{APP_NAME}</span>}
    </Link>
  );
}
