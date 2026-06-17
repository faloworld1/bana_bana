import base64
import io

from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image

router = APIRouter()

CATEGORIES = [
    "legumes",
    "fruits",
    "cereales",
    "tubercules",
    "epices",
    "autres",
]

PRODUCT_PROMPT = """Tu es un expert en produits agricoles du Sénégal.
Identifie le produit agricole sur cette photo.
Réponds UNIQUEMENT en JSON valide avec ces champs:
{
  "nom": "nom du produit en français",
  "nom_wolof": "nom en wolof si connu, sinon vide",
  "categorie": "une parmi: legumes, fruits, cereales, tubercules, epices, autres",
  "confiance": 0.0 à 1.0
}"""


def compress_image(image_bytes: bytes, max_size: int = 800, quality: int = 70) -> bytes:
    """Compresse l'image pour connexions 3G faibles."""
    img = Image.open(io.BytesIO(image_bytes))
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    img.save(buffer, format="JPEG", quality=quality, optimize=True)
    return buffer.getvalue()


@router.post("/identify")
async def identify_product(file: UploadFile = File(...)):
    """Identifie un produit agricole via Google Gemini Vision."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Fichier image requis")

    raw = await file.read()
    compressed = compress_image(raw)

    try:
        import google.generativeai as genai
        from app.config import settings

        if not settings.google_gemini_api_key:
            return _mock_identification()

        genai.configure(api_key=settings.google_gemini_api_key)
        model = genai.GenerativeModel("gemini-1.5-flash")

        image_part = {
            "mime_type": "image/jpeg",
            "data": base64.b64encode(compressed).decode(),
        }
        response = model.generate_content([PRODUCT_PROMPT, image_part])
        import json

        text = response.text.strip()
        if text.startswith("```"):
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
        result = json.loads(text.strip())
        if result.get("categorie") not in CATEGORIES:
            result["categorie"] = "autres"
        return result
    except Exception:
        return _mock_identification()


def _mock_identification():
    """Réponse de démo sans clé API."""
    return {
        "nom": "Tomate",
        "nom_wolof": "Tamaate",
        "categorie": "legumes",
        "confiance": 0.85,
        "demo": True,
    }
