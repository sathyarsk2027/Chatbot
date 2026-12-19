"""Tests for the image-generation helpers in app.py (no API calls)."""

import importlib.util
import sys
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# app.py needs a valid .env at import time; stub the genai client so the
# tests never touch the network or require a real key.
spec = importlib.util.spec_from_file_location("app_under_test", ROOT / "app.py")
app = importlib.util.module_from_spec(spec)


class _FakeClient:
    def __init__(self, *a, **k):
        self.models = None


class _FakeGenai(types.ModuleType):
    class Client(_FakeClient):
        pass


sys.modules.setdefault("google", types.ModuleType("google"))
genai_mod = types.ModuleType("google.genai")
genai_mod.Client = _FakeClient
errors_mod = types.ModuleType("google.genai.errors")
errors_mod.APIError = type("APIError", (Exception,), {})
types_mod = types.ModuleType("google.genai.types")
types_mod.GenerateContentConfig = lambda **k: k
genai_mod.errors = errors_mod
genai_mod.types = types_mod
sys.modules["google.genai"] = genai_mod
sys.modules["google.genai.errors"] = errors_mod
sys.modules["google.genai.types"] = types_mod

try:
    spec.loader.exec_module(app)
except Exception as exc:  # pragma: no cover
    print("SKIP: could not import app.py ->", exc)
    sys.exit(1)


class Part:
    def __init__(self, data=None, mime=None, text=None):
        self.inline_data = types.SimpleNamespace(data=data, mime_type=mime) if data is not None else None
        self.text = text


class Content:
    def __init__(self, parts):
        self.parts = parts


class Response:
    def __init__(self, parts, text=None):
        self.candidates = [types.SimpleNamespace(content=Content(parts))]
        self.text = text


class WantsImageTests(unittest.TestCase):
    positive = [
        "Generate an image of a cat",
        "Please draw a house",
        "Give me a picture of the moon",
        "Make an image of a robot",
        "Create a photo of a beach",
        "Show me an image of a tiger",
        "Design a logo of a rocket",
        "generate image: sunset",
    ]

    negative = [
        "Explain how JPEG compression works",
        "Hello, how are you?",
        "Write a Python function",
        "Summarise this paragraph",
        "What does the word illustration mean?",
        "Tell me about logos in ancient Greece",
    ]

    def test_positive(self):
        for msg in self.positive:
            self.assertTrue(app.wants_image(msg), msg)

    def test_negative(self):
        for msg in self.negative:
            self.assertFalse(app.wants_image(msg), msg)


class ExtractImageTests(unittest.TestCase):
    def test_bytes_encoded_to_base64(self):
        import base64
        raw = b"\x89PNG-bytes"
        resp = Response([Part(data=raw, mime="image/png")])
        img = app.extract_image(resp)
        self.assertEqual(img["mime"], "image/png")
        self.assertEqual(img["data"], base64.b64encode(raw).decode("ascii"))

    def test_base64_string_passed_through(self):
        resp = Response([Part(data="aGVsbG8=", mime="image/jpeg")])
        img = app.extract_image(resp)
        self.assertEqual(img["data"], "aGVsbG8=")
        self.assertEqual(img["mime"], "image/jpeg")

    def test_default_mime(self):
        img = app.extract_image(Response([Part(data=b"x")]))
        self.assertEqual(img["mime"], "image/png")

    def test_text_only_response_returns_none(self):
        self.assertIsNone(app.extract_image(Response([Part(text="hi")])))

    def test_empty_response_returns_none(self):
        resp = Response([])
        resp.candidates = []
        self.assertIsNone(app.extract_image(resp))

    def test_image_in_second_part(self):
        parts = [Part(text="caption"), Part(data=b"img", mime="image/webp")]
        img = app.extract_image(Response(parts))
        self.assertEqual(img["mime"], "image/webp")


if __name__ == "__main__":
    unittest.main(verbosity=2)
