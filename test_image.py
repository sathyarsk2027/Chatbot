from pathlib import Path
from dotenv import dotenv_values
from google import genai
from google.genai import errors

env_path = Path(__file__).resolve().parent / ".env"
config = dotenv_values(env_path)
API_KEY = (config.get("GEMINI_API_KEY") or "").strip()
client = genai.Client(api_key=API_KEY)

MODELS = [
    "gemini-2.5-flash-image",
    "gemini-3.1-flash-lite-image",
    "gemini-nano-banana-3",
    "gemini-nano-banana-2.1",
    "gemini-3-pro-image",
    "gemini-3.5-flash-image",
]

for name in MODELS:
    try:
        response = client.models.generate_content(
            model=name,
            contents="A simple red circle on a white background, flat design",
        )
        got_image = False
        for c in (response.candidates or []):
            for part in (c.content.parts or []):
                inline = getattr(part, "inline_data", None)
                if inline and inline.data:
                    got_image = True
                    print(f"OK   {name}  mime={inline.mime_type} bytes={len(inline.data)}")
        if not got_image:
            txt = (response.text or "").strip()
            print(f"TEXT {name}  (no image) -> {txt[:80]!r}")
    except errors.APIError as e:
        print(f"FAIL {name}  code={e.code} {str(e.message)[:110]}")
    except Exception as e:
        print(f"FAIL {name}  {type(e).__name__}: {str(e)[:110]}")
