import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID

import httpx
from fastapi.testclient import TestClient
from google.genai import errors
from PIL import Image

from app import auth
from app.ai import gemini
from app.auth import AuthenticatedUser, ai_user, authenticated_user
from app.config import settings
from app.main import app
from tests.safe_settings import isolate_settings
from app.routers import vision

FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")


def jpeg_bytes(size=(32, 32)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, (200, 30, 30)).save(buffer, format="JPEG")
    return buffer.getvalue()


class FakeModels:
    def __init__(self, text=None, exc=None):
        self.text, self.exc, self.calls = text, exc, []

    def generate_content(self, model, contents, config):
        self.calls.append({"model": model, "contents": contents})
        if self.exc:
            raise self.exc
        return SimpleNamespace(text=self.text)


class AiRouteTestCase(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        app.dependency_overrides[ai_user] = lambda: FARMER
        self.addCleanup(app.dependency_overrides.pop, ai_user, None)

    def with_gemini(self, text=None, exc=None) -> FakeModels:
        models = FakeModels(text=text, exc=exc)
        for patcher in (
            patch.object(settings, "google_gemini_api_key", "test-key"),
            patch.object(settings, "gemini_model", "test-model"),
            patch.object(gemini, "_get_client", return_value=SimpleNamespace(models=models)),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        return models

    def without_gemini(self):
        patcher = patch.object(settings, "google_gemini_api_key", "")
        patcher.start()
        self.addCleanup(patcher.stop)


class VisionRouteTests(AiRouteTestCase):
    def post_photo(self, content, content_type="image/jpeg"):
        return self.client.post(
            "/api/vision/identify", files={"file": ("photo.jpg", content, content_type)}
        )

    def test_rejects_non_image_type(self):
        self.assertEqual(self.post_photo(b"%PDF-1.4", "application/pdf").status_code, 415)

    def test_rejects_oversized_photo(self):
        oversized = b"\xff\xd8\xff" + b"\0" * vision.MAX_IMAGE_BYTES
        self.assertEqual(self.post_photo(oversized).status_code, 413)

    def test_rejects_wrong_signature(self):
        self.assertEqual(self.post_photo(b"\x89PNG\r\n\x1a\nnot a jpeg").status_code, 400)

    def test_rejects_corrupt_image_with_valid_signature(self):
        self.without_gemini()
        self.assertEqual(self.post_photo(b"\xff\xd8\xff" + b"garbage" * 10).status_code, 400)

    def test_demo_mode_is_explicit_without_key(self):
        self.without_gemini()
        response = self.post_photo(jpeg_bytes())
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["demo"])

    def test_gemini_result_is_validated_and_normalized(self):
        models = self.with_gemini(
            text="```json\n" + json.dumps(
                {"nom": " Mangue ", "nom_wolof": None, "categorie": "Fruits", "confiance": 1.7}
            ) + "\n```"
        )
        response = self.post_photo(jpeg_bytes((1600, 1200)))
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            response.json(),
            {
                "est_produit_agricole": True,
                "nom": "Mangue",
                "nom_wolof": "",
                "categorie": "fruits",
                "confiance": 1.0,
                "qualite": None,
                "maturite": None,
                "defauts": [],
                "demo": False,
            },
        )
        self.assertEqual(models.calls[0]["model"], "test-model")
        sent_image = models.calls[0]["contents"][-1].inline_data
        self.assertEqual(sent_image.mime_type, "image/jpeg")
        with Image.open(io.BytesIO(sent_image.data)) as sent:
            self.assertLessEqual(max(sent.size), 800)

    def test_non_produce_photo_has_no_confidence_nor_quality(self):
        for payload in (
            {"est_produit_agricole": False, "nom": "Chaise", "confiance": 0.9, "qualite": "bonne"},
            {"categorie": "legumes", "confiance": 0.8},
        ):
            with self.subTest(payload=payload):
                self.with_gemini(text=json.dumps(payload))
                body = self.post_photo(jpeg_bytes()).json()
                self.assertEqual((body["confiance"], body["qualite"], body["defauts"]), (0.0, None, []))

    def test_quality_and_defects_are_restricted_to_known_values(self):
        self.with_gemini(
            text=json.dumps(
                {
                    "nom": "Tomate",
                    "categorie": "legumes",
                    "confiance": 0.9,
                    "qualite": "Excellente",
                    "maturite": "MUR",
                    "defauts": ["taches", "TACHES", "radioactif", 3, "moisissure"],
                }
            )
        )
        body = self.post_photo(jpeg_bytes()).json()
        self.assertEqual(body["qualite"], None)
        self.assertEqual(body["maturite"], "mur")
        self.assertEqual(body["defauts"], ["taches", "moisissure"])

    def test_accents_null_flag_and_model_demo_flag(self):
        self.with_gemini(
            text=json.dumps(
                {"nom": "Mangue", "categorie": "fruits", "confiance": 0.9, "maturite": "Trop mûr",
                 "defauts": ["Flétri"], "demo": True}
            )
        )
        body = self.post_photo(jpeg_bytes()).json()
        self.assertEqual((body["maturite"], body["defauts"], body["demo"]), ("trop_mur", ["fletri"], False))

        self.with_gemini(text=json.dumps({"est_produit_agricole": None, "nom": "Mangue", "confiance": 0.9}))
        self.assertEqual(self.post_photo(jpeg_bytes()).json()["confiance"], 0.0)

        self.with_gemini(text=json.dumps({"nom": "M" * 300, "confiance": 0.9}))
        response = self.post_photo(jpeg_bytes())
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["nom"]), 120)

    def test_prompt_forbids_prices_and_invented_defects(self):
        self.assertIn("Ne donne aucun prix", vision.PRODUCT_PROMPT)
        self.assertIn("N'invente pas de défaut", vision.PRODUCT_PROMPT)

    def test_unknown_category_becomes_autres(self):
        self.with_gemini(text=json.dumps({"nom": "Bissap", "categorie": "fleurs", "confiance": 0.9}))
        response = self.post_photo(jpeg_bytes())
        self.assertEqual(response.json()["categorie"], "autres")

    def test_provider_failure_is_502_and_never_a_fake_tomato(self):
        for exc in (
            errors.ServerError(503, {"error": {"code": 503, "message": "secret internal", "status": "UNAVAILABLE"}}),
            httpx.ConnectError("secret internal"),
        ):
            with self.subTest(exc=type(exc).__name__):
                self.with_gemini(exc=exc)
                response = self.post_photo(jpeg_bytes())
                self.assertEqual(response.status_code, 502)
                self.assertNotIn("Tomate", response.text)
                self.assertNotIn("secret internal", response.text)

    def test_unusable_model_output_is_502(self):
        for text in ("pas du json", json.dumps({"nom": 12}), "", None):
            with self.subTest(text=text):
                self.with_gemini(text=text)
                self.assertEqual(self.post_photo(jpeg_bytes()).status_code, 502)


class ProductVoiceRouteTests(AiRouteTestCase):
    def post_phrase(self, phrase="Je vends 50 kg de tomates à 400 francs", langue="fr"):
        return self.client.post("/api/voice/parse-product", json={"phrase": phrase, "langue": langue})

    def test_demo_parser_without_key(self):
        self.without_gemini()
        response = self.post_phrase()
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertTrue(body["demo"])
        self.assertEqual(body["quantite_kg"], 50)
        self.assertEqual(body["prix_cfa_kg"], 400)

    def test_gemini_result_is_validated(self):
        models = self.with_gemini(
            text=json.dumps(
                {"nom": "Tomate", "quantite_kg": 50, "prix_cfa_kg": 400, "categorie": "LEGUMES", "demo": True}
            )
        )
        response = self.post_phrase("Dama bëgg jaay 50 kilo tamaate, 400 kilo bi", "wo")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(
            response.json(),
            {"nom": "Tomate", "quantite_kg": 50, "prix_cfa_kg": 400, "categorie": "legumes", "demo": False},
        )
        self.assertIn("wo", models.calls[0]["contents"][1])

    def test_invalid_values_from_model_are_rejected(self):
        self.with_gemini(text=json.dumps({"nom": "Tomate", "quantite_kg": -5}))
        self.assertEqual(self.post_phrase().status_code, 502)

    def test_provider_failure_is_502(self):
        self.with_gemini(exc=httpx.ReadTimeout("timeout"))
        response = self.post_phrase()
        self.assertEqual(response.status_code, 502)
        self.assertIn("manuellement", response.json()["detail"])


class AiRoutesRequireAuthTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)

    def test_ai_routes_reject_anonymous_calls(self):
        client = TestClient(app)
        with patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon"):
            photo = client.post("/api/vision/identify", files={"file": ("p.jpg", jpeg_bytes(), "image/jpeg")})
            phrase = client.post("/api/voice/parse-product", json={"phrase": "50 kg de mil", "langue": "fr"})
        self.assertEqual(photo.status_code, 401)
        self.assertEqual(phrase.status_code, 401)


class GenerateJsonTests(unittest.TestCase):
    def call(self, text):
        client = SimpleNamespace(models=FakeModels(text=text))
        with patch.object(settings, "google_gemini_api_key", "k"), patch.object(gemini, "_get_client", return_value=client):
            return gemini.generate_json("prompt", vision.ProductIdentification)

    def test_accepts_fenced_json(self):
        result = self.call('```json\n{"nom": "Mil", "categorie": "cereales", "confiance": 0.8}\n```')
        self.assertEqual((result.nom, result.categorie), ("Mil", "cereales"))

    def test_empty_or_invalid_output_is_unavailable(self):
        for text in (None, "  ", "{", '{"nom": 12}'):
            with self.subTest(text=text), self.assertRaises(gemini.AIUnavailable):
                self.call(text)

    def test_without_key_is_not_configured(self):
        with patch.object(settings, "google_gemini_api_key", ""):
            with self.assertRaises(gemini.AINotConfigured):
                gemini.generate_json("prompt", vision.ProductIdentification)


class AiRouteAccessTests(unittest.TestCase):
    """Rôle et limite de débit appliqués par chaque route IA (seule l'identité est simulée)."""

    ROUTES = (
        ("/api/vision/identify", {"files": {"file": ("p.jpg", b"x", "image/jpeg")}}),
        ("/api/speech/transcribe", {"files": {"file": ("a.ogg", b"OggS", "audio/ogg")}, "data": {"language": "fr"}}),
        ("/api/voice/parse-product", {"json": {"phrase": "50 kg de mil", "langue": "fr"}}),
        ("/api/ai/assistant/texte", {"json": {"texte": "ndimbal", "langue": "wo"}}),
        ("/api/ai/assistant/voix", {"files": {"file": ("a.ogg", b"OggS", "audio/ogg")}, "data": {"langue": "fr"}}),
        ("/api/ai/livreur/assistant/texte", {"json": {"texte": "agsi naa", "langue": "wo"}}),
        ("/api/ai/livreur/assistant/voix", {"files": {"file": ("a.ogg", b"OggS", "audio/ogg")}, "data": {"langue": "fr"}}),
    )

    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        auth.ai_rate_limiter.reset()
        self.addCleanup(auth.ai_rate_limiter.reset)
        self.addCleanup(app.dependency_overrides.pop, authenticated_user, None)

    def as_user(self, role):
        app.dependency_overrides[authenticated_user] = lambda: AuthenticatedUser(id=FARMER.id, role=role)

    def test_buyers_get_403_on_every_ai_route(self):
        self.as_user("acheteur")
        for path, kwargs in self.ROUTES:
            with self.subTest(path=path):
                self.assertEqual(self.client.post(path, **kwargs).status_code, 403)

    def test_every_ai_route_is_rate_limited(self):
        self.as_user("agriculteur")
        with patch.object(settings, "ai_rate_limit_per_hour", 1):
            for path, kwargs in self.ROUTES:
                with self.subTest(path=path):
                    auth.ai_rate_limiter.reset()
                    self.client.post(path, **kwargs)
                    response = self.client.post(path, **kwargs)
                    self.assertEqual(response.status_code, 429)
                    self.assertIn("retry-after", response.headers)


class SpeechCapabilitiesTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)

    def test_reports_languages_without_auth(self):
        client = TestClient(app)
        with patch.multiple(settings, asr_provider_wo="none", asr_provider_fr="gemini", google_gemini_api_key="k"):
            self.assertEqual(client.get("/api/speech/capabilities").json(), {"fr": True, "wo": False})
        with patch.multiple(settings, asr_provider_wo="gemini", google_gemini_api_key=""):
            self.assertFalse(client.get("/api/speech/capabilities").json()["wo"])


if __name__ == "__main__":
    unittest.main()
