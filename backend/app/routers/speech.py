import asyncio
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.ai import asr
from app.auth import AuthenticatedUser, ai_user

router = APIRouter()

MAX_AUDIO_BYTES = 10 * 1024 * 1024
AUDIO_FORMATS = {
    "audio/webm": ("webm", lambda content: content.startswith(b"\x1a\x45\xdf\xa3")),
    "audio/ogg": ("ogg", lambda content: content.startswith(b"OggS")),
    "audio/wav": ("wav", lambda content: content.startswith(b"RIFF") and content[8:12] == b"WAVE"),
    "audio/x-wav": ("wav", lambda content: content.startswith(b"RIFF") and content[8:12] == b"WAVE"),
    "audio/mpeg": ("mp3", lambda content: content.startswith(b"ID3") or content[:2] in {b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"}),
    "audio/mp4": ("mp4", lambda content: len(content) >= 12 and content[4:8] == b"ftyp"),
    "audio/aac": ("aac", lambda content: len(content) >= 2 and content[0] == 0xFF and content[1] & 0xF6 == 0xF0),
}


@router.get("/capabilities")
async def speech_capabilities() -> dict[str, bool]:
    """Langues transcrites par ce serveur : l'interface évite d'envoyer un audio voué à l'échec."""
    return {"fr": asr.is_available("fr"), "wo": asr.is_available("wo")}


async def read_audio_upload(file: UploadFile) -> asr.AudioInput:
    """Lit et vérifie un audio envoyé (type, taille, signature). Réutilisé par l'assistant."""
    audio_format = AUDIO_FORMATS.get(file.content_type or "")
    if not audio_format:
        await file.close()
        raise HTTPException(
            status_code=415,
            detail="Format audio non pris en charge. Utilisez WebM, Ogg, WAV, MP3, MP4 ou AAC.",
        )
    try:
        content = await file.read(MAX_AUDIO_BYTES + 1)
    finally:
        await file.close()
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="L’audio dépasse la limite de 10 Mo.")
    if not content or not audio_format[1](content):
        raise HTTPException(status_code=400, detail="Le fichier audio est invalide.")
    mime_type = "audio/wav" if audio_format[0] == "wav" else (file.content_type or "")
    return asr.AudioInput(data=content, mime_type=mime_type, extension=audio_format[0])


def require_provider(language: Literal["fr", "wo"]) -> asr.AsrProvider:
    try:
        return asr.provider_for(language)
    except asr.AsrNotConfigured:
        raise HTTPException(status_code=503, detail=_unavailable_detail(language)) from None


async def transcribe_with(provider: asr.AsrProvider, audio: asr.AudioInput, language: Literal["fr", "wo"]) -> str:
    try:
        return await asyncio.to_thread(provider.transcribe, audio, language)
    except asr.AsrNotConfigured:
        raise HTTPException(status_code=503, detail=_unavailable_detail(language)) from None
    except asr.AsrUnavailable:
        raise HTTPException(
            status_code=502,
            detail="La transcription est temporairement indisponible. Réessayez.",
        ) from None


@router.post("/transcribe")
async def transcribe_audio(
    _user: Annotated[AuthenticatedUser, Depends(ai_user)],
    file: UploadFile = File(...),
    language: Literal["fr", "wo"] = Form(default="wo"),
):
    """Transcrit un audio court avec le fournisseur configuré pour la langue (app/ai/asr.py)."""
    try:
        provider = require_provider(language)
    except HTTPException:
        await file.close()
        raise
    audio = await read_audio_upload(file)
    text = await transcribe_with(provider, audio, language)
    return {"texte": text, "langue": language}


def _unavailable_detail(language: str) -> str:
    if language == "wo":
        return "La reconnaissance de la voix en wolof arrive bientôt. Utilisez la photo ou les boutons."
    return "La transcription vocale n’est pas installée sur ce serveur."
