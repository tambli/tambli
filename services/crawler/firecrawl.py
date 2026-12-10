import os
import httpx
from typing import Dict, Any, Optional

class FirecrawlClient:
    """Cliente Firecrawl para transformar páginas da web em Markdown limpo para LLM"""

    BASE_URL = "https://api.firecrawl.dev/v1/scrape"

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or os.getenv("FIRECRAWL_API_KEY")

    async def scrape_url(self, url: str) -> Dict[str, Any]:
        """Extrai o conteúdo estruturado da URL sem necessidade de agentes interativos"""
        if not self.api_key:
            return {"markdown": "", "metadata": {}}

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                self.BASE_URL,
                headers=headers,
                json={
                    "url": url,
                    "formats": ["markdown"]
                }
            )
            response.raise_for_status()
            data = response.json()
            return data.get("data", {})
