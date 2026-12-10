from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_ignore_empty=True,
        extra="ignore",
    )

    google_gemini_api_key: str = Field(default="", repr=False)
    gemini_model: str = "gemini-flash-latest"
    gemini_timeout_seconds: int = Field(default=30, ge=5, le=120)
    ai_rate_limit_per_hour: int = Field(default=30, ge=1, le=1000)
    google_maps_api_key: str = Field(default="", repr=False)
    supabase_url: str = ""
    supabase_anon_key: str = Field(default="", repr=False)
    supabase_service_key: str = Field(default="", repr=False)
    frontend_url: str = "http://localhost:3000"
    whisper_model: str = "tiny"
    # Reconnaissance vocale : un fournisseur par langue (voir app/ai/asr.py).
    asr_provider_fr: Literal["whisper", "gemini", "huggingface", "none"] = "whisper"
    asr_provider_wo: Literal["gemini", "huggingface", "none"] = "none"
    asr_timeout_seconds: int = Field(default=60, ge=5, le=300)
    hf_asr_endpoint_url: str = ""
    hf_api_token: str = Field(default="", repr=False)
    payment_mode: Literal["disabled", "demo"] = "disabled"

    @field_validator("frontend_url")
    @classmethod
    def validate_frontend_url(cls, value: str) -> str:
        parsed = urlsplit(value)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("FRONTEND_URL must be an HTTP(S) origin without credentials or a path")
        try:
            parsed.port
        except ValueError as exc:
            raise ValueError("FRONTEND_URL must have a valid port") from exc
        return f"{parsed.scheme}://{parsed.netloc}"


settings = Settings()
