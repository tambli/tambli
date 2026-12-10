import os
from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    """Configurações centrais do Tambli Browser Agent"""
    
    # API & Servidor
    PORT: int = 8000
    HOST: str = "0.0.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    
    # Provedores de IA para Browser Use
    OPENAI_API_KEY: Optional[str] = os.getenv("OPENAI_API_KEY")
    GEMINI_API_KEY: Optional[str] = os.getenv("GEMINI_API_KEY")
    ANTHROPIC_API_KEY: Optional[str] = os.getenv("ANTHROPIC_API_KEY")
    DEFAULT_LLM_MODEL: str = "gpt-4o-mini"
    
    # Browser Use Configurações
    HEADLESS: bool = True  # Executar navegador em modo invisível (True em produção)
    DISABLE_SECURITY: bool = True # Necessário para navegação automatizada limpa
    MAX_ACTIONS_PER_TASK: int = 25 # Trava de segurança para não rodar em loop
    SEARCH_TIMEOUT_SECONDS: int = 90
    
    # Supabase (Banco de Dados Tambli)
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "https://ykgprfzfnffooqmfbeox.supabase.co")
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    SUPABASE_ANON_KEY: str = os.getenv(
        "SUPABASE_ANON_KEY",
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlrZ3ByZnpmbmZmb29xbWZiZW94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY5NDM3OTEsImV4cCI6MjEwMjUxOTc5MX0.DQ-4lHwbyMW2umWSGmxfB2JUthUTKujGmZ-IACtFCIY"
    )

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
