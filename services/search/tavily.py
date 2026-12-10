import os
import httpx
from typing import List, Dict, Any, Optional

class TavilySearchClient:
    """Cliente leve para pesquisa web estruturada via Tavily API (sem abrir navegador)"""
    
    BASE_URL = "https://api.tavily.com/search"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("TAVILY_API_KEY")

    async def search_product(self, query: str, max_results: int = 5) -> List[Dict[str, Any]]:
        """Pesquisa rápida de produtos ou concorrentes sem custo de navegação pesada"""
        if not self.api_key:
            # Fallback seguro para ambiente de desenvolvimento
            return []

        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                self.BASE_URL,
                json={
                    "api_key": self.api_key,
                    "query": query,
                    "search_depth": "basic",
                    "include_domains": ["mercadolivre.com.br", "amazon.com.br", "magazineluiza.com.br"],
                    "max_results": max_results
                }
            )
            response.raise_for_status()
            data = response.json()
            return data.get("results", [])
