"""Isolation des tests vis-à-vis de backend/.env : aucun test ne doit appeler un vrai service
(Gemini, Hugging Face, Supabase), quel que soit le contenu du fichier .env local."""

from unittest import TestCase
from unittest.mock import patch

from app.config import settings

SAFE_SETTINGS = {
    "google_gemini_api_key": "",
    "asr_provider_fr": "whisper",
    "asr_provider_wo": "none",
    "hf_asr_endpoint_url": "",
    "hf_api_token": "",
    "supabase_url": "",
    "supabase_anon_key": "",
    "ai_rate_limit_per_hour": 1000,
}


def isolate_settings(case: TestCase) -> None:
    """À appeler en premier dans setUp ; les patchs propres au test viennent ensuite."""
    patcher = patch.multiple(settings, **SAFE_SETTINGS)
    patcher.start()
    case.addCleanup(patcher.stop)
