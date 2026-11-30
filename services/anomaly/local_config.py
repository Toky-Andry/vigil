import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values


def internal_token() -> str:
    if "VIGIL_INTERNAL_TOKEN" in os.environ:
        return os.environ["VIGIL_INTERNAL_TOKEN"]
    api = urlsplit(os.getenv("VIGIL_API_URL", "http://127.0.0.1:4000"))
    if api.hostname not in {"localhost", "127.0.0.1", "::1"}:
        return ""
    api_env = Path(__file__).resolve().parents[2] / "apps" / "api" / ".env"
    return dotenv_values(api_env, encoding="utf-8-sig").get("VIGIL_INTERNAL_TOKEN") or ""
