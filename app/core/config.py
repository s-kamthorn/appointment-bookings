import os
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from dotenv import load_dotenv

load_dotenv()

# Minimum 32-byte fallback satisfies RFC 7518 for HS256 and avoids PyJWT short-key warnings.
_DEFAULT_DEV_SECRET = "local-dev-only-jwt-secret-key-min-32-bytes-long!"


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "Appointment Booking API")
    app_timezone: str = os.getenv("APP_TIMEZONE", "Asia/Bangkok")
    jwt_secret_key: str = os.getenv("JWT_SECRET_KEY", _DEFAULT_DEV_SECRET)
    jwt_algorithm: str = os.getenv("JWT_ALGORITHM", "HS256")
    access_token_expire_minutes: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60")
    )


settings = Settings()


def get_today() -> date:
    """Return today's date in the configured business timezone (default Asia/Bangkok)."""
    return datetime.now(ZoneInfo(settings.app_timezone)).date()
