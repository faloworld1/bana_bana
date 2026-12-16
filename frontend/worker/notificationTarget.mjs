/**
 * Adresse ouverte au toucher d'une notification : toujours une page du site lui-même.
 * On résout l'adresse puis on compare l'origine (un simple « commence par / » laisserait passer
 * « /\evil.com », que le navigateur lit comme un autre site).
 */
export function notificationTarget(raw, origin) {
  if (typeof raw !== "string") return `${origin}/`;
  try {
    const url = new URL(raw, origin);
    return url.origin === origin ? url.href : `${origin}/`;
  } catch {
    return `${origin}/`;
  }
}
