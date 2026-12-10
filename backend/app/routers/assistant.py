"""Assistant de l'agriculteur : comprend une phrase (texte ou voix) et propose une action.

Le serveur renvoie uniquement des données structurées (intention, champs, confiance).
L'interface compose la phrase à dire avec ses textes i18n relus, et rien n'est écrit
en base sans confirmation explicite de l'agriculteur.
"""

import asyncio
import re
from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator

from app.ai import gemini
from app.ai.catalog import ProductCategory, normalize_category
from app.auth import AuthenticatedUser, ai_user
from app.routers.product_voice import DEREM_IN_CFA, _parse_demo_phrase
from app.routers.speech import read_audio_upload, require_provider, transcribe_with

router = APIRouter()

Intent = Literal[
    "publier_produit",
    "modifier_stock",
    "voir_commandes",
    "accepter_commande",
    "refuser_commande",
    "voir_argent",
    "aide",
    "inconnu",
]
INTENTS: tuple[str, ...] = get_args(Intent)
Screen = Literal["accueil", "nouveau_produit", "commandes"]
Language = Literal["fr", "wo"]

# Actions où l'assistant propose de pré-remplir ou d'ouvrir un écran d'édition : l'interface
# demande « Oui / Non ». Accepter ou refuser une commande n'est jamais fait par l'assistant :
# il ouvre seulement la liste, et la décision reste un bouton dans cette liste.
CONFIRMATION_INTENTS = frozenset({"publier_produit", "modifier_stock"})
# En dessous, l'assistant redemande au lieu de deviner.
MIN_CONFIDENCE = 0.6


MAX_QUANTITY_KG = 1_000_000
MAX_PRICE_CFA_KG = 10_000_000


def _within(value: float | None, limit: float) -> float | None:
    """Valeur entendue hors bornes : on la laisse vide pour que l'agriculteur la redise."""
    return value if value is not None and 0 < value <= limit else None


class AssistantProduct(BaseModel):
    nom: str | None = Field(default=None, max_length=120)
    quantite_kg: float | None = Field(default=None, gt=0, le=MAX_QUANTITY_KG)
    prix_cfa_kg: float | None = Field(default=None, gt=0, le=MAX_PRICE_CFA_KG)
    categorie: ProductCategory | None = None

    @field_validator("nom", mode="before")
    @classmethod
    def clean_name(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("categorie", mode="before")
    @classmethod
    def known_category(cls, value: object) -> object:
        return None if value is None else normalize_category(value)

    def missing_fields(self) -> list[str]:
        return [name for name in ("nom", "quantite_kg", "prix_cfa_kg") if getattr(self, name) is None]


class _IntentGuess(BaseModel):
    """Sortie brute du modèle, validée avant tout usage."""

    intention: Intent = "inconnu"
    confiance: float = Field(default=0.0, ge=0.0, le=1.0)
    produit: AssistantProduct | None = None

    @field_validator("intention", mode="before")
    @classmethod
    def known_intent(cls, value: object) -> str:
        return value if isinstance(value, str) and value in INTENTS else "inconnu"

    @field_validator("confiance", mode="before")
    @classmethod
    def clamp_confidence(cls, value: object) -> float:
        try:
            return min(max(float(value), 0.0), 1.0)
        except (TypeError, ValueError):
            return 0.0


class AssistantRequest(BaseModel):
    texte: str = Field(min_length=2, max_length=500)
    langue: Language = "wo"
    ecran: Screen = "accueil"

    @field_validator("texte")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("La phrase est trop courte.")
        return value


class AssistantReply(BaseModel):
    intention: Intent
    confiance: float
    produit: AssistantProduct | None = None
    champs_manquants: list[str] = Field(default_factory=list)
    besoin_confirmation: bool = False
    texte_compris: str
    langue: Language
    demo: bool = False


INTENT_PROMPT = f"""Tu es l'assistant de Bana-Bana, une application qui aide les agriculteurs du Sénégal
à vendre leurs récoltes. L'agriculteur parle souvent wolof, parfois mélangé au français.
Classe sa phrase dans UNE intention :
- publier_produit : il veut vendre ou proposer un produit (ex. « dama bëgg jaay tamaate », « j'ai 20 kg de mil »)
- modifier_stock : il change la quantité d'un produit déjà en vente (ex. « des na 10 kilo rekk »)
- voir_commandes : il veut voir les commandes reçues
- accepter_commande / refuser_commande : il accepte ou refuse une commande
- voir_argent : il veut savoir combien il a gagné (xaalis, argent, solde)
- aide : il demande de l'aide ou ne sait pas quoi faire
- inconnu : rien de tout cela, ou phrase incompréhensible
Pour publier_produit et modifier_stock, extrais aussi le produit :
nom (en français si possible), quantite_kg, prix_cfa_kg, categorie
(legumes, fruits, cereales, tubercules, epices, autres). Mets null pour toute valeur non dite : n'invente rien.
Prix : 1 dërëm = {DEREM_IN_CFA} francs CFA ; un prix dit en dërëm doit être multiplié par {DEREM_IN_CFA}.
Grammes → kilogrammes. Ne convertis pas les sacs ou bassines en kg (mets quantite_kg à null).
confiance : nombre entre 0 et 1, ta certitude sur l'intention.
Réponds uniquement en JSON : {{"intention": "...", "confiance": 0.0, "produit": {{...}} ou null}}"""


# ------------------------------------------------------------- mode démo

_DEMO_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("refuser_commande", ("refuse", "bañ", "ban na")),
    ("accepter_commande", ("accepte", "nangu", "nangoo")),
    ("voir_argent", ("argent", "solde", "gagné", "xaalis", "portefeuille")),
    ("voir_commandes", ("commande", "kumand", "jënd", "jend")),
    ("modifier_stock", ("stock", "des na", "il reste", "reste")),
    ("aide", ("aide", "aidez", "comment", "ndimbal", "dimbali", "naka laa")),
    ("publier_produit", ("vends", "vendre", "publier", "jaay", "am naa", "j'ai")),
)
_HAS_QUANTITY_OR_PRICE = re.compile(r"\d", flags=re.UNICODE)


def _demo_intent(request: AssistantRequest) -> AssistantReply:
    """Classement par mots-clés, uniquement quand aucune clé Gemini n'est configurée."""
    text = request.texte.casefold()
    intent = "inconnu"
    for candidate, words in _DEMO_KEYWORDS:
        if any(word in text for word in words):
            intent = candidate
            break
    if intent == "inconnu" and _HAS_QUANTITY_OR_PRICE.search(text):
        intent = "publier_produit"

    product = None
    if intent in {"publier_produit", "modifier_stock"}:
        parsed = _parse_demo_phrase(request.texte)
        product = AssistantProduct(
            nom=_strip_intent_words(parsed.nom),
            quantite_kg=_within(parsed.quantite_kg, MAX_QUANTITY_KG),
            prix_cfa_kg=_within(parsed.prix_cfa_kg, MAX_PRICE_CFA_KG),
            categorie=parsed.categorie,
        )
    return _reply(intent, 0.7 if intent != "inconnu" else 0.0, product, request, demo=True)


def _strip_intent_words(name: str) -> str | None:
    name = re.sub(
        r"\b(?:dama|bëgg|begg|jaay|am|naa|na|rekk|kilo|bi|je|vends|j'ai|des|de|du)\b",
        " ",
        name,
        flags=re.IGNORECASE,
    )
    name = " ".join(name.split())[:120].strip()
    return name or None


# ------------------------------------------------------------- logique

def _reply(
    intent: str,
    confidence: float,
    product: AssistantProduct | None,
    request: AssistantRequest,
    *,
    demo: bool,
) -> AssistantReply:
    if confidence < MIN_CONFIDENCE:
        intent, product = "inconnu", None
    if intent not in {"publier_produit", "modifier_stock"}:
        product = None
    missing = product.missing_fields() if intent == "publier_produit" and product else []
    if intent == "publier_produit" and product is None:
        missing = ["nom", "quantite_kg", "prix_cfa_kg"]
    return AssistantReply(
        intention=intent,
        confiance=round(confidence, 2),
        produit=product,
        champs_manquants=missing,
        besoin_confirmation=intent in CONFIRMATION_INTENTS,
        texte_compris=request.texte,
        langue=request.langue,
        demo=demo,
    )


async def _understand(request: AssistantRequest) -> AssistantReply:
    if not gemini.is_configured():
        return _demo_intent(request)
    try:
        guess = await asyncio.to_thread(
            gemini.generate_json,
            INTENT_PROMPT,
            _IntentGuess,
            text=f"Langue annoncée : {request.langue}\nÉcran : {request.ecran}\nPhrase : {request.texte}",
        )
    except (gemini.AIUnavailable, gemini.AINotConfigured):
        raise HTTPException(
            status_code=502,
            detail="L’assistant est temporairement indisponible. Utilisez les boutons.",
        ) from None
    return _reply(guess.intention, guess.confiance, guess.produit, request, demo=False)


def _require_farmer(user: AuthenticatedUser) -> None:
    if user.role != "agriculteur":
        raise HTTPException(status_code=403, detail="L’assistant est réservé aux agriculteurs pour l’instant.")


@router.post("/assistant/texte", response_model=AssistantReply)
async def assistant_text(
    request: AssistantRequest,
    user: Annotated[AuthenticatedUser, Depends(ai_user)],
):
    """Phrase déjà transcrite (par exemple par la reconnaissance vocale du navigateur)."""
    _require_farmer(user)
    return await _understand(request)


@router.post("/assistant/voix", response_model=AssistantReply)
async def assistant_voice(
    user: Annotated[AuthenticatedUser, Depends(ai_user)],
    file: UploadFile = File(...),
    langue: Language = Form(default="wo"),
    ecran: Screen = Form(default="accueil"),
):
    """Audio court : transcription (fournisseur de la langue) puis compréhension."""
    _require_farmer(user)
    try:
        provider = require_provider(langue)
    except HTTPException:
        await file.close()
        raise
    audio = await read_audio_upload(file)
    text = await transcribe_with(provider, audio, langue)
    if len(text.strip()) < 2:
        raise HTTPException(status_code=422, detail="Je n’ai pas bien entendu. Réessayez plus près du téléphone.")
    return await _understand(AssistantRequest(texte=text[:500], langue=langue, ecran=ecran))
