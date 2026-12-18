from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    django_api_base_url: str = "http://localhost:8000/api"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    cors_origins: str = "http://localhost:3000"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()