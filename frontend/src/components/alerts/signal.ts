/**
 * Signal d'alerte sans fichier ni service externe : un son court généré par le navigateur
 * (Web Audio, rien à télécharger en 3G), une vibration, et une notification système si
 * l'application est en arrière-plan et que la personne l'a autorisé.
 * Limite honnête : si le téléphone a fermé ou endormi l'application, rien n'arrive (il faudrait
 * un service de notifications « push », hors de cette étape).
 */
export type AlertKind = "order" | "mission" | "info";

let audioContext: AudioContext | null = null;
let unlockInstalled = false;
const soundListeners = new Set<(ready: boolean) => void>();

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) {
    audioContext = new Ctor();
    const ctx = audioContext;
    ctx.onstatechange = () => soundListeners.forEach((cb) => cb(ctx.state === "running"));
  }
  return audioContext;
}

/** null : pas de son possible sur ce navigateur ; false : bloqué tant que l'écran n'est pas touché. */
export function isAlertSoundReady(): boolean | null {
  const ctx = context();
  if (!ctx) return null;
  return ctx.state === "running";
}

export function onAlertSoundChange(cb: (ready: boolean) => void): () => void {
  soundListeners.add(cb);
  return () => soundListeners.delete(cb);
}

/** Tente de rendre le son ; à appeler pendant un toucher (exigence des navigateurs). */
export function resumeAlertSound(): Promise<boolean> {
  const ctx = context();
  if (!ctx) return Promise.resolve(false);
  if (ctx.state === "running") return Promise.resolve(true);
  return ctx.resume().then(
    () => ctx.state === "running",
    () => false
  );
}

/**
 * Les navigateurs n'autorisent le son qu'après un geste. Au doigt, c'est le relâchement
 * (pointerup, touchend, click) qui compte ; on réessaie à chaque geste et au retour à l'écran
 * (un appel téléphonique peut suspendre le son) : les écouteurs restent en place.
 */
export function installAlertSoundUnlock() {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const unlock = () => {
    if (isAlertSoundReady() === false) void resumeAlertSound();
  };
  for (const type of ["pointerup", "touchend", "click", "keydown"]) {
    window.addEventListener(type, unlock, { passive: true });
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") unlock();
  });
}

// Notes (Hz) et durée de chaque note : plus long et répété pour le livreur (moto, marché bruyant).
const PATTERNS: Record<AlertKind, { notes: number[]; noteS: number; repeat: number }> = {
  order: { notes: [660, 880, 1100], noteS: 0.25, repeat: 2 },
  mission: { notes: [880, 660, 880], noteS: 0.3, repeat: 3 },
  info: { notes: [740, 990], noteS: 0.16, repeat: 1 },
};

/** Durée du son, pour ne parler qu'après lui. */
export function chimeDurationMs(kind: AlertKind): number {
  const p = PATTERNS[kind];
  return Math.round(p.repeat * (p.notes.length * p.noteS + 0.25) * 1000);
}

/** Quelques notes ; silencieux si le navigateur bloque encore le son. */
export function chime(kind: AlertKind) {
  const ctx = context();
  if (!ctx) return;
  // Encore bloqué : on demande la reprise (utile au prochain son) et on se tait cette fois.
  if (ctx.state !== "running") {
    void ctx.resume();
    return;
  }
  const { notes, noteS, repeat } = PATTERNS[kind];
  let t = ctx.currentTime;
  for (let r = 0; r < repeat; r += 1) {
    for (const frequency of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + noteS - 0.02);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + noteS);
      t += noteS;
    }
    t += 0.25;
  }
}

const VIBRATION: Record<AlertKind, number | number[]> = {
  order: [300, 150, 300, 150, 300],
  mission: [400, 150, 400, 150, 400],
  info: 150,
};

export function buzz(kind: AlertKind) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  navigator.vibrate(VIBRATION[kind]);
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * Notification système, seulement si l'application n'est pas à l'écran (sinon le bandeau suffit).
 * `tag` propre à chaque commande ou mission, et `renotify` : chaque alerte sonne (Android).
 * `url` est un chemin du site, ouvert au toucher (voir worker/index.js).
 */
export async function systemNotify(title: string, body: string, tag: string, url: string, kind: AlertKind = "info") {
  if (!notificationsSupported() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  const options = {
    body,
    tag,
    renotify: true,
    vibrate: VIBRATION[kind],
    icon: "/icons/icon-192.png",
    data: { url },
  } as NotificationOptions;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) {
      await registration.showNotification(title, options);
      return;
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Navigateur sans notifications utilisables : le son et la vibration ont suffi.
  }
}

/** Son + vibration + notification (si en arrière-plan). La voix est ajoutée par l'appelant (say). */
export function signalAlert(kind: AlertKind, title: string, body: string, tag: string, url: string) {
  chime(kind);
  buzz(kind);
  void systemNotify(title, body, tag, url, kind);
}
