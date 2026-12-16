import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator

from app.config import settings

router = APIRouter()
bearer = HTTPBearer(auto_error=False)
GOOGLE_ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
EARTH_RADIUS_M = 6_371_000
# Une route est plus longue que la ligne droite : coefficient de détour moyen.
ROAD_DETOUR_FACTOR = 1.35
MAX_DELIVERY_DISTANCE_M = 1_000_000


class DeliveryLocation(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class PlaceOrderRequest(BaseModel):
    product_id: UUID
    quantite: Decimal = Field(gt=0, le=Decimal("99999999.99"))
    adresse_livraison: str = Field(min_length=1, max_length=500)
    notes: str | None = Field(default=None, max_length=2000)
    delivery_location: DeliveryLocation

    @field_validator("adresse_livraison")
    @classmethod
    def validate_address(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("L’adresse de livraison est requise.")
        return value

    @field_validator("quantite")
    @classmethod
    def validate_quantity_precision(cls, value: Decimal) -> Decimal:
        if value != value.quantize(Decimal("0.01")):
            raise ValueError("La quantité doit être indiquée au centième de kilo.")
        return value


class SimulatePaymentRequest(BaseModel):
    order_id: UUID


def _require_supabase_config() -> None:
    if not all(
        (
            settings.supabase_url,
            settings.supabase_anon_key,
            settings.supabase_service_key,
        )
    ):
        raise HTTPException(status_code=503, detail="Le service de commande n’est pas configuré.")


async def _request_json(
    method: str,
    url: str,
    *,
    headers: dict[str, str],
    params: dict[str, str] | None = None,
    body: dict | None = None,
    error_detail: str,
    auth_check: bool = False,
    client_error_detail: str | None = None,
):
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.request(
                method,
                url,
                headers=headers,
                params=params,
                json=body,
            )
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail=error_detail) from None

    if response.is_error:
        if auth_check and response.status_code in {401, 403}:
            raise HTTPException(status_code=401, detail="Session utilisateur invalide.")
        if client_error_detail and response.status_code in {400, 409, 422}:
            raise HTTPException(status_code=409, detail=client_error_detail)
        raise HTTPException(status_code=502, detail=error_detail)
    try:
        return response.json()
    except ValueError:
        raise HTTPException(status_code=502, detail=error_detail) from None


async def _authenticated_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> UUID:
    _require_supabase_config()
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Authentification requise.")

    user = await _request_json(
        "GET",
        f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
        headers={
            "apikey": settings.supabase_anon_key,
            "Authorization": f"Bearer {credentials.credentials}",
        },
        error_detail="Impossible de vérifier la session utilisateur.",
        auth_check=True,
    )
    try:
        return UUID(user["id"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Session utilisateur invalide.") from None


def _service_headers() -> dict[str, str]:
    return {
        "apikey": settings.supabase_service_key,
        "Authorization": f"Bearer {settings.supabase_service_key}",
        "Content-Type": "application/json",
    }


async def _service_rows(table: str, params: dict[str, str]) -> list[dict]:
    data = await _request_json(
        "GET",
        f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}",
        headers=_service_headers(),
        params=params,
        error_detail="Impossible de charger les données de commande.",
    )
    if not isinstance(data, list):
        raise HTTPException(status_code=502, detail="Réponse invalide du service de commande.")
    return data


async def _service_rpc(function: str, body: dict):
    return await _request_json(
        "POST",
        f"{settings.supabase_url.rstrip('/')}/rest/v1/rpc/{function}",
        headers=_service_headers(),
        body=body,
        error_detail="Impossible de traiter la commande.",
        client_error_detail="La commande a changé ou ses données sont invalides. Vérifiez le stock et réessayez.",
    )


def _estimated_road_distance_meters(
    origin: DeliveryLocation,
    destination: DeliveryLocation,
) -> int:
    """Distance routière estimée sans service extérieur : vol d'oiseau × coefficient de détour."""
    lat1, lat2 = math.radians(origin.latitude), math.radians(destination.latitude)
    d_lat = lat2 - lat1
    d_lon = math.radians(destination.longitude - origin.longitude)
    a = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    straight = 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(a)))
    return max(1, round(straight * ROAD_DETOUR_FACTOR))


async def _delivery_distance(
    origin: DeliveryLocation,
    destination: DeliveryLocation,
) -> tuple[int, bool]:
    """Distance de livraison en mètres, et True si elle est estimée (pas de clé Google Maps)."""
    if settings.google_maps_api_key:
        distance = await _route_distance_meters(origin, destination)
        estimated = False
    else:
        distance = _estimated_road_distance_meters(origin, destination)
        estimated = True
    if distance > MAX_DELIVERY_DISTANCE_M:
        raise HTTPException(
            status_code=422,
            detail="L’adresse de livraison est trop loin du vendeur.",
        )
    return distance, estimated


async def _route_distance_meters(
    origin: DeliveryLocation,
    destination: DeliveryLocation,
) -> int:
    """Distance routière par Google Routes (seulement si GOOGLE_MAPS_API_KEY est configurée)."""

    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.post(
                GOOGLE_ROUTES_URL,
                headers={
                    "X-Goog-Api-Key": settings.google_maps_api_key,
                    "X-Goog-FieldMask": "routes.distanceMeters",
                },
                json={
                    "origin": {
                        "location": {
                            "latLng": {
                                "latitude": origin.latitude,
                                "longitude": origin.longitude,
                            }
                        }
                    },
                    "destination": {
                        "location": {
                            "latLng": {
                                "latitude": destination.latitude,
                                "longitude": destination.longitude,
                            }
                        }
                    },
                    "travelMode": "DRIVE",
                    "routingPreference": "TRAFFIC_UNAWARE",
                    "computeAlternativeRoutes": False,
                    "languageCode": "fr",
                    "units": "METRIC",
                },
            )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Le service de calcul d’itinéraire est indisponible.",
        ) from None

    if response.is_error:
        raise HTTPException(
            status_code=502,
            detail="Google Maps n’a pas pu calculer l’itinéraire.",
        )
    try:
        routes = response.json().get("routes", [])
        distance = routes[0].get("distanceMeters") if routes else None
    except (AttributeError, IndexError, TypeError, ValueError):
        distance = None
    if not isinstance(distance, int) or distance <= 0:
        raise HTTPException(
            status_code=422,
            detail="Aucun itinéraire routier n’a été trouvé pour ces positions.",
        )
    return distance


def _delivery_fee_xof(distance_meters: int, quantity_kg: Decimal) -> int:
    fee = Decimal(500) + Decimal(distance_meters) / Decimal(1000) * Decimal(100)
    fee += quantity_kg * Decimal(100)
    return int(fee.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


@router.post("/orders")
async def place_order(
    request: PlaceOrderRequest,
    buyer_id: Annotated[UUID, Depends(_authenticated_user)],
):
    if settings.payment_mode != "demo":
        raise HTTPException(
            status_code=503,
            detail="Le paiement réel n’est pas encore configuré; les commandes sont désactivées.",
        )
    buyer_rows = await _service_rows(
        "users",
        {"id": f"eq.{buyer_id}", "select": "id,role"},
    )
    if not buyer_rows or buyer_rows[0].get("role") != "acheteur":
        raise HTTPException(status_code=403, detail="Seul un acheteur peut passer commande.")

    products = await _service_rows(
        "products",
        {
            "id": f"eq.{request.product_id}",
            "select": "id,user_id,prix_kg,quantite,statut",
        },
    )
    if not products:
        raise HTTPException(status_code=404, detail="Produit introuvable.")

    product = products[0]
    if product.get("statut") != "disponible":
        raise HTTPException(status_code=409, detail="Ce produit n’est plus disponible.")
    # Annonce masquée par l'équipe (modération) : plus de nouvelle commande.
    if await _service_rows(
        "product_moderation",
        {"product_id": f"eq.{request.product_id}", "select": "product_id"},
    ):
        raise HTTPException(status_code=409, detail="Ce produit n’est plus disponible.")
    try:
        available_quantity = Decimal(str(product["quantite"]))
    except (KeyError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Le stock du produit est invalide.",
        ) from None
    if request.quantite > available_quantity:
        raise HTTPException(status_code=409, detail="Le stock disponible est insuffisant.")

    locations = await _service_rows(
        "farmer_locations",
        {
            "user_id": f"eq.{product['user_id']}",
            "select": "latitude,longitude",
        },
    )
    if not locations:
        raise HTTPException(
            status_code=409,
            detail="Le vendeur doit d’abord enregistrer la position GPS de son exploitation.",
        )
    try:
        origin = DeliveryLocation.model_validate(locations[0])
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=409,
            detail="La position GPS du vendeur est invalide; demandez-lui de la mettre à jour.",
        ) from None

    distance_meters, distance_estimated = await _delivery_distance(
        origin,
        request.delivery_location,
    )
    delivery_fee = _delivery_fee_xof(distance_meters, request.quantite)
    created = await _service_rpc(
        "place_order_with_delivery_quote",
        {
            "p_buyer_id": str(buyer_id),
            "p_product_id": str(request.product_id),
            "p_quantite": str(request.quantite),
            "p_adresse_livraison": request.adresse_livraison.strip(),
            "p_notes": request.notes.strip() if request.notes else None,
            "p_delivery_latitude": request.delivery_location.latitude,
            "p_delivery_longitude": request.delivery_location.longitude,
            "p_distance_meters": distance_meters,
            "p_delivery_fee_xof": delivery_fee,
        },
    )
    if not isinstance(created, dict) or not created.get("id"):
        raise HTTPException(status_code=502, detail="Réponse invalide lors de la création.")
    return {
        **created,
        "distance_estimee": distance_estimated,
        "mode_paiement": settings.payment_mode,
    }


@router.post("/payments/simulate")
async def simulate_payment(
    request: SimulatePaymentRequest,
    buyer_id: Annotated[UUID, Depends(_authenticated_user)],
):
    if settings.payment_mode != "demo":
        raise HTTPException(
            status_code=404,
            detail="Le paiement de démonstration est désactivé sur cet environnement.",
        )
    result = await _service_rpc(
        "simulate_order_payment",
        {
            "p_buyer_id": str(buyer_id),
            "p_order_id": str(request.order_id),
        },
    )
    return {"statut": result, "mode_paiement": "demo"}
