"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AssistantReply,
  askAssistantText,
  askAssistantVoice,
  getSpeechCapabilities,
  SpeechCapabilities,
} from "@/lib/api";
import { getAppMessages } from "@/lib/i18n";
import { savePrefill } from "@/lib/productPrefill";
import { aiErrorText, voiceCaptureText } from "@/lib/aiErrors";
import { useLocale } from "@/contexts/LocaleContext";
import ConfirmBar from "@/components/voice/ConfirmBar";
import VoiceButton from "@/components/voice/VoiceButton";
import { say, stopSpeaking } from "@/components/voice/speak";
import { spokenMessage, type SpokenPhrase } from "@/lib/spoken";
import { QUICK_PRODUCTS } from "@/lib/constants";
import { useVoiceCapture, VoiceCapture } from "@/components/voice/useVoiceCapture";

const INTENT_ICONS: Record<AssistantReply["intention"], string> = {
  publier_produit: "🧺",
  modifier_stock: "⚖️",
  voir_commandes: "📦",
  accepter_commande: "📦✅",
  refuser_commande: "📦❌",
  voir_argent: "💰",
  aide: "❓",
  inconnu: "🤔",
};

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Assistant vocal de l'accueil agriculteur : écoute, comprend, redit, puis agit après confirmation. */
export default function FarmerAssistant() {
  const { locale } = useLocale();
  const messages = getAppMessages(locale);
  const router = useRouter();
  const [thinking, setThinking] = useState(false);
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState("");
  const [caps, setCaps] = useState<SpeechCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    getSpeechCapabilities()
      .then((value) => {
        if (active) setCaps(value);
      })
      .catch(() => {
        // Inconnu : on tente, et l'erreur éventuelle du serveur sera traduite.
      });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, []);

  const errorMessage = (err: unknown) =>
    aiErrorText(err, messages, { locale, fallback: messages.assistantNotUnderstood, voice: true });

  /** Nom de produit : clip si c'est un produit courant connu, sinon texte libre (pas de clip). */
  const productValue = (nom: string) => {
    const known = QUICK_PRODUCTS.find(
      (item) => [item.name, item.wolof].some((label) => label.toLowerCase() === nom.trim().toLowerCase())
    );
    return known ? { product: known.name, label: locale === "wo" ? known.wolof : known.name } : nom;
  };

  /** Phrase à afficher et à dire (clips wolof si enregistrés), toujours tirée de i18n.ts. */
  const describe = (answer: AssistantReply): SpokenPhrase => {
    const product = answer.produit;
    switch (answer.intention) {
      case "publier_produit": {
        if (!product?.nom) return spokenMessage(locale, "assistantSellWhat");
        if (!answer.champs_manquants.length && product.quantite_kg && product.prix_cfa_kg) {
          return spokenMessage(locale, "assistantPublish", {
            nom: productValue(product.nom),
            quantite: product.quantite_kg,
            prix: { price: product.prix_cfa_kg },
          });
        }
        // Libellés faits pour être dits (« le prix »), pas les libellés de champ (« Prix (CFA/kg) »).
        const spoken = { nom: "spokenName", quantite_kg: "spokenQuantity", prix_cfa_kg: "spokenPrice" } as const;
        return spokenMessage(locale, "assistantPublishPartial", {
          nom: productValue(product.nom),
          champs: { labels: answer.champs_manquants.map((field) => spoken[field]) },
        });
      }
      case "modifier_stock":
        return spokenMessage(locale, "assistantStock", { nom: productValue(product?.nom ?? "") });
      case "accepter_commande":
        return spokenMessage(locale, "assistantAcceptOrder");
      case "refuser_commande":
        return spokenMessage(locale, "assistantRefuseOrder");
      case "voir_commandes":
        return spokenMessage(locale, "assistantOrders");
      case "voir_argent":
        return spokenMessage(locale, "assistantMoney");
      case "aide":
        return spokenMessage(locale, "assistantHelp");
      default:
        return spokenMessage(locale, "assistantNotUnderstood");
    }
  };

  /** Actions sans écriture : on y va tout de suite (la décision sur une commande reste un bouton). */
  const navigate = (answer: AssistantReply) => {
    if (["voir_commandes", "accepter_commande", "refuser_commande"].includes(answer.intention)) {
      scrollToSection("commandes");
    }
    if (answer.intention === "voir_argent") scrollToSection("portefeuille");
    // Laisser le temps d'entendre « J'ouvre le guide » avant de changer de page.
    if (answer.intention === "aide") setTimeout(() => router.push("/agriculteur/guide"), 1500);
  };

  const handleReply = (answer: AssistantReply) => {
    const spokenPhrase = describe(answer);
    setReply(answer);
    setPhrase(spokenPhrase.text);
    void say(spokenPhrase, locale);
    if (!answer.besoin_confirmation) navigate(answer);
  };

  const handleCapture = async (capture: VoiceCapture) => {
    setThinking(true);
    setError("");
    try {
      const answer =
        capture.kind === "text"
          ? await askAssistantText(capture.text, locale)
          : await askAssistantVoice(capture.blob, locale);
      handleReply(answer);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setThinking(false);
    }
  };

  const { recording, start, stop } = useVoiceCapture({
    locale,
    onCapture: (capture) => void handleCapture(capture),
    onError: (reason) => setError(voiceCaptureText(reason, messages)),
  });

  const begin = () => {
    stopSpeaking();
    setReply(null);
    setPhrase("");
    setError("");
    if (locale === "wo" && caps && !caps.wo) {
      setError(messages.voiceWolofSoon);
      return;
    }
    void start();
  };

  const confirm = () => {
    if (!reply) return;
    if (reply.intention === "publier_produit") {
      if (reply.produit) savePrefill(reply.produit);
      router.push("/agriculteur/nouveau");
      return;
    }
    if (reply.intention === "modifier_stock") scrollToSection("produits");
    setReply(null);
    setPhrase("");
  };

  const cancel = () => {
    stopSpeaking();
    setReply(null);
    setPhrase("");
  };

  // En wolof, tant que le serveur ne sait pas transcrire (ou qu'on ne le sait pas encore),
  // pas de micro : un bouton qui ne répond pas est une impasse pour qui ne lit pas.
  if (locale === "wo" && caps?.wo !== true) return null;

  const status = recording ? messages.assistantListening : thinking ? messages.assistantThinking : messages.assistantHint;

  return (
    <section aria-label={messages.assistantTitle} className="mb-6 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <VoiceButton
          size="lg"
          recording={recording}
          busy={thinking}
          onStart={begin}
          onStop={stop}
          labelIdle={messages.assistantTitle}
          labelRecording={messages.stopListening}
        />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-bana-green">{messages.assistantTitle}</h2>
          <p role="status" className="text-base text-gray-800">
            {status}
          </p>
        </div>
      </div>

      {error && <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}

      {reply && (
        <div className="mt-4 space-y-3">
          {reply.demo && (
            <p className="rounded-xl bg-amber-50 px-4 py-2 text-base font-semibold text-amber-900">
              <span aria-hidden="true">⚠️ </span>
              {messages.assistantDemoNotice}
            </p>
          )}
          <p className="text-base text-gray-700">
            {messages.assistantYouSaid} « {reply.texte_compris} »
          </p>
          <p className="flex items-start gap-3 text-xl font-bold">
            <span aria-hidden="true" className="text-4xl">
              {INTENT_ICONS[reply.intention]}
            </span>
            <span>{phrase}</span>
          </p>
          {reply.besoin_confirmation && (
            <ConfirmBar onConfirm={confirm} onCancel={cancel} yesLabel={messages.yes} noLabel={messages.no} />
          )}
        </div>
      )}
    </section>
  );
}
