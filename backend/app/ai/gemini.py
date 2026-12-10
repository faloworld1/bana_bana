"""Client Gemini unique pour toutes les routes IA.

Le modèle se choisit avec GEMINI_MODEL. La sortie du modèle est toujours
validée par un modèle Pydantic : on ne fait jamais confiance au JSON brut.
"""

import re
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import settings

SchemaT = TypeVar("SchemaT", bound=BaseModel)

_client = None
_client_key = ""


class AINotConfigured(Exception):
    """Aucune clé Gemini : la route doit passer en mode démo explicite."""


class AIUnavailable(Exception):
    """Le fournisseur a échoué ou a renvoyé une réponse inutilisable."""


def is_configured() -> bool:
    return bool(settings.google_gemini_api_key)


def _get_client():
    global _client, _client_key
    if not settings.google_gemini_api_key:
        raise AINotConfigured
    if _client is None or _client_key != settings.google_gemini_api_key:
        from google import genai
        from google.genai import types

        _client = genai.Client(
            api_key=settings.google_gemini_api_key,
            http_options=types.HttpOptions(timeout=settings.gemini_timeout_seconds * 1000),
        )
        _client_key = settings.google_gemini_api_key
    return _client


def _strip_code_fence(text: str) -> str:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE)
    return text.strip()


def generate_json(
    prompt: str,
    schema: type[SchemaT],
    *,
    text: str | None = None,
    image: bytes | None = None,
    image_mime_type: str = "image/jpeg",
    audio: bytes | None = None,
    audio_mime_type: str = "audio/ogg",
) -> SchemaT:
    """Appel synchrone (à lancer avec asyncio.to_thread depuis une route async)."""
    from google.genai import errors, types

    client = _get_client()
    contents: list = [prompt]
    if text is not None:
        contents.append(text)
    if image is not None:
        contents.append(types.Part.from_bytes(data=image, mime_type=image_mime_type))
    if audio is not None:
        contents.append(types.Part.from_bytes(data=audio, mime_type=audio_mime_type))

    try:
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=contents,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.1,
            ),
        )
        raw = response.text
    except (errors.APIError, httpx.HTTPError, OSError, ValueError) as exc:
        raise AIUnavailable from exc

    if not isinstance(raw, str) or not raw.strip():
        raise AIUnavailable
    try:
        return schema.model_validate_json(_strip_code_fence(raw))
    except ValidationError as exc:
        raise AIUnavailable from exc
