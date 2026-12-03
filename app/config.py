from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    gemini_api_key: str = ""
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""
    google_maps_api_key: str = ""
    frontend_origin: str = "http://localhost:3000"
    resend_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"


@lru_cache
def get_settings() -> Settings:
    return Settings()
