import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID

import httpx
from fastapi.testclient import TestClient

from app.ai import asr, gemini
from app.auth import AuthenticatedUser, ai_user
from app.config import settings
from app.main import app
from app.routers.driver_assistant import code_from_speech
from tests.safe_settings import isolate_settings

DRIVER = AuthenticatedUser(id=UUID("2a7d1c55-0c8e-4b8e-a0c4-5d6f7a8b9c01"), role="livreur")
FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")


class CodeFromSpeechTests(unittest.TestCase):
    def test_digits_french_and_wolof(self):
        self.assertEqual(code_from_speech("le code c'est 4702"), "4702")
        self.assertEqual(code_from_speech("4 7 0 2"), "4702")
        self.assertEqual(code_from_speech("quatre sept zéro deux"), "4702")
        self.assertEqual(code_from_speech("code bi mooy ñeent juróom ñaar tus ñaar"), "4702")
        self.assertEqual(code_from_speech("juróom benn juróom ñett benn ñaar"), "6812")
        self.assertEqual(code_from_speech("neent juroom naar tus naar"), "4702")
        self.assertEqual(code_from_speech("constructor 4702"), "4702")

    def test_incomplete_or_too_long_code_is_refused(self):
        for text in (
            "quatre sept", "12345", "pas de chiffres", "٤٧٠٢", "4²02",
            "c'est un code 4 7 0", "quatre-vingt-trois quatre-vingt-deux", "fukk ak ñaar",
        ):
            with self.subTest(text=text):
                self.assertIsNone(code_from_speech(text))


class DriverAssistantTestCase(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        self.as_user(DRIVER)
        self.addCleanup(app.dependency_overrides.pop, ai_user, None)

    def as_user(self, user):
        app.dependency_overrides[ai_user] = lambda: user

    def ask(self, texte, langue="wo"):
        return self.client.post("/api/ai/livreur/assistant/texte", json={"texte": texte, "langue": langue})

    def with_gemini(self, payload=None, exc=None):
        def generate_content(model, contents, config):
            if exc:
                raise exc
            return SimpleNamespace(text=json.dumps(payload))

        client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
        for patcher in (
            patch.object(settings, "google_gemini_api_key", "test-key"),
            patch.object(gemini, "_get_client", return_value=client),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)


class DriverAssistantDemoTests(DriverAssistantTestCase):
    def test_wolof_phrases(self):
        cases = {
            "agsi naa": "je_suis_arrive",
            "jël naa ko, maa ngi dem": "colis_recupere",
            "nangu naa, dinaa ko yobbu": "accepter_livraison",
            "sama liggéey yi": "voir_missions",
            "ndimbal": "aide",
        }
        for text, intent in cases.items():
            with self.subTest(text=text):
                body = self.ask(text).json()
                self.assertEqual(body["intention"], intent)
                self.assertTrue(body["demo"])

    def test_code_is_extracted_without_keyword(self):
        body = self.ask("ñeent juróom ñaar tus ñaar").json()
        self.assertEqual((body["intention"], body["code"], body["besoin_confirmation"]), ("saisir_code", "4702", False))

    def test_state_changes_need_confirmation(self):
        self.assertTrue(self.ask("j'accepte la livraison", langue="fr").json()["besoin_confirmation"])
        self.assertTrue(self.ask("j'ai le colis", langue="fr").json()["besoin_confirmation"])
        self.assertFalse(self.ask("je suis arrivé", langue="fr").json()["besoin_confirmation"])

    def test_unknown(self):
        body = self.ask("bonjour tout le monde", langue="fr").json()
        self.assertEqual((body["intention"], body["code"]), ("inconnu", None))


class DriverAssistantGeminiTests(DriverAssistantTestCase):
    def test_model_code_is_validated(self):
        self.with_gemini({"intention": "saisir_code", "confiance": 0.9, "code": "47a2"})
        body = self.ask("code bi mooy ñeent juróom ñaar tus ñaar").json()
        # Code du modèle invalide : on retombe sur la lecture simple des chiffres dits.
        self.assertEqual(body["code"], "4702")
        self.assertFalse(body["demo"])

    def test_invented_or_doubtful_intent_is_unknown(self):
        self.with_gemini({"intention": "supprimer_compte", "confiance": 0.99})
        self.assertEqual(self.ask("xxx yyy").json()["intention"], "inconnu")
        self.with_gemini({"intention": "accepter_livraison", "confiance": 0.3})
        self.assertEqual(self.ask("hmm").json()["intention"], "inconnu")

    def test_code_dropped_for_other_intents(self):
        self.with_gemini({"intention": "je_suis_arrive", "confiance": 0.9, "code": "1234"})
        self.assertIsNone(self.ask("agsi naa").json()["code"])

    def test_provider_failure_is_502(self):
        self.with_gemini(exc=httpx.ConnectError("secret"))
        response = self.ask("agsi naa")
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("secret", response.text)


class DriverAssistantAccessTests(DriverAssistantTestCase):
    def test_reserved_to_drivers(self):
        self.as_user(FARMER)
        self.assertEqual(self.ask("agsi naa").status_code, 403)

    def test_requires_authentication(self):
        app.dependency_overrides.pop(ai_user, None)
        with patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon"):
            self.assertEqual(self.ask("agsi naa").status_code, 401)

    def test_voice_route(self):
        fake = SimpleNamespace(name="fake", transcribe=lambda audio, language: "code bi 4702")
        with patch.object(settings, "asr_provider_wo", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake}):
            response = self.client.post(
                "/api/ai/livreur/assistant/voix",
                files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
                data={"langue": "wo"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["code"], "4702")

    def test_empty_transcription_is_422(self):
        fake = SimpleNamespace(name="fake", transcribe=lambda audio, language: " ")
        with patch.object(settings, "asr_provider_fr", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake}):
            response = self.client.post(
                "/api/ai/livreur/assistant/voix",
                files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
                data={"langue": "fr"},
            )
        self.assertEqual(response.status_code, 422)

    def test_wolof_voice_without_provider_is_503(self):
        response = self.client.post(
            "/api/ai/livreur/assistant/voix",
            files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
            data={"langue": "wo"},
        )
        self.assertEqual(response.status_code, 503)


if __name__ == "__main__":
    unittest.main()
