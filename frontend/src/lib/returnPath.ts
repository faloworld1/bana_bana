/**
 * Adresse de retour après connexion ou inscription (paramètre `next`).
 * Elle vient de l'URL, donc de n'importe qui : on n'accepte qu'un chemin de ce site, sinon un lien piégé
 * pourrait renvoyer l'utilisateur, juste après sa connexion, vers un faux site.
 */

const MAX_LENGTH = 512;

/** Le chemin s'il est sûr (« /… » sur ce site, hors pages de connexion), sinon null. */
export function safeReturnPath(raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_LENGTH) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // Barre oblique inverse et caractères de contrôle : les navigateurs les réécrivent (« /\evil » devient « //evil »).
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  if (raw === "/" || raw.startsWith("/auth/") || raw === "/auth") return null;
  return raw;
}

/** Ajoute `next` à un lien de connexion ou d'inscription, seulement si le chemin est sûr. */
export function withReturnPath(href: string, next: string | null | undefined): string {
  const path = safeReturnPath(next);
  if (!path) return href;
  return `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(path)}`;
}

/** Où aller une fois le rôle connu : l'adresse demandée si elle est dans l'espace du rôle, sinon son accueil. */
export function afterAuthPath(next: string | null | undefined, role: string): string {
  const home = `/${role}`;
  const path = safeReturnPath(next);
  if (path && (path === home || path.startsWith(`${home}/`) || path.startsWith(`${home}?`))) return path;
  return home;
}
