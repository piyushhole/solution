"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

APP_DIR = Path(__file__).resolve().parent
DEFAULT_TAXONOMY_PATH = APP_DIR / "data" / "skill_taxonomy.json"


class Settings(BaseSettings):
    """Runtime settings for the HireTrack AI FastAPI service."""

    app_name: str = "HireTrack AI"
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"
    environment: str = "development"
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    taxonomy_path: Path = Field(default=DEFAULT_TAXONOMY_PATH)
    max_input_chars: int = Field(default=50_000, ge=100, le=500_000)

    model_config = SettingsConfigDict(
        env_prefix="HIRETRACK_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        """Return non-empty allowed CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
