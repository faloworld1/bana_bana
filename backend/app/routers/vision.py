import asyncio
import unicodedata
import io
from typing import Annotated, Literal, get_args

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from PIL import Image
from pydantic import BaseModel, Field, field_validator, model_validator

from app.ai import gemini
from app.ai.catalog import CATEGORIES, ProductCategory, normalize_category
from app.auth import AuthenticatedUser, ai_user

router = APIRouter()

__all__ = ["CATEGORIES", "router"]

MAX_IMAGE_BYTES = 8 * 1024 * 1024
IMAGE_SIGNATURES = {
    "image/jpeg": lambda content: content.startswith(b"\xff\xd8\xff"),
    "image/png": lambda content: content.startswith(b"\x89PNG\r\n\x1a\n"),
    "image/webp": lambda content: len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP",
}

def _plain(value: str) -> str:
    """« Mûr », « flétri » → « mur », « fletri » : le modèle met parfois les accents."""
    decomposed = unicodedata.normalize("NFD", value.strip().lower())
    return "".join(char for char in decomposed if not unicodedata.combining(char))


Quality = Literal["bonne", "moyenne", "faible"]
Ripeness = Literal["vert", "mur", "trop_mur"]
# Liste fermée : chaque défaut a un pictogramme et une traduction relue côté interface.
Defect = Literal["taches", "meurtrissures", "moisissure", "insectes", "fletri", "casse"]
DEFECTS: tuple[str, ...] = get_args(Defect)

PRODUCT_PROMPT = """Tu es un expert en produits agricoles du Sénégal.
Regarde la photo et réponds UNIQUEMENT en JSON valide avec ces champs :
{
  "est_produit_agricole": true ou false,
  "nom": "nom du produit en français (chaîne vide si ce n'est pas un produit agricole)",
  "nom_wolof": "nom en wolof si tu le connais avec certitude, sinon chaîne vide",
  "categorie": "une parmi : legumes, fruits, cereales, tubercules, epices, autres",
  "confiance": nombre entre 0.0 et 1.0 (ta certitude sur le nom),
  "qualite": "bonne", "moyenne", "faible" ou null si on ne peut pas juger sur la photo,
  "maturite": "vert", "mur", "trop_mur" ou null si cela ne s'applique pas,
  "defauts": liste parmi "taches", "meurtrissures", "moisissure", "insectes", "fletri", "casse" (liste vide si aucun)
}
Juge seulement ce qui est visible. N'invente pas de défaut. Ne donne aucun prix.
Si la photo ne montre pas de produit agricole (personne, objet, paysage, photo floue), mets
"est_produit_agricole" à false et "confiance" à 0."""


class ProductIdentification(BaseModel):
    est_produit_agricole: bool = True
    nom: str = Field(default="", max_length=120)
    nom_wolof: str = Field(default="", max_length=120)
    categorie: ProductCategory = "autres"
    confiance: float = Field(default=0.0, ge=0.0, le=1.0)
    qualite: Quality | None = None
    maturite: Ripeness | None = None
    defauts: list[Defect] = Field(default_factory=list)
    demo: bool = False

    @field_validator("est_produit_agricole", mode="before")
    @classmethod
    def doubtful_means_no(cls, value: object) -> object:
        # null ou valeur bizarre : dans le doute, ce n'est pas un produit à proposer.
        return value if isinstance(value, bool) else False

    @field_validator("nom", "nom_wolof", mode="before")
    @classmethod
    def short_name(cls, value: object) -> object:
        return value.strip()[:120] if isinstance(value, str) else value

    @field_validator("qualite", "maturite", mode="before")
    @classmethod
    def unknown_to_none(cls, value: object, info) -> object:
        allowed = get_args(Quality) if info.field_name == "qualite" else get_args(Ripeness)
        if isinstance(value, str):
            cleaned = _plain(value).replace(" ", "_")
            if cleaned in allowed:
                return cleaned
        return None

    @field_validator("defauts", mode="before")
    @classmethod
    def known_defects(cls, value: object) -> list[str]:
        if not isinstance(value, list):
            return []
        cleaned = [_plain(item) for item in value if isinstance(item, str)]
        return list(dict.fromkeys(item for item in cleaned if item in DEFECTS))

    @model_validator(mode="after")
    def no_confidence_without_product(self) -> "ProductIdentification":
        # Pas de produit agricole ou pas de nom : rien à proposer à l'agriculteur.
        if not self.est_produit_agricole or not self.nom:
            self.confiance = 0.0
            self.qualite = None
            self.maturite = None
            self.defauts = []
        return self

    @field_validator("nom", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("nom_wolof", mode="before")
    @classmethod
    def empty_wolof_name(cls, value: object) -> str:
        return value.strip() if isinstance(value, str) else ""

    @field_validator("categorie", mode="before")
    @classmethod
    def known_category(cls, value: object) -> str:
        return normalize_category(value)

    @field_validator("confiance", mode="before")
    @classmethod
    def clamp_confidence(cls, value: object) -> float:
        try:
            return min(max(float(value), 0.0), 1.0)
        except (TypeError, ValueError):
            return 0.0


def compress_image(image_bytes: bytes, max_size: int = 800, quality: int = 70) -> bytes:
    """Compresse l'image pour les connexions 3G faibles."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        img.load()
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        buffer = io.BytesIO()
        img.save(buffer, format="JPEG", quality=quality, optimize=True)
    return buffer.getvalue()


@router.post("/identify", response_model=ProductIdentification)
async def identify_product(
    _user: Annotated[AuthenticatedUser, Depends(ai_user)],
    file: UploadFile = File(...),
):
    """Identifie un produit agricole sur une photo (Gemini)."""
    signature_ok = IMAGE_SIGNATURES.get(file.content_type or "")
    if not signature_ok:
        await file.close()
        raise HTTPException(status_code=415, detail="Envoyez une photo JPEG, PNG ou WebP.")
    try:
        raw = await file.read(MAX_IMAGE_BYTES + 1)
    finally:
        await file.close()
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="La photo dépasse la limite de 8 Mo.")
    if not raw or not signature_ok(raw):
        raise HTTPException(status_code=400, detail="La photo est invalide.")

    try:
        compressed = await asyncio.to_thread(compress_image, raw)
    except (Image.DecompressionBombError, OSError, ValueError):
        raise HTTPException(status_code=400, detail="La photo est invalide.") from None

    if not gemini.is_configured():
        return _demo_identification()

    try:
        result = await asyncio.to_thread(
            gemini.generate_json, PRODUCT_PROMPT, ProductIdentification, image=compressed
        )
    except (gemini.AIUnavailable, gemini.AINotConfigured):
        raise HTTPException(
            status_code=502,
            detail="L’identification de la photo est temporairement indisponible. Choisissez le produit vous-même.",
        ) from None
    # Seul le serveur décide du mode démo, jamais le modèle.
    return result.model_copy(update={"demo": False})


def _demo_identification() -> ProductIdentification:
    """Réponse de démonstration, uniquement quand aucune clé Gemini n'est configurée."""
    return ProductIdentification(
        nom="Tomate",
        nom_wolof="Tamaate",
        categorie="legumes",
        confiance=0.85,
        qualite="bonne",
        maturite="mur",
        demo=True,
    )
