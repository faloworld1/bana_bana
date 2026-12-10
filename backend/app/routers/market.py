"""Prix indicatif : calculé sur les prix réellement publiés sur Bana-Bana, jamais inventé par une IA.

On ne renvoie un prix que s'il y a assez d'annonces comparables (MIN_SAMPLES) ;
sinon l'interface laisse l'agriculteur fixer son prix sans suggestion.
"""

import re
import statistics
import unicodedata
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.ai.catalog import ProductCategory
from app.auth import AuthenticatedUser, authenticated_user
from app.config import settings

router = APIRouter()

MIN_SAMPLES = 3
WINDOW_DAYS = 90
MAX_ROWS = 200


class PriceHint(BaseModel):
    disponible: bool
    mediane: int | None = None
    bas: int | None = None
    haut: int | None = None
    nombre: int = 0
    zone: Literal["region", "national"] | None = None
    jours: int = WINDOW_DAYS


_QUALIFIERS = frozenset({"petit", "petits", "petite", "petites", "gros", "grosse", "grosses", "frais", "fraîche", "fraîches", "local", "locale", "bio"})


def search_stem(name: str) -> str:
    """Forme de recherche sûre pour PostgREST : un mot en lettres, sans pluriel simple."""
    text = unicodedata.normalize("NFC", name).casefold()
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    text = re.sub(r"[\d_]", " ", text)
    words = [word for word in text.split() if len(word) > 2 and word not in _QUALIFIERS]
    if not words:
        return ""
    # Premier mot utile sans pluriel simple : « Oignons violets » et « oignon » se retrouvent ;
    # la catégorie (filtre exact) sépare pomme (fruits) et pomme de terre (tubercules).
    # Pas de coupe sous 5 lettres : « maïs », « riz » restent entiers.
    word = words[0]
    if len(word) >= 5:
        word = re.sub(r"[sx]$", "", word)
    return word[:60]


def _one_listing_per_seller(rows: list) -> list[dict]:
    """Garde l'annonce la plus récente de chaque vendeur (les lignes arrivent de la plus récente à la plus ancienne) :
    un seul agriculteur ne peut pas fixer seul le « prix du marché » en publiant plusieurs annonces."""
    seen: set[str] = set()
    kept = []
    for row in rows:
        if not isinstance(row, dict) or not row.get("user_id"):
            continue
        seller = str(row["user_id"])
        if seller in seen:
            continue
        seen.add(seller)
        kept.append(row)
    return kept


def summarize_prices(rows: list, region: str | None) -> PriceHint:
    """Médiane et fourchette (quartiles) des prix/kg, une annonce par vendeur ;
    région d'abord si elle compte assez de vendeurs. Les produits épuisés comptent :
    leur prix a réellement été proposé."""
    rows = _one_listing_per_seller(rows)
    def prices(subset):
        values = []
        for row in subset:
            try:
                value = float(row.get("prix_kg"))
            except (TypeError, ValueError):
                continue
            if value > 0:
                values.append(value)
        return values

    candidates: list[tuple[Literal["region", "national"], list[float]]] = []
    if region:
        wanted = region.strip().casefold()
        candidates.append(("region", prices(r for r in rows if str(r.get("region") or "").strip().casefold() == wanted)))
    candidates.append(("national", prices(rows)))

    for zone, values in candidates:
        if len(values) >= MIN_SAMPLES:
            low, median, high = statistics.quantiles(values, n=4, method="inclusive")
            return PriceHint(
                disponible=True,
                mediane=round(median),
                bas=round(low),
                haut=round(high),
                nombre=len(values),
                zone=zone,
            )
    return PriceHint(disponible=False, nombre=len(candidates[-1][1]))


async def _fetch_recent_prices(stem: str, categorie: str) -> list[dict]:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Le service n’est pas configuré.")
    since = (datetime.now(timezone.utc) - timedelta(days=WINDOW_DAYS)).isoformat()
    params = {
        "select": "prix_kg,region,user_id",
        "categorie": f"eq.{categorie}",
        "nom": f"ilike.*{stem}*",
        "created_at": f"gte.{since}",
        "order": "created_at.desc",
        "limit": str(MAX_ROWS),
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}/rest/v1/products",
                headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {settings.supabase_anon_key}"},
                params=params,
            )
        response.raise_for_status()
        rows = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status_code=502, detail="Les prix du marché sont temporairement indisponibles.") from None
    return rows if isinstance(rows, list) else []


@router.get("/prix-indicatif", response_model=PriceHint)
async def price_hint(
    _user: Annotated[AuthenticatedUser, Depends(authenticated_user)],
    nom: str = Query(min_length=2, max_length=120),
    categorie: ProductCategory = Query(),
    region: str | None = Query(default=None, max_length=80),
):
    stem = search_stem(nom)
    if len(stem) < 2:
        return PriceHint(disponible=False)
    rows = await _fetch_recent_prices(stem, categorie)
    return summarize_prices(rows, region)
