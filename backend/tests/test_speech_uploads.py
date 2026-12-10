import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from uuid import UUID

from app.auth import AuthenticatedUser, ai_user
from app.config import settings
from app.main import app
from tests.safe_settings import isolate_settings
from app.ai import asr
from app.routers import speech

FARMER = AuthenticatedUser(id=UUID("1f0c5a9e-7f4e-4d5b-9a51-3b8f8d2c6e11"), role="agriculteur")


class SpeechUploadTests(unittest.TestCase):
    def setUp(self):
        isolate_settings(self)
        self.client = TestClient(app)
        app.dependency_overrides[ai_user] = lambda: FARMER

    def tearDown(self):
        app.dependency_overrides.pop(ai_user, None)

    def test_rejects_unsupported_content_type(self):
        response = self.client.post(
            "/api/speech/transcribe",
            files={"file": ("sample.bin", b"RIFFxxxxWAVE", "application/octet-stream")},
            data={"language": "fr"},
        )
        self.assertEqual(response.status_code, 415)

    def test_rejects_audio_with_invalid_signature(self):
        response = self.client.post(
            "/api/speech/transcribe",
            files={"file": ("sample.webm", b"not an audio file", "audio/webm")},
            data={"language": "fr"},
        )
        self.assertEqual(response.status_code, 400)

    def test_rejects_audio_larger_than_limit(self):
        oversized = b"RIFFxxxxWAVE" + b"\0" * speech.MAX_AUDIO_BYTES
        response = self.client.post(
            "/api/speech/transcribe",
            files={"file": ("sample.wav", oversized, "audio/wav")},
            data={"language": "fr"},
        )
        self.assertEqual(response.status_code, 413)

    def test_transcribes_valid_audio_without_using_client_filename(self):
        test_case = self

        class FakeModel:
            def transcribe(self, path, language):
                test_case.assertEqual(language, "fr")
                test_case.assertTrue(path.endswith(".wav"))
                with open(path, "rb") as audio_file:
                    test_case.assertTrue(audio_file.read(12).endswith(b"WAVE"))
                return {"text": "  Naka nga def  "}

        with patch.object(asr, "get_whisper_model", return_value=FakeModel()):
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("../../unsafe.exe", b"RIFFxxxxWAVEaudio", "audio/wav")},
                data={"language": "fr"},
            )

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"texte": "Naka nga def", "langue": "fr"})

    def test_does_not_return_internal_transcription_error(self):
        class BrokenModel:
            @staticmethod
            def transcribe(path, language):
                raise RuntimeError("internal provider details")

        with patch.object(asr, "get_whisper_model", return_value=BrokenModel()):
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("sample.wav", b"RIFFxxxxWAVEaudio", "audio/wav")},
                data={"language": "fr"},
            )

        self.assertEqual(response.status_code, 502)
        self.assertNotIn("internal provider details", response.text)

    def test_wolof_is_refused_honestly_without_calling_whisper(self):
        with patch.object(asr, "get_whisper_model") as model_loader:
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("sample.wav", b"RIFFxxxxWAVEaudio", "audio/wav")},
                data={"language": "wo"},
            )
        self.assertEqual(response.status_code, 503)
        self.assertIn("wolof", response.json()["detail"])
        model_loader.assert_not_called()

    def test_requires_authentication(self):
        app.dependency_overrides.pop(ai_user, None)
        with patch.multiple(settings, supabase_url="https://example.supabase.co", supabase_anon_key="anon"):
            response = self.client.post(
                "/api/speech/transcribe",
                files={"file": ("sample.wav", b"RIFFxxxxWAVEaudio", "audio/wav")},
                data={"language": "fr"},
            )
        self.assertEqual(response.status_code, 401)


if __name__ == "__main__":
    unittest.main()
