"""Authentification des routes IA par jeton Supabase, contrôle du rôle et limite de débit."""

import time
from collections import deque
from dataclasses import dataclass
from typing import Annotated
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings

bearer = HTTPBearer(auto_error=False)
AI_ROLES = frozenset({"agriculteur", "livreur"})
RATE_WINDOW_SECONDS = 3600


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    role: str


class SlidingWindowLimiter:
    """Limiteur en mémoire : suffisant pour une seule instance Render."""

    def __init__(self, window_seconds: int = RATE_WINDOW_SECONDS):
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}

    def hit(self, key: str, limit: int, now: float | None = None) -> int | None:
        """Enregistre un appel. Renvoie None si autorisé, sinon le délai d'attente en secondes."""
        now = time.monotonic() if now is None else now
        hits = self._hits.setdefault(key, deque())
        while hits and hits[0] <= now - self.window_seconds:
            hits.popleft()
        if len(hits) >= limit:
            return max(1, int(hits[0] + self.window_seconds - now) + 1)
        hits.append(now)
        return None

    def reset(self) -> None:
        self._hits.clear()


ai_rate_limiter = SlidingWindowLimiter()


async def _supabase_get(path: str, token: str, params: dict[str, str] | None = None):
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}{path}",
                headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
                params=params,
            )
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Impossible de vérifier la session utilisateur.") from None
    if response.status_code in {401, 403}:
        raise HTTPException(status_code=401, detail="Session expirée. Reconnectez-vous.")
    if response.is_error:
        raise HTTPException(status_code=502, detail="Impossible de vérifier la session utilisateur.")
    try:
        return response.json()
    except ValueError:
        raise HTTPException(status_code=502, detail="Impossible de vérifier la session utilisateur.") from None


async def authenticated_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> AuthenticatedUser:
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(status_code=503, detail="Le service n’est pas configuré.")
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(status_code=401, detail="Connectez-vous pour utiliser cette fonction.")

    token = credentials.credentials
    user = await _supabase_get("/auth/v1/user", token)
    try:
        user_id = UUID(user["id"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Session expirée. Reconnectez-vous.") from None

    rows = await _supabase_get(
        "/rest/v1/users", token, params={"id": f"eq.{user_id}", "select": "role"}
    )
    role = rows[0].get("role") if isinstance(rows, list) and rows and isinstance(rows[0], dict) else None
    if not isinstance(role, str):
        raise HTTPException(status_code=403, detail="Profil introuvable.")
    return AuthenticatedUser(id=user_id, role=role)


async def ai_user(
    user: Annotated[AuthenticatedUser, Depends(authenticated_user)],
) -> AuthenticatedUser:
    """Réserve les routes IA aux agriculteurs et livreurs, avec une limite d'appels par heure."""
    if user.role not in AI_ROLES:
        raise HTTPException(status_code=403, detail="Fonction réservée aux agriculteurs et aux livreurs.")
    retry_after = ai_rate_limiter.hit(str(user.id), settings.ai_rate_limit_per_hour)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Trop de demandes. Réessayez un peu plus tard.",
            headers={"Retry-After": str(retry_after)},
        )
    return user
