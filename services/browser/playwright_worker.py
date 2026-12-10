from typing import Dict, Any, Optional
from loguru import logger

class DeterministicPlaywrightScraper:
    """
    Automação determinística sem uso de LLM para tarefas onde a URL e os seletores
    são conhecidos e estáveis, economizando 100% dos custos de tokens.
    """

    async def extract_price_from_selector(self, url: str, selector: str) -> Optional[float]:
        try:
            from playwright.async_api import async_playwright
            async with async_playwright() as p:
                browser = await p.chromium.launch(headless=True)
                page = await browser.new_page()
                await page.goto(url, timeout=15000)
                element = await page.wait_for_selector(selector, timeout=5000)
                text = await element.inner_text() if element else ""
                await browser.close()
                
                # Normaliza preço brasileiro (R$ 289,00 -> 289.0)
                cleaned = text.replace("R$", "").replace(".", "").replace(",", ".").strip()
                return float(cleaned)
        except Exception as e:
            logger.warning(f"[Playwright Determinístico] Falha ao extrair seletor: {e}")
            return None
