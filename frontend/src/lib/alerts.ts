/**
 * Alertes dans l'application : quoi signaler après un rechargement déclenché par Realtime.
 * Le premier chargement sert de référence (on ne sonne pas pour ce qui était déjà là).
 */

export interface OrderSnapshot {
  id: string;
  statut: string;
  paiement_statut?: string | null;
}

/** Commande que l'agriculteur doit accepter ou refuser (payée, ou ancienne commande). */
export function isFarmerActionable(order: OrderSnapshot): boolean {
  return (
    order.statut === "en_attente" &&
    (order.paiement_statut === "escrowe_demo" || order.paiement_statut === "legacy")
  );
}

/** Identifiants apparus depuis la référence ; aucun au premier chargement (référence nulle). */
export function newIds(previous: ReadonlySet<string> | null, current: readonly string[]): string[] {
  if (!previous) return [];
  return current.filter((id) => !previous.has(id));
}

/** Nouvelles commandes à accepter pour l'agriculteur. */
export function newFarmerOrders(previous: ReadonlySet<string> | null, orders: OrderSnapshot[]): string[] {
  return newIds(previous, orders.filter(isFarmerActionable).map((o) => o.id));
}

export const BUYER_ALERT_STATUSES = ["confirmee", "en_livraison", "livree", "annulee"] as const;
export type BuyerAlertStatus = (typeof BUYER_ALERT_STATUSES)[number];

export interface BuyerChange {
  id: string;
  statut: BuyerAlertStatus;
}

/** Commandes de l'acheteur dont le statut a avancé depuis la référence. */
export function buyerStatusChanges(
  previous: ReadonlyMap<string, string> | null,
  orders: OrderSnapshot[]
): BuyerChange[] {
  if (!previous) return [];
  return orders.flatMap((o) => {
    const before = previous.get(o.id);
    if (before === undefined || before === o.statut) return [];
    return (BUYER_ALERT_STATUSES as readonly string[]).includes(o.statut)
      ? [{ id: o.id, statut: o.statut as BuyerAlertStatus }]
      : [];
  });
}

export function statusMap(orders: OrderSnapshot[]): Map<string, string> {
  return new Map(orders.map((o) => [o.id, o.statut]));
}

/** Missions libres qui valent une alerte : portables par le véhicule, et moins de 3 missions en cours. */
export function driverAlertableMissions(
  open: { id: string; quantite: number | string }[],
  capacityKg: number | null | undefined,
  activeMissions: number
): string[] {
  if (activeMissions >= 3) return [];
  return open
    .filter((m) => capacityKg == null || Number(m.quantite) <= capacityKg)
    .map((m) => m.id);
}

// Changements faits par la personne elle-même sur cet appareil (ex. son annulation) : pas d'alerte.
const selfChanges = new Set<string>();

export function markSelfChange(orderId: string) {
  selfChanges.add(orderId);
}

/** L'action a échoué : rien ne change, on oublie la déclaration. */
export function forgetSelfChange(orderId: string) {
  selfChanges.delete(orderId);
}

/** Retire (une fois) les changements déclarés par la personne elle-même. */
export function withoutSelfChanges(changes: BuyerChange[]): BuyerChange[] {
  return changes.filter((c) => {
    if (!selfChanges.has(c.id)) return true;
    selfChanges.delete(c.id);
    return false;
  });
}

/**
 * Chargements concurrents (Realtime, retour à l'écran, après une action) : seule la réponse du
 * dernier lancé est appliquée, sinon une vieille réponse ferait sonner deux fois la même alerte.
 */
export function latestRequestGuard() {
  let last = 0;
  return () => {
    const mine = ++last;
    return () => mine === last;
  };
}
