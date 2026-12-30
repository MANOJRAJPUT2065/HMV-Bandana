from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./hmv.db"
    jwt_secret: str = "dev-only-jwt-secret-change-me-0123456789abcdef"
    qr_secret: str = "dev-only-qr-secret-change-me-0123456789abcdef"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    refresh_token_days: int = 7
    qr_token_seconds: int = 60
    frontend_origin: str = "http://localhost:5173"
    upload_dir: str = "./uploads"
    max_upload_bytes: int = 2 * 1024 * 1024
    login_rate_limit_per_minute: int = 10
    max_failed_logins: int = 5
    lockout_minutes: int = 15
    scheduler_enabled: bool = True
    bcrypt_rounds: int = 12
    timezone: str = "Asia/Kolkata"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
