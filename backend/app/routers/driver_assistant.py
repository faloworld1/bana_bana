"""Assistant du livreur : comprend une phrase (texte ou voix) et propose une action sur ses missions.

Comme pour l'agriculteur, le serveur renvoie seulement une intention (et le code dicté) ;
l'interface demande confirmation avant toute écriture, et la livraison n'est validée
qu'après vérification du code par la fonction SQL advance_delivery.
"""

import asyncio
import re
import unicodedata
from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator

from app.ai import gemini
from app.auth import AuthenticatedUser, ai_user
from app.routers.speech import read_audio_upload, require_provider, transcribe_with

router = APIRouter()

DriverIntent = Literal[
    "accepter_livraison",
    "colis_recupere",
    "je_suis_arrive",
    "saisir_code",
    "voir_missions",
    "aide",
    "inconnu",
]
DRIVER_INTENTS: tuple[str, ...] = get_args(DriverIntent)
Language = Literal["fr", "wo"]
CODE_LENGTH = 4
# Changent l'état d'une mission : l'interface demande « Oui / Non ». Le code, lui, s'affiche
# dans le clavier et n'est envoyé qu'après l'appui sur « Valider ».
CONFIRMATION_INTENTS = frozenset({"accepter_livraison", "colis_recupere"})
MIN_CONFIDENCE = 0.6

# Chiffres dits en wolof (graphies courantes de la transcription ; à faire relire) et en français.
# Même règle que codeDigitsFromSpeech (frontend/src/lib/spokenCore.ts).
_DIGIT_WORDS = {
    "tus": "0", "benn": "1",
    "ñaar": "2", "naar": "2", "nyaar": "2", "niaar": "2",
    "ñett": "3", "nett": "3", "nyett": "3", "ñatt": "3", "natt": "3",
    "ñeent": "4", "neent": "4", "nyeent": "4",
    "juróom": "5", "juroom": "5",
    "zéro": "0", "zero": "0", "un": "1", "une": "1", "deux": "2", "trois": "3", "quatre": "4",
    "cinq": "5", "six": "6", "sept": "7", "huit": "8", "neuf": "9",
}
_WOLOF_FIVE = {"juróom", "juroom"}
_WOLOF_SMALL = {"benn", "ñaar", "naar", "nyaar", "niaar", "ñett", "nett", "nyett", "ñatt", "natt", "ñeent", "neent", "nyeent", "un", "une"}
# Dizaines et centaines : un code dit ainsi (« quatre-vingt-trois ») serait mal lu, on le redemande.
_REFUSED_WORDS = {
    "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "vingt", "vingts", "trente", "quarante",
    "cinquante", "soixante", "cent", "cents", "mille", "fukk", "fanweer", "téeméer", "teemeer", "junni",
}
_ASCII_DIGITS = re.compile(r"[0-9]+")


def code_from_speech(text: str) -> str | None:
    """« 4 7 0 2 », « quatre sept zéro deux », « ñeent juróom ñaar tus ñaar » → « 4702 » ; sinon None.

    Si la phrase contient des chiffres écrits, seuls ceux-là comptent. On ne devine pas :
    un code douteux est redemandé, car chaque essai raté rapproche du blocage.
    """
    tokens = [t for t in re.split(r"[\s,.;:!?'’-]+", unicodedata.normalize("NFC", text.casefold())) if t]
    if any(token in _REFUSED_WORDS for token in tokens):
        return None
    written = "".join(token for token in tokens if _ASCII_DIGITS.fullmatch(token))
    if written:
        return written if len(written) == CODE_LENGTH else None
    digits = ""
    index = 0
    while index < len(tokens):
        token = tokens[index]
        following = tokens[index + 1] if index + 1 < len(tokens) else ""
        if token in _WOLOF_FIVE and following in _WOLOF_SMALL:
            digits += str(5 + int(_DIGIT_WORDS[following]))
            index += 1
        elif token in _DIGIT_WORDS:
            digits += _DIGIT_WORDS[token]
        index += 1
    return digits if len(digits) == CODE_LENGTH else None


class DriverRequest(BaseModel):
    texte: str = Field(min_length=2, max_length=500)
    langue: Language = "wo"

    @field_validator("texte")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("La phrase est trop courte.")
        return value


class _DriverGuess(BaseModel):
    intention: str = "inconnu"
    confiance: float = Field(default=0.0, ge=0.0, le=1.0)
    code: str | None = None

    @field_validator("intention", mode="before")
    @classmethod
    def known_intent(cls, value: object) -> str:
        return value if isinstance(value, str) and value in DRIVER_INTENTS else "inconnu"

    @field_validator("confiance", mode="before")
    @classmethod
    def clamp(cls, value: object) -> float:
        try:
            return min(1.0, max(0.0, float(value)))
        except (TypeError, ValueError):
            return 0.0

    @field_validator("code", mode="before")
    @classmethod
    def four_digits(cls, value: object) -> str | None:
        text = str(value).strip() if value is not None else ""
        return text if re.fullmatch(r"\d{4}", text) else None


class DriverReply(BaseModel):
    intention: DriverIntent
    confiance: float
    code: str | None = Field(default=None, pattern=r"^[0-9]{4}$")
    besoin_confirmation: bool = False
    texte_compris: str
    langue: Language
    demo: bool = False


DRIVER_PROMPT = """Tu es l'assistant de Bana-Bana pour les livreurs (moto tiak-tiak, voiture, camion) au Sénégal.
Le livreur parle souvent wolof, parfois mélangé au français. Classe sa phrase dans UNE intention :
- accepter_livraison : il prend une mission (ex. « dinaa ko yobbu », « j'accepte la livraison »)
- colis_recupere : il a récupéré la marchandise et part livrer (ex. « jël naa ko », « j'ai le colis »)
- je_suis_arrive : il est arrivé chez le client (ex. « agsi naa », « je suis arrivé »)
- saisir_code : il donne le code de livraison du client (ex. « code bi mooy 4702 »)
- voir_missions : il veut voir ses missions
- aide : il demande de l'aide
- inconnu : rien de tout cela, ou phrase incompréhensible
Pour saisir_code, donne "code" : exactement 4 chiffres dans l'ordre dit (les chiffres peuvent être dits
en wolof : tus 0, benn 1, ñaar 2, ñett 3, ñeent 4, juróom 5, juróom benn 6, juróom ñaar 7, juróom ñett 8,
juróom ñeent 9). Si tu n'es pas sûr des 4 chiffres, mets "code" à null : n'invente rien.
confiance : nombre entre 0 et 1, ta certitude sur l'intention.
Réponds uniquement en JSON : {"intention": "...", "confiance": 0.0, "code": "1234" ou null}"""


_DEMO_KEYWORDS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("saisir_code", ("code",)),
    ("je_suis_arrive", ("arrivé", "arrive", "agsi", "àgg", "agg naa")),
    ("colis_recupere", ("colis", "récupéré", "recupere", "jël naa", "jel naa", "je pars")),
    ("accepter_livraison", ("accepte", "nangu", "dinaa ko yobbu", "je prends")),
    ("voir_missions", ("mission", "liggéey", "liggeey", "livraisons")),
    ("aide", ("aide", "aidez", "ndimbal", "dimbali", "comment")),
)


def _reply(intent: str, confidence: float, code: str | None, request: DriverRequest, *, demo: bool) -> DriverReply:
    if confidence < MIN_CONFIDENCE:
        intent, code = "inconnu", None
    if intent != "saisir_code":
        code = None
    elif code is None:
        # Le modèle n'a pas donné le code : on tente la lecture simple des chiffres dits.
        code = code_from_speech(request.texte)
    return DriverReply(
        intention=intent,
        confiance=round(confidence, 2),
        code=code,
        besoin_confirmation=intent in CONFIRMATION_INTENTS,
        texte_compris=request.texte,
        langue=request.langue,
        demo=demo,
    )


def _demo_intent(request: DriverRequest) -> DriverReply:
    """Classement par mots-clés, uniquement quand aucune clé Gemini n'est configurée."""
    text = request.texte.casefold()
    intent = "inconnu"
    for candidate, words in _DEMO_KEYWORDS:
        if any(word in text for word in words):
            intent = candidate
            break
    if intent == "inconnu" and code_from_speech(request.texte):
        intent = "saisir_code"
    return _reply(intent, 0.7 if intent != "inconnu" else 0.0, None, request, demo=True)


async def _understand(request: DriverRequest) -> DriverReply:
    if not gemini.is_configured():
        return _demo_intent(request)
    try:
        guess = await asyncio.to_thread(
            gemini.generate_json,
            DRIVER_PROMPT,
            _DriverGuess,
            text=f"Langue annoncée : {request.langue}\nPhrase : {request.texte}",
        )
    except (gemini.AIUnavailable, gemini.AINotConfigured):
        raise HTTPException(
            status_code=502,
            detail="L’assistant est temporairement indisponible. Utilisez les boutons.",
        ) from None
    return _reply(guess.intention, guess.confiance, guess.code, request, demo=False)


def _require_driver(user: AuthenticatedUser) -> None:
    if user.role != "livreur":
        raise HTTPException(status_code=403, detail="Cet assistant est réservé aux livreurs.")


@router.post("/livreur/assistant/texte", response_model=DriverReply)
async def driver_assistant_text(
    request: DriverRequest,
    user: Annotated[AuthenticatedUser, Depends(ai_user)],
):
    """Phrase déjà transcrite (reconnaissance vocale du navigateur)."""
    _require_driver(user)
    return await _understand(request)


@router.post("/livreur/assistant/voix", response_model=DriverReply)
async def driver_assistant_voice(
    user: Annotated[AuthenticatedUser, Depends(ai_user)],
    file: UploadFile = File(...),
    langue: Language = Form(default="wo"),
):
    """Audio court : transcription (fournisseur de la langue) puis compréhension."""
    _require_driver(user)
    try:
        provider = require_provider(langue)
    except HTTPException:
        await file.close()
        raise
    audio = await read_audio_upload(file)
    text = await transcribe_with(provider, audio, langue)
    if len(text.strip()) < 2:
        raise HTTPException(status_code=422, detail="Je n’ai pas bien entendu. Réessayez plus près du téléphone.")
    return await _understand(DriverRequest(texte=text[:500], langue=langue))
