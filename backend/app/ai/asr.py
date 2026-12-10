"""Reconnaissance vocale : un fournisseur par langue, choisi par configuration.

- ASR_PROVIDER_FR : whisper (local), gemini, huggingface ou none
- ASR_PROVIDER_WO : gemini, huggingface ou none (Whisper ne connaît pas le wolof)

Le fournisseur wolof définitif se choisit avec scripts/benchmark_asr.py
(voir docs/PLAN_IA_AGRICULTEUR.md, phase 1).
"""

import importlib.util
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, Protocol

import httpx
from pydantic import BaseModel, Field

from app.ai import gemini
from app.config import settings

Language = Literal["fr", "wo"]
LANGUAGE_NAMES = {"fr": "français", "wo": "wolof"}


@dataclass(frozen=True)
class AudioInput:
    data: bytes
    mime_type: str
    extension: str


class AsrNotConfigured(Exception):
    """Aucun fournisseur utilisable pour cette langue sur ce serveur."""


class AsrUnavailable(Exception):
    """Le fournisseur a échoué ou a renvoyé une réponse inutilisable."""


class AsrProvider(Protocol):
    name: str

    def transcribe(self, audio: AudioInput, language: Language) -> str: ...


# ---------------------------------------------------------------- Gemini

GEMINI_PROMPT = """Transcris exactement ce que dit la personne dans cet audio.
Langue principale attendue : {langue}. Au Sénégal, on mélange souvent wolof et français :
écris chaque mot dans la langue où il est prononcé, sans traduire.
Écris les nombres en chiffres (ex. : 50 kilo, 400 francs).
N'ajoute rien qui n'est pas dit. Si l'audio est vide ou inaudible, renvoie un texte vide.
Réponds uniquement en JSON : {{"texte": "..."}}"""


class _GeminiTranscript(BaseModel):
    texte: str = Field(default="", max_length=2000)


class GeminiAsr:
    name = "gemini"

    def transcribe(self, audio: AudioInput, language: Language) -> str:
        try:
            result = gemini.generate_json(
                GEMINI_PROMPT.format(langue=LANGUAGE_NAMES[language]),
                _GeminiTranscript,
                audio=audio.data,
                audio_mime_type=audio.mime_type,
            )
        except gemini.AINotConfigured:
            raise AsrNotConfigured from None
        except gemini.AIUnavailable as exc:
            raise AsrUnavailable from exc
        return result.texte.strip()


# ---------------------------------------------------------- Hugging Face

class HuggingFaceAsr:
    """Point d'accès Hugging Face (Inference Endpoint) qui héberge un modèle wolof,
    par exemple CAYTU/whosper-large-v2 ou sokho2/mms-300m-wolof."""

    name = "huggingface"

    def transcribe(self, audio: AudioInput, language: Language) -> str:
        if not settings.hf_asr_endpoint_url or not settings.hf_api_token:
            raise AsrNotConfigured
        try:
            response = httpx.post(
                settings.hf_asr_endpoint_url,
                content=audio.data,
                headers={
                    "Authorization": f"Bearer {settings.hf_api_token}",
                    "Content-Type": audio.mime_type,
                    "Accept": "application/json",
                },
                timeout=settings.asr_timeout_seconds,
            )
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise AsrUnavailable from exc

        if isinstance(payload, list) and payload:
            payload = payload[0]
        text = payload.get("text") if isinstance(payload, dict) else None
        if not isinstance(text, str):
            raise AsrUnavailable
        return text.strip()


# --------------------------------------------------------------- Whisper

_whisper_model = None


def get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        import whisper

        _whisper_model = whisper.load_model(settings.whisper_model)
    return _whisper_model


class WhisperAsr:
    """Whisper local : français uniquement (le wolof n'est pas dans ses langues)."""

    name = "whisper"

    def transcribe(self, audio: AudioInput, language: Language) -> str:
        if language != "fr":
            raise AsrNotConfigured
        tmp_path = None
        try:
            try:
                model = get_whisper_model()
            except ImportError:
                raise AsrNotConfigured from None
            with tempfile.NamedTemporaryFile(suffix=f".{audio.extension}", delete=False) as tmp:
                tmp.write(audio.data)
                tmp_path = tmp.name
            result = model.transcribe(tmp_path, language=language)
            text = result.get("text")
            if not isinstance(text, str):
                raise AsrUnavailable
            return text.strip()
        except (OSError, RuntimeError, TypeError, ValueError, KeyError, AttributeError) as exc:
            raise AsrUnavailable from exc
        finally:
            if tmp_path:
                Path(tmp_path).unlink(missing_ok=True)


# --------------------------------------------------------------- Choix

PROVIDERS: dict[str, AsrProvider] = {
    "gemini": GeminiAsr(),
    "huggingface": HuggingFaceAsr(),
    "whisper": WhisperAsr(),
}


def provider_for(language: Language) -> AsrProvider:
    name = settings.asr_provider_wo if language == "wo" else settings.asr_provider_fr
    provider = PROVIDERS.get(name)
    if provider is None:
        raise AsrNotConfigured
    return provider


def is_available(language: Language) -> bool:
    """Indique, sans appel réseau, si une transcription est possible pour cette langue."""
    name = settings.asr_provider_wo if language == "wo" else settings.asr_provider_fr
    if name == "gemini":
        return gemini.is_configured()
    if name == "huggingface":
        return bool(settings.hf_asr_endpoint_url and settings.hf_api_token)
    if name == "whisper":
        return language == "fr" and importlib.util.find_spec("whisper") is not None
    return False
