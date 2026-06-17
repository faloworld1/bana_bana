import tempfile
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile

router = APIRouter()

_whisper_model = None


def get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        import whisper
        from app.config import settings

        _whisper_model = whisper.load_model(settings.whisper_model)
    return _whisper_model


@router.post("/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    """Transcrit de l'audio en Wolof via Whisper (local)."""
    if not file.content_type or not file.content_type.startswith("audio/"):
        raise HTTPException(status_code=400, detail="Fichier audio requis")

    content = await file.read()
    suffix = Path(file.filename or "audio.webm").suffix or ".webm"

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        model = get_whisper_model()
        result = model.transcribe(tmp_path, language="wo")
        return {
            "texte": result["text"].strip(),
            "langue": "wo",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur transcription: {str(e)}") from e
    finally:
        Path(tmp_path).unlink(missing_ok=True)
