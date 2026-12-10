import Link from "next/link";
import { RoleCardConfig } from "@/lib/types";
import { useLocale } from "@/contexts/LocaleContext";
import { ROLE_MESSAGES } from "@/lib/i18n";

interface RoleCardProps {
  config: RoleCardConfig;
}

function FarmerIcon() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" fill="none" aria-hidden>
      <circle cx="32" cy="20" r="10" fill="currentColor" opacity="0.9" />
      <path
        d="M16 52c2-14 10-20 16-20s14 6 16 20"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M8 36h12M44 36h12"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="8" cy="36" r="4" fill="currentColor" />
      <circle cx="56" cy="36" r="4" fill="currentColor" />
    </svg>
  );
}

function BuyerIcon() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" fill="none" aria-hidden>
      <path
        d="M12 20h40l-4 32H16L12 20z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M24 20V14a8 8 0 0116 0v6"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="26" cy="48" r="3" fill="currentColor" />
      <circle cx="42" cy="48" r="3" fill="currentColor" />
    </svg>
  );
}

function DeliveryIcon() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" fill="none" aria-hidden>
      <rect
        x="6"
        y="24"
        width="36"
        height="22"
        rx="3"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        d="M42 30h10l8 10v6H42V30z"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="50" r="5" stroke="currentColor" strokeWidth="3" />
      <circle cx="48" cy="50" r="5" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

const icons = {
  farmer: FarmerIcon,
  buyer: BuyerIcon,
  delivery: DeliveryIcon,
};

export default function RoleCard({ config }: RoleCardProps) {
  const Icon = icons[config.icon];
  const { locale } = useLocale();
  const roleKey = config.role === "agriculteur" ? "farmer" : config.role === "acheteur" ? "buyer" : "driver";
  const copy = ROLE_MESSAGES[locale][roleKey];
  const isFarmer = config.role === "agriculteur";

  return (
    <Link
      href={config.href}
      className="group block rounded-2xl bg-white shadow-md hover:shadow-xl transition-all duration-300 overflow-hidden border-2 border-transparent hover:border-bana-gold active:scale-[0.98]"
    >
      <div className={`${config.color} px-6 py-5 text-white`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium opacity-90">{copy.subtitle}</p>
            <h2 className="text-2xl font-bold mt-0.5">{copy.title}</h2>
          </div>
          <div className="opacity-90 group-hover:scale-110 transition-transform">
            <Icon />
          </div>
        </div>
      </div>
      <div className="px-6 py-5">
        <p
          className={`text-gray-700 leading-relaxed ${isFarmer ? "text-lg" : "text-base"}`}
        >
          {copy.description}
        </p>
        <span className="inline-flex items-center gap-2 mt-4 text-bana-green font-semibold group-hover:gap-3 transition-all">
          {copy.action} →
        </span>
      </div>
    </Link>
  );
}
