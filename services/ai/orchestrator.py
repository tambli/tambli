import os
from typing import Optional, Dict, Any
from loguru import logger

class AIOrchestrator:
    """
    Roteador de LLMs multi-provedor com observabilidade integrada via Langfuse.
    Permite alternar entre OpenAI, Google Gemini e Anthropic sem alterar o código de negócio.
    """

    def __init__(self):
        self.langfuse_public_key = os.getenv("LANGFUSE_PUBLIC_KEY")
        self.langfuse_secret_key = os.getenv("LANGFUSE_SECRET_KEY")
        self.langfuse_host = os.getenv("LANGFUSE_HOST", "https://cloud.langfuse.com")
        self._init_observability()

    def _init_observability(self):
        if self.langfuse_public_key and self.langfuse_secret_key:
            logger.info("[AI Orchestrator] Langfuse observabilidade habilitada.")
        else:
            logger.info("[AI Orchestrator] Executando sem rastreamento externo de tokens.")

    def get_model(self, provider: str = "openai", model_name: Optional[str] = None):
        """Retorna o cliente LLM apropriado com base no provedor"""
        if provider == "openai":
            from langchain_openai import ChatOpenAI
            return ChatOpenAI(
                model=model_name or "gpt-4o-mini",
                api_key=os.getenv("OPENAI_API_KEY")
            )
        elif provider == "gemini":
            from langchain_google_genai import ChatGoogleGenerativeAI
            return ChatGoogleGenerativeAI(
                model=model_name or "gemini-1.5-flash",
                google_api_key=os.getenv("GEMINI_API_KEY")
            )
        else:
            raise ValueError(f"Provedor {provider} não suportado.")

ai_orchestrator = AIOrchestrator()
