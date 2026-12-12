"use client";

import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { Product } from "@/lib/types";
import { useLocale } from "@/contexts/LocaleContext";
import { fillMessage, getAppMessages } from "@/lib/i18n";

const formatNumber = (value: number) => value.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** Annonce : la photo d'abord, puis le prix en gras, le titre et le lieu. Pas de cadre, comme une vitrine. */
export default function ProductCard({ product }: { product: Product }) {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const rating = Number(product.vendeur?.note_moyenne ?? 0);
  const price = Number(product.prix_kg);
  // En wolof, on compte en dërëm (1 dërëm = 5 F).
  const derem = locale === "wo" && Number.isInteger(price / 5) ? price / 5 : null;
  return (
    <Link href={`/acheteur/produit/${product.id}`} className="group block rounded-xl focus-visible:outline-offset-4">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-surface">
        {product.photo_url ? (
          <Image
            src={product.photo_url}
            alt={product.nom}
            fill
            sizes="(min-width: 1024px) 220px, (min-width: 640px) 30vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted/60">
            <Icon name="leaf" size={40} />
          </div>
        )}
      </div>
      <div className="mt-2 space-y-0.5 px-0.5">
        <p className="text-[1.05rem] font-extrabold leading-tight">
          {formatNumber(price)} F<span className="text-sm font-semibold text-muted"> /kg</span>
        </p>
        {derem !== null && <p className="text-sm font-semibold text-muted">{formatNumber(derem)} dërëm /kg</p>}
        <h3 className="line-clamp-2 text-[0.95rem] leading-snug">{product.nom}</h3>
        <p className="flex items-center gap-1 text-sm text-muted">
          <Icon name="pin" size={14} />
          <span className="truncate">{product.commune || product.localisation || messages.productAnywhere}</span>
        </p>
        <p className="text-sm text-muted">
          {fillMessage(messages.productAvailable, { quantite: formatNumber(Number(product.quantite)) })}
        </p>
        {rating > 0 && (
          <p className="flex items-center gap-1 text-sm text-ink">
            <Icon name="star" size={14} filled className="text-bana-gold" />
            {rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
            {product.vendeur?.nom && <span className="truncate text-muted">{product.vendeur.nom}</span>}
          </p>
        )}
      </div>
    </Link>
  );
}

/** Squelette de chargement aux proportions d'une annonce. */
export function ProductCardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="aspect-square rounded-xl bg-surface" />
      <div className="mt-2 h-4 w-1/2 rounded bg-surface" />
      <div className="mt-1.5 h-3.5 w-4/5 rounded bg-surface" />
      <div className="mt-1.5 h-3 w-2/5 rounded bg-surface" />
    </div>
  );
}
