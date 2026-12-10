import asyncio
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.ai import gemini
from app.ai.catalog import ProductCategory, normalize_category
from app.auth import AuthenticatedUser, ai_user

router = APIRouter()

# Unité de compte usuelle au Sénégal : 1 dërëm = 5 francs CFA.
DEREM_IN_CFA = 5


class ProductDescriptionRequest(BaseModel):
    phrase: str = Field(min_length=3, max_length=500)
    langue: Literal["fr", "wo"] = "fr"

    @field_validator("phrase")
    @classmethod
    def validate_phrase(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("La phrase doit contenir au moins trois caractères.")
        return value


class ProductDescription(BaseModel):
    nom: str = Field(min_length=1, max_length=120)
    quantite_kg: float | None = Field(default=None, gt=0)
    prix_cfa_kg: float | None = Field(default=None, gt=0)
    categorie: ProductCategory | None = None
    demo: bool = False

    @field_validator("categorie", mode="before")
    @classmethod
    def known_category(cls, value: object) -> object:
        return None if value is None else normalize_category(value)


PRODUCT_PARSE_PROMPT = """Extrais les informations d'une annonce agricole pour le Sénégal.
La phrase peut être en français ou en wolof. N'invente aucune valeur absente.
Rends uniquement un objet JSON avec :
- nom: nom du produit en français si possible, sinon le texte du produit
- quantite_kg: quantité en kilogrammes, nombre ou null
- prix_cfa_kg: prix par kilogramme en francs CFA, nombre ou null
- categorie: une parmi legumes, fruits, cereales, tubercules, epices, autres, ou null
Convertis grammes en kilogrammes et les prix totaux en prix/kg uniquement si la phrase le permet clairement.
En wolof, les prix sont souvent dits en « dërëm » (ou « derem ») : 1 dërëm = 5 francs CFA.
Un prix en dërëm doit être multiplié par 5 (ex. : 400 dërëm = 2000 francs CFA).
Ne produis aucun texte hors JSON."""


@router.post("/parse-product", response_model=ProductDescription)
async def parse_product_description(
    request: ProductDescriptionRequest,
    _user: Annotated[AuthenticatedUser, Depends(ai_user)],
):
    if not gemini.is_configured():
        return _parse_demo_phrase(request.phrase)

    try:
        result = await asyncio.to_thread(
            gemini.generate_json,
            PRODUCT_PARSE_PROMPT,
            ProductDescription,
            text=f"Langue annoncée : {request.langue}\nPhrase : {request.phrase}",
        )
    except (gemini.AIUnavailable, gemini.AINotConfigured):
        raise HTTPException(
            status_code=502,
            detail="L’extraction du produit est temporairement indisponible. Réessayez ou remplissez les champs manuellement.",
        ) from None
    return result.model_copy(update={"demo": False})


def _parse_demo_phrase(phrase: str) -> ProductDescription:
    quantity_match = re.search(
        r"(?P<value>\d+(?:[.,]\d+)?)\s*(?P<unit>kg|kilos?|kilogrammes?|g|grammes?|kilo)\b",
        phrase,
        flags=re.IGNORECASE,
    )
    price_match = re.search(
        r"(?P<value>\d+(?:[.,]\d+)?)\s*(?P<unit>cfa|francs?|frank|d[eéë]r[eéë]m)\b",
        phrase,
        flags=re.IGNORECASE,
    )

    quantity = None
    if quantity_match:
        parsed_quantity = float(quantity_match.group("value").replace(",", "."))
        if quantity_match.group("unit").lower() in {"g", "gramme", "grammes"}:
            parsed_quantity /= 1000
        if parsed_quantity > 0:
            quantity = parsed_quantity

    name = phrase
    for match in (quantity_match, price_match):
        if match:
            name = name.replace(match.group(0), " ")
    name = re.sub(
        r"^(?:(?:je|j')\s+)?(?:vends?|propose|proposes)\s+",
        "",
        name,
        flags=re.IGNORECASE,
    )
    name = re.sub(
        r"\s+(?:(?:à|au|par)\s+)?(?:le\s+)?(?:/\s*)?(?:kg|kilos?|kilogrammes?)\s*$",
        "",
        name,
        flags=re.IGNORECASE,
    )
    name = re.sub(r"\b(?:par|prix|pour|à|au)\b", " ", name, flags=re.IGNORECASE)
    name = re.sub(r"^[\s,;:.-]+|[\s,;:.-]+$", "", name).strip()
    name = re.sub(r"^(?:de|des|du|un|une)\s+", "", name, flags=re.IGNORECASE)
    name = re.sub(r"\s+", " ", name)[:120]
    if not name:
        name = phrase.strip()[:120]

    normalized_name = name.casefold()
    category: ProductCategory = "autres"
    if any(word in normalized_name for word in ("tomate", "oignon", "salade", "carotte", "tamaate", "soble", "salaat", "karot")):
        category = "legumes"
    elif any(word in normalized_name for word in ("mangue", "banane", "orange", "fruit", "mango", "banaana", "sorans")):
        category = "fruits"
    elif any(word in normalized_name for word in ("riz", "mil", "maïs", "mais", "céréale", "cereale", "ceeb", "dugub", "mbóq", "mboq")):
        category = "cereales"
    elif any(word in normalized_name for word in ("pomme de terre", "manioc", "patate", "igname", "pombiteer", "ñambi", "nambi", "patas")):
        category = "tubercules"
    elif any(word in normalized_name for word in ("piment", "poivre", "épice", "epice", "kaani", "kani", "poobar")):
        category = "epices"

    price = None
    if price_match:
        parsed_price = float(price_match.group("value").replace(",", "."))
        if price_match.group("unit").lower().startswith("d"):
            parsed_price *= DEREM_IN_CFA
        if parsed_price > 0:
            price = parsed_price

    return ProductDescription(
        nom=name,
        quantite_kg=quantity,
        prix_cfa_kg=price,
        categorie=category,
        demo=True,
    )
