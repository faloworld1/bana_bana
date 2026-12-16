let sequence = 0;

/**
 * Nom de canal Realtime unique dans la page. Deux abonnements montés dans la même milliseconde
 * (Date.now() identique) recevraient sinon le même canal, et le second planterait la page.
 */
export function liveChannelName(prefix: string, key: string): string {
  sequence += 1;
  return `${prefix}-${key}-${sequence}`;
}
