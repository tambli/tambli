import os
import httpx
from typing import List, Dict, Any, Optional

class ExaSearchClient:
    """Cliente neural de busca estruturada via Exa.ai para produtos e fornecedores"""

    BASE_URL = "https://api.exa.ai/search"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("EXA_API_KEY")

    async def search_suppliers(self, query: str, num_results: int = 5) -> List[Dict[str, Any]]:
        """Busca neural por fornecedores B2B e distribuidores atacadistas"""
        if not self.api_key:
            return []

        headers = {
            "x-api-key": self.api_key,
            "Content-Type": "application/json"
        }

        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                self.BASE_URL,
                headers=headers,
                json={
                    "query": f"fornecedor distribuidor atacado {query}",
                    "useAutoprompt": True,
                    "type": "neural",
                    "numResults": num_results
                }
            )
            response.raise_for_status()
            data = response.json()
            return data.get("results", [])
