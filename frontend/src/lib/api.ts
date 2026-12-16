import { VisionResult } from "./types";
import type { Locale } from "@/contexts/LocaleContext";
import { createClient } from "@/lib/supabase/client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

/** Erreur d'API qui garde le statut HTTP, pour afficher un message traduit (401, 429, 503…). */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Délais maximaux côté navigateur (ms), au-dessus des délais du serveur
 * (GEMINI_TIMEOUT_SECONDS = 30, ASR_TIMEOUT_SECONDS = 60) et du réveil de Render gratuit,
 * pour ne pas annoncer « réseau lent » pendant que le serveur travaille encore.
 */
const TIMEOUT = { short: 20000, ai: 60000, voice: 100000, order: 45000 } as const;

/** Statuts « réseau » : 0 = hors ligne ou serveur injoignable, 408 = délai dépassé. */
export const NETWORK_OFFLINE = 0;
export const NETWORK_TIMEOUT = 408;

/**
 * fetch avec délai maximal (réseau 3G, réveil du serveur gratuit) et erreurs réseau typées,
 * pour que l'interface dise « pas de connexion » plutôt que « je n'ai pas compris ».
 */
async function apiFetch(url: string, init: RequestInit = {}, timeoutMs: number = TIMEOUT.short): Promise<Response> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ApiError(NETWORK_OFFLINE, "Hors ligne");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(NETWORK_TIMEOUT, "Délai dépassé");
    }
    throw new ApiError(NETWORK_OFFLINE, "Serveur injoignable");
  } finally {
    clearTimeout(timer);
  }
}

/** En-tête d'authentification pour les routes IA (jeton de session Supabase). */
async function aiAuthHeaders(): Promise<Record<string, string>> {
  const { data, error } = await createClient().auth.getSession();
  if (error || !data.session) {
    throw new ApiError(401, "Reconnectez-vous pour utiliser cette fonction.");
  }
  return { Authorization: `Bearer ${data.session.access_token}` };
}

/** Erreur d'API avec le message du serveur, sinon un message de repli. */
async function apiError(res: Response, fallback: string): Promise<ApiError> {
  const payload = await res.json().catch(() => null);
  return new ApiError(res.status, payload && typeof payload.detail === "string" ? payload.detail : fallback);
}

export interface SpeechCapabilities {
  fr: boolean;
  wo: boolean;
}

/** Langues pour lesquelles le serveur sait transcrire la voix. */
export async function getSpeechCapabilities(): Promise<SpeechCapabilities> {
  const res = await apiFetch(`${API_URL}/api/speech/capabilities`, {}, TIMEOUT.short);
  if (!res.ok) throw await apiError(res, "Capacités vocales indisponibles");
  return res.json();
}

export interface ParsedProductDescription {
  nom: string;
  quantite_kg: number | null;
  prix_cfa_kg: number | null;
  categorie: string | null;
  demo: boolean;
}

export interface CreatedOrder {
  id: string;
  montant_produits: number;
  frais_livraison_xof: number;
  prix_total: number;
  distance_livraison_m: number;
  /** Vrai si la distance est estimée (vol d'oiseau × détour) faute de clé Google Maps. */
  distance_estimee?: boolean;
  paiement_statut: "non_paye";
  mode_paiement: "demo";
}

interface DeliveryLocation {
  latitude: number;
  longitude: number;
}

export async function createMarketplaceOrder(
  accessToken: string,
  order: {
    product_id: string;
    quantite: number;
    adresse_livraison: string;
    notes: string | null;
    delivery_location: DeliveryLocation;
  }
): Promise<CreatedOrder> {
  const res = await apiFetch(`${API_URL}/api/v1/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(order),
  }, TIMEOUT.order);
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { detail?: unknown };
    throw new Error(
      typeof payload.detail === "string" ? payload.detail : "Création de commande impossible."
    );
  }
  return res.json();
}

export async function simulateMarketplacePayment(
  accessToken: string,
  orderId: string
): Promise<void> {
  const res = await apiFetch(`${API_URL}/api/v1/payments/simulate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ order_id: orderId }),
  }, TIMEOUT.order);
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { detail?: unknown };
    throw new Error(
      typeof payload.detail === "string" ? payload.detail : "Paiement de démonstration impossible."
    );
  }
}

export async function identifyProduct(file: File): Promise<VisionResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiFetch(`${API_URL}/api/vision/identify`, {
    method: "POST",
    headers: await aiAuthHeaders(),
    body: form,
  }, TIMEOUT.ai);
  if (!res.ok) throw await apiError(res, "Erreur identification produit");
  return res.json();
}

export async function transcribeAudio(
  blob: Blob,
  language: Locale
): Promise<{ texte: string; langue: Locale }> {
  const form = new FormData();
  form.append("file", blob, "audio.webm");
  form.append("language", language);
  const res = await apiFetch(`${API_URL}/api/speech/transcribe`, {
    method: "POST",
    headers: await aiAuthHeaders(),
    body: form,
  }, TIMEOUT.voice);
  if (!res.ok) throw await apiError(res, "Erreur transcription vocale");
  return res.json();
}

export async function parseProductDescription(
  phrase: string,
  language: Locale
): Promise<ParsedProductDescription> {
  const res = await apiFetch(`${API_URL}/api/voice/parse-product`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await aiAuthHeaders()) },
    body: JSON.stringify({ phrase, langue: language }),
  }, TIMEOUT.ai);
  if (!res.ok) {
    throw await apiError(res, "Erreur d’extraction des informations produit");
  }
  return res.json();
}

export function compressImage(file: File, maxSize = 800, quality = 0.7): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      let { width, height } = img;
      if (width > height) {
        if (width > maxSize) {
          height = (height * maxSize) / width;
          width = maxSize;
        }
      } else if (height > maxSize) {
        width = (width * maxSize) / height;
        height = maxSize;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas non supporté"));
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);
          if (blob) resolve(blob);
          else reject(new Error("Compression échouée"));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => reject(new Error("Image invalide"));
    img.src = url;
  });
}

export type AssistantIntent =
  | "publier_produit"
  | "modifier_stock"
  | "voir_commandes"
  | "accepter_commande"
  | "refuser_commande"
  | "voir_argent"
  | "aide"
  | "inconnu";

export type AssistantScreen = "accueil" | "nouveau_produit" | "commandes";

export interface AssistantProduct {
  nom: string | null;
  quantite_kg: number | null;
  prix_cfa_kg: number | null;
  categorie: string | null;
}

export interface AssistantReply {
  intention: AssistantIntent;
  confiance: number;
  produit: AssistantProduct | null;
  champs_manquants: ("nom" | "quantite_kg" | "prix_cfa_kg")[];
  besoin_confirmation: boolean;
  texte_compris: string;
  langue: Locale;
  demo: boolean;
}

/** Assistant : phrase déjà transcrite (reconnaissance vocale du navigateur). */
export async function askAssistantText(
  texte: string,
  langue: Locale,
  ecran: AssistantScreen = "accueil"
): Promise<AssistantReply> {
  const res = await apiFetch(`${API_URL}/api/ai/assistant/texte`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await aiAuthHeaders()) },
    body: JSON.stringify({ texte, langue, ecran }),
  }, TIMEOUT.ai);
  if (!res.ok) throw await apiError(res, "Assistant indisponible");
  return res.json();
}

/** Assistant : audio court, transcrit puis compris par le serveur. */
export async function askAssistantVoice(
  blob: Blob,
  langue: Locale,
  ecran: AssistantScreen = "accueil"
): Promise<AssistantReply> {
  const form = new FormData();
  form.append("file", blob, "voix");
  form.append("langue", langue);
  form.append("ecran", ecran);
  const res = await apiFetch(`${API_URL}/api/ai/assistant/voix`, {
    method: "POST",
    headers: await aiAuthHeaders(),
    body: form,
  }, TIMEOUT.voice);
  if (!res.ok) throw await apiError(res, "Assistant indisponible");
  return res.json();
}

export type DriverIntent =
  | "accepter_livraison"
  | "colis_recupere"
  | "je_suis_arrive"
  | "saisir_code"
  | "voir_missions"
  | "aide"
  | "inconnu";

export interface DriverAssistantReply {
  intention: DriverIntent;
  confiance: number;
  /** 4 chiffres pour saisir_code ; à vérifier par le livreur avant envoi. */
  code: string | null;
  besoin_confirmation: boolean;
  texte_compris: string;
  langue: Locale;
  demo: boolean;
}

/** Assistant du livreur : phrase déjà transcrite. */
export async function askDriverAssistantText(texte: string, langue: Locale): Promise<DriverAssistantReply> {
  const res = await apiFetch(`${API_URL}/api/ai/livreur/assistant/texte`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await aiAuthHeaders()) },
    body: JSON.stringify({ texte, langue }),
  }, TIMEOUT.ai);
  if (!res.ok) throw await apiError(res, "Assistant indisponible");
  return res.json();
}

/** Assistant du livreur : audio court, transcrit puis compris par le serveur. */
export async function askDriverAssistantVoice(blob: Blob, langue: Locale): Promise<DriverAssistantReply> {
  const form = new FormData();
  form.append("file", blob, "voix");
  form.append("langue", langue);
  const res = await apiFetch(`${API_URL}/api/ai/livreur/assistant/voix`, {
    method: "POST",
    headers: await aiAuthHeaders(),
    body: form,
  }, TIMEOUT.voice);
  if (!res.ok) throw await apiError(res, "Assistant indisponible");
  return res.json();
}

export interface PriceHint {
  disponible: boolean;
  mediane: number | null;
  bas: number | null;
  haut: number | null;
  nombre: number;
  zone: "region" | "national" | null;
  jours: number;
}

/** Prix indicatif calculé sur les annonces récentes de la plateforme (jamais inventé). */
export async function getPriceHint(nom: string, categorie: string, region?: string | null): Promise<PriceHint> {
  const params = new URLSearchParams({ nom, categorie });
  if (region) params.set("region", region);
  const res = await apiFetch(`${API_URL}/api/v1/prix-indicatif?${params}`, { headers: await aiAuthHeaders() }, TIMEOUT.short);
  if (!res.ok) throw await apiError(res, "Prix indisponibles");
  return res.json();
}
