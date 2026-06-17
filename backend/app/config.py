from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    supabase_url: str = ""
    supabase_service_key: str = ""
    google_gemini_api_key: str = ""
    frontend_url: str = "http://localhost:3000"
    whisper_model: str = "tiny"

    class Config:
        env_file = ".env"


settings = Settings()
