import csv
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import UUID

import httpx
from fastapi.testclient import TestClient

from app.ai import asr, gemini
from app.ai.asr_metrics import char_errors, normalize, numbers_match, word_errors
from app.auth import AuthenticatedUser, ai_user
from app.config import settings
from app.main import app
from tests.safe_settings import isolate_settings
from app.routers import product_voice
from scripts import benchmark_asr

FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")
OGG = asr.AudioInput(data=b"OggS fake audio", mime_type="audio/ogg", extension="ogg")


class MetricsTests(unittest.TestCase):
    def test_normalize_keeps_wolof_accents(self):
        self.assertEqual(normalize("Dama BËGG jaay, tamaate !"), "dama bëgg jaay tamaate")
        self.assertNotEqual(normalize("bëgg"), normalize("begg"))

    def test_word_errors(self):
        self.assertEqual(word_errors("dama bëgg jaay tamaate", "dama bëgg jaay tamaate"), (0, 4))
        self.assertEqual(word_errors("dama bëgg jaay tamaate", "dama begg jaay"), (2, 4))

    def test_char_errors(self):
        self.assertEqual(char_errors("soble", "sobl"), (1, 5))

    def test_numbers_must_all_match_in_order(self):
        self.assertTrue(numbers_match("50 kilo 400 dërëm", "50 kilo, 400 dërëm"))
        self.assertFalse(numbers_match("50 kilo 400 dërëm", "15 kilo 400 dërëm"))
        self.assertFalse(numbers_match("50 kilo 400 dërëm", "400 dërëm 50 kilo"))
        self.assertIsNone(numbers_match("naka nga def", "naka nga def"))


class ProviderSelectionTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)

    def test_wolof_is_disabled_by_default(self):
        with patch.object(settings, "asr_provider_wo", "none"):
            with self.assertRaises(asr.AsrNotConfigured):
                asr.provider_for("wo")

    def test_providers_follow_configuration(self):
        with patch.multiple(settings, asr_provider_wo="gemini", asr_provider_fr="whisper"):
            self.assertEqual(asr.provider_for("wo").name, "gemini")
            self.assertEqual(asr.provider_for("fr").name, "whisper")

    def test_availability_without_network(self):
        with patch.multiple(settings, asr_provider_wo="huggingface", hf_asr_endpoint_url="https://hf", hf_api_token=""):
            self.assertFalse(asr.is_available("wo"))
        with patch.multiple(settings, asr_provider_wo="huggingface", hf_asr_endpoint_url="https://hf", hf_api_token="t"):
            self.assertTrue(asr.is_available("wo"))
        with patch.object(settings, "asr_provider_fr", "whisper"), patch.object(asr.importlib.util, "find_spec", return_value=None):
            self.assertFalse(asr.is_available("fr"))

    def test_whisper_refuses_wolof(self):
        with self.assertRaises(asr.AsrNotConfigured):
            asr.WhisperAsr().transcribe(OGG, "wo")


class GeminiAsrTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)

    def fake_client(self, text=None, exc=None):
        calls = []

        def generate_content(model, contents, config):
            calls.append(contents)
            if exc:
                raise exc
            return SimpleNamespace(text=text)

        client = SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
        for patcher in (
            patch.object(settings, "google_gemini_api_key", "test-key"),
            patch.object(gemini, "_get_client", return_value=client),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        return calls

    def test_sends_audio_and_returns_text(self):
        calls = self.fake_client(text=json.dumps({"texte": " Dama bëgg jaay 50 kilo tamaate "}))
        self.assertEqual(asr.GeminiAsr().transcribe(OGG, "wo"), "Dama bëgg jaay 50 kilo tamaate")
        prompt, audio_part = calls[0][0], calls[0][-1]
        self.assertIn("wolof", prompt)
        self.assertEqual(audio_part.inline_data.mime_type, "audio/ogg")
        self.assertEqual(audio_part.inline_data.data, OGG.data)

    def test_provider_failure_is_unavailable(self):
        self.fake_client(exc=httpx.ConnectError("down"))
        with self.assertRaises(asr.AsrUnavailable):
            asr.GeminiAsr().transcribe(OGG, "wo")

    def test_missing_key_is_not_configured(self):
        with patch.object(settings, "google_gemini_api_key", ""):
            with self.assertRaises(asr.AsrNotConfigured):
                asr.GeminiAsr().transcribe(OGG, "wo")


class HuggingFaceAsrTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        patcher = patch.multiple(settings, hf_asr_endpoint_url="https://hf.example/endpoint", hf_api_token="hf-token")
        patcher.start()
        self.addCleanup(patcher.stop)

    def respond(self, status=200, payload=None):
        def post(url, content, headers, timeout):
            self.assertEqual(headers["Authorization"], "Bearer hf-token")
            self.assertEqual(headers["Content-Type"], "audio/ogg")
            self.assertEqual(content, OGG.data)
            return httpx.Response(status, json=payload, request=httpx.Request("POST", url))

        return patch.object(asr.httpx, "post", post)

    def test_reads_text_from_dict_or_list(self):
        for payload in ({"text": " Naka nga def "}, [{"text": "Naka nga def"}]):
            with self.subTest(payload=payload), self.respond(payload=payload):
                self.assertEqual(asr.HuggingFaceAsr().transcribe(OGG, "wo"), "Naka nga def")

    def test_errors_are_unavailable(self):
        for status, payload in ((503, {"error": "loading"}), (200, {"nope": 1})):
            with self.subTest(status=status), self.respond(status, payload):
                with self.assertRaises(asr.AsrUnavailable):
                    asr.HuggingFaceAsr().transcribe(OGG, "wo")

    def test_missing_endpoint_is_not_configured(self):
        with patch.object(settings, "hf_asr_endpoint_url", ""):
            with self.assertRaises(asr.AsrNotConfigured):
                asr.HuggingFaceAsr().transcribe(OGG, "wo")


class WolofSpeechRouteTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        app.dependency_overrides[ai_user] = lambda: FARMER
        self.addCleanup(app.dependency_overrides.pop, ai_user, None)

    def test_wolof_uses_configured_provider(self):
        fake = SimpleNamespace(name="fake", transcribe=lambda audio, language: "Am naa 3 sac soble")
        with patch.object(settings, "asr_provider_wo", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake}):
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
                data={"language": "wo"},
            )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"texte": "Am naa 3 sac soble", "langue": "wo"})

    def test_provider_failure_is_502(self):
        def broken(audio, language):
            raise asr.AsrUnavailable

        fake = SimpleNamespace(name="fake", transcribe=broken)
        with patch.object(settings, "asr_provider_wo", "fake"), patch.dict(asr.PROVIDERS, {"fake": fake}):
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("a.ogg", b"OggS audio", "audio/ogg")},
                data={"language": "wo"},
            )
        self.assertEqual(response.status_code, 502)


class DeremTests(unittest.TestCase):
    def test_demo_parser_converts_derem_to_cfa(self):
        parsed = product_voice._parse_demo_phrase("tamaate 50 kilo 400 dërëm")
        self.assertEqual((parsed.nom, parsed.quantite_kg, parsed.prix_cfa_kg), ("tamaate", 50, 2000))
        self.assertEqual(parsed.categorie, "legumes")

    def test_demo_parser_keeps_francs(self):
        parsed = product_voice._parse_demo_phrase("Je vends 20 kg de mangues à 500 francs")
        self.assertEqual((parsed.nom, parsed.prix_cfa_kg, parsed.categorie), ("mangues", 500, "fruits"))

    def test_demo_parser_accepts_derem_spelling_variants(self):
        for word in ("dërëm", "derem", "dérém", "DËRËM"):
            with self.subTest(word=word):
                self.assertEqual(product_voice._parse_demo_phrase(f"soble 10 kilo 300 {word}").prix_cfa_kg, 1500)

    def test_gemini_prompt_explains_derem(self):
        self.assertIn("1 dërëm = 5 francs CFA", product_voice.PRODUCT_PARSE_PROMPT)


class BenchmarkScriptTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)

    def make_dataset(self, rows):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        dataset = Path(tmp.name)
        with (dataset / "references.csv").open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(["fichier", "langue", "reference"])
            writer.writerows(rows)
        for name, _, _ in rows:
            (dataset / name).write_bytes(b"OggS audio")
        return dataset

    def test_scores_each_provider_and_writes_reports(self):
        dataset = self.make_dataset(
            [("a.ogg", "wo", "Dama bëgg jaay 50 kilo tamaate"), ("b.ogg", "wo", "Am naa 3 sac soble")]
        )
        perfect = SimpleNamespace(name="perfect", transcribe=lambda audio, language: "")
        answers = iter(["Dama bëgg jaay 50 kilo tamaate", "Am naa 3 sac soble"])
        perfect.transcribe = lambda audio, language: next(answers)

        def broken(audio, language):
            raise asr.AsrUnavailable

        failing = SimpleNamespace(name="failing", transcribe=broken)
        out = dataset / "out"
        with patch.dict(asr.PROVIDERS, {"perfect": perfect, "failing": failing}):
            scores = benchmark_asr.run(dataset, ["perfect", "failing"], out)
            summary = benchmark_asr.write_summary(scores, out)

        by_name = {score.name: score for score in scores}
        self.assertEqual(by_name["perfect"].word_errors, 0)
        self.assertEqual(by_name["perfect"].numbers_ok, 2)
        self.assertEqual(by_name["failing"].failures, 2)
        self.assertIn("| perfect | 2 | 0.0% |", summary)
        self.assertTrue((out / "details.csv").exists())

    def test_bad_rows_are_counted_and_summary_is_still_written(self):
        dataset = self.make_dataset([("a.ogg", "wo", "Am naa 3 sac soble")])
        with (dataset / "references.csv").open("a", encoding="utf-8", newline="") as handle:
            csv.writer(handle).writerows([("absent.ogg", "wo", "x"), ("note.txt", "wo", "y")])
        ok = SimpleNamespace(name="ok", transcribe=lambda audio, language: "Am naa 3 sac soble")
        out = dataset / "out"
        with patch.dict(asr.PROVIDERS, {"ok": ok}):
            scores = benchmark_asr.run(dataset, ["ok"], out)
            benchmark_asr.write_summary(scores, out)
        self.assertEqual((len(scores[0].latencies), scores[0].failures), (1, 2))
        self.assertTrue((out / "resume.md").exists())

    def test_rejects_paths_outside_dataset(self):
        dataset = self.make_dataset([])
        with self.assertRaises(ValueError):
            benchmark_asr.load_audio(dataset, "../secret.ogg")


if __name__ == "__main__":
    unittest.main()
