from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import assistant, driver_assistant, health, market, orders, product_voice, vision, speech

app = FastAPI(
    title="Bana-Bana API",
    description="API pour la plateforme agricole Bana-Bana — Sénégal",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api/v1", tags=["health"])
app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(vision.router, prefix="/api/vision", tags=["vision"])
app.include_router(speech.router, prefix="/api/speech", tags=["speech"])
app.include_router(product_voice.router, prefix="/api/voice", tags=["voice"])
app.include_router(assistant.router, prefix="/api/ai", tags=["assistant"])
app.include_router(driver_assistant.router, prefix="/api/ai", tags=["assistant-livreur"])
app.include_router(market.router, prefix="/api/v1", tags=["market"])
app.include_router(orders.router, prefix="/api/v1", tags=["orders"])
