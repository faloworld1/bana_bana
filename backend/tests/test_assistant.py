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
from app.routers import assistant
from tests.safe_settings import isolate_settings

FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")
DRIVER = AuthenticatedUser(id=UUID("2a7d1c55-0c8e-4b8e-a0c4-5d6f7a8b9c01"), role="livreur")


class AssistantTestCase(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        self.as_user(FARMER)
        self.addCleanup(app.dependency_overrides.pop, ai_user, None)

    def as_user(self, user):
        app.dependency_overrides[ai_user] = lambda: user

    def ask(self, texte, langue="wo", ecran="accueil"):
        return self.client.post("/api/ai/assistant/texte", json={"texte": texte, "langue": langue, "ecran": ecran})

    def with_gemini(self, payload=None, exc=None, raw=None):
        calls = []

        def generate_content(model, contents, config):
            calls.append(contents)
            if exc:
                raise exc
            return SimpleNamespace(text=raw if raw is not None else json.dumps(payload))

        client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
        for patcher in (
            patch.object(settings, "google_gemini_api_key", "test-key"),
            patch.object(gemini, "_get_client", return_value=client),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        return calls


class AssistantDemoTests(AssistantTestCase):
    def test_wolof_sale_in_derem(self):
        body = self.ask("Dama bëgg jaay 50 kilo tamaate 400 dërëm").json()
        self.assertEqual(body["intention"], "publier_produit")
        self.assertEqual(body["produit"], {"nom": "tamaate", "quantite_kg": 50, "prix_cfa_kg": 2000, "categorie": "legumes"})
        self.assertEqual(body["champs_manquants"], [])
        self.assertTrue(body["besoin_confirmation"])
        self.assertTrue(body["demo"])

    def test_missing_price_is_reported(self):
        body = self.ask("Am naa 20 kilo soble").json()
        self.assertEqual(body["intention"], "publier_produit")
        self.assertEqual(body["champs_manquants"], ["prix_cfa_kg"])

    def test_navigation_intents_need_no_confirmation(self):
        for texte, intent in (
            ("ana sama xaalis", "voir_argent"),
            ("Je veux voir mes commandes", "voir_commandes"),
            ("ndimbal", "aide"),
        ):
            with self.subTest(texte=texte):
                body = self.ask(texte).json()
                self.assertEqual(body["intention"], intent)
                self.assertFalse(body["besoin_confirmation"])
                self.assertIsNone(body["produit"])

    def test_order_decisions_only_open_the_list(self):
        accept = self.ask("nangu naa commande bi").json()
        self.assertEqual((accept["intention"], accept["besoin_confirmation"]), ("accepter_commande", False))
        self.assertEqual(self.ask("bañ naa commande bi").json()["intention"], "refuser_commande")

    def test_out_of_range_values_are_left_empty_not_500(self):
        body = self.ask("Dama bëgg jaay 2000000 kilo dugub 100 dërëm").json()
        self.assertEqual(body["intention"], "publier_produit")
        self.assertIsNone(body["produit"]["quantite_kg"])
        self.assertEqual(body["produit"]["prix_cfa_kg"], 500)
        self.assertIn("quantite_kg", body["champs_manquants"])
        self.assertIsNone(self.ask("jaay 10 kilo mil 99999999 francs", langue="fr").json()["produit"]["prix_cfa_kg"])

    def test_long_name_is_truncated(self):
        response = self.ask("jaay 10 kilo " + "tamaate " * 50)
        self.assertEqual(response.status_code, 200)
        self.assertLessEqual(len(response.json()["produit"]["nom"]), 120)

    def test_filler_words_are_not_the_product_name(self):
        body = self.ask("des na 10 kilo soble rekk").json()
        self.assertEqual(body["intention"], "modifier_stock")
        self.assertEqual(body["produit"]["nom"], "soble")

    def test_unknown_phrase(self):
        body = self.ask("bonjour").json()
        self.assertEqual((body["intention"], body["confiance"]), ("inconnu", 0.0))


class AssistantGeminiTests(AssistantTestCase):
    def test_model_output_is_validated_and_normalized(self):
        calls = self.with_gemini(
            {
                "intention": "publier_produit",
                "confiance": 0.92,
                "produit": {"nom": " Oignon ", "quantite_kg": 30, "prix_cfa_kg": None, "categorie": "LEGUMES"},
            }
        )
        body = self.ask("Am naa 30 kilo soble", ecran="nouveau_produit").json()
        self.assertEqual(body["intention"], "publier_produit")
        self.assertEqual(body["produit"]["nom"], "Oignon")
        self.assertEqual(body["produit"]["categorie"], "legumes")
        self.assertEqual(body["champs_manquants"], ["prix_cfa_kg"])
        self.assertFalse(body["demo"])
        self.assertIn("dërëm", calls[0][0])
        self.assertIn("nouveau_produit", calls[0][1])

    def test_low_confidence_becomes_unknown_without_product(self):
        self.with_gemini({"intention": "publier_produit", "confiance": 0.3, "produit": {"nom": "Mil"}})
        body = self.ask("hmm").json()
        self.assertEqual((body["intention"], body["produit"], body["besoin_confirmation"]), ("inconnu", None, False))

    def test_invented_intent_is_unknown(self):
        self.with_gemini({"intention": "supprimer_compte", "confiance": 0.99})
        self.assertEqual(self.ask("supprime tout").json()["intention"], "inconnu")

    def test_product_dropped_for_navigation_intent(self):
        self.with_gemini({"intention": "voir_argent", "confiance": 0.9, "produit": {"nom": "Mil"}})
        self.assertIsNone(self.ask("ana sama xaalis").json()["produit"])

    def test_absurd_values_are_rejected(self):
        self.with_gemini({"intention": "publier_produit", "confiance": 0.9, "produit": {"quantite_kg": -3}})
        self.assertEqual(self.ask("Am naa soble").status_code, 502)

    def test_provider_failure_is_502(self):
        self.with_gemini(exc=httpx.ConnectError("secret internal"))
        response = self.ask("Am naa soble")
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("secret internal", response.text)


class AssistantAccessTests(AssistantTestCase):
    def test_reserved_to_farmers(self):
        self.as_user(DRIVER)
        self.assertEqual(self.ask("ndimbal").status_code, 403)

    def test_input_validation(self):
        self.assertEqual(self.ask(" a ").status_code, 422)
        self.assertEqual(self.ask("x" * 501).status_code, 422)
        self.assertEqual(self.ask("ndimbal", langue="en").status_code, 422)

    def test_requires_authentication(self):
        app.dependency_overrides.pop(ai_user, None)
        with patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon"):
            self.assertEqual(self.ask("ndimbal").status_code, 401)


class AssistantVoiceTests(AssistantTestCase):
    def post_voice(self, langue="wo"):
        return self.client.post(
            "/api/ai/assistant/voix",
            files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
            data={"langue": langue, "ecran": "accueil"},
        )

    def with_asr(self, text):
        fake = SimpleNamespace(name="fake", transcribe=lambda audio, language: text)
        for patcher in (patch.object(settings, "asr_provider_wo", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake})):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_voice_is_transcribed_then_understood(self):
        self.with_asr("Dama bëgg jaay 50 kilo tamaate 400 dërëm")
        body = self.post_voice().json()
        self.assertEqual(body["intention"], "publier_produit")
        self.assertEqual(body["texte_compris"], "Dama bëgg jaay 50 kilo tamaate 400 dërëm")

    def test_wolof_without_provider_is_503(self):
        response = self.post_voice()
        self.assertEqual(response.status_code, 503)
        self.assertIn("wolof", response.json()["detail"])

    def test_silence_is_422(self):
        self.with_asr(" ")
        self.assertEqual(self.post_voice().status_code, 422)

    def test_wrong_audio_type_is_415(self):
        self.with_asr("ndimbal")
        response = self.client.post(
            "/api/ai/assistant/voix", files={"file": ("a.txt", b"hello", "text/plain")}, data={"langue": "wo"}
        )
        self.assertEqual(response.status_code, 415)

    def test_asr_failure_is_502(self):
        def broken(audio, language):
            raise asr.AsrUnavailable("panne interne")

        fake = SimpleNamespace(name="fake", transcribe=broken)
        for patcher in (patch.object(settings, "asr_provider_wo", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake})):
            patcher.start()
            self.addCleanup(patcher.stop)
        response = self.post_voice()
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("panne interne", response.text)

    def test_gemini_failure_after_transcription_is_502(self):
        self.with_asr("Dama bëgg jaay 50 kilo tamaate")
        self.with_gemini(exc=httpx.ConnectError("secret"))
        self.assertEqual(self.post_voice().status_code, 502)

    def test_bad_audio_is_rejected(self):
        self.with_asr("ndimbal")
        response = self.client.post(
            "/api/ai/assistant/voix",
            files={"file": ("a.ogg", b"not audio", "audio/ogg")},
            data={"langue": "wo"},
        )
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
