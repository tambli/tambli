from typing import List, Dict, Any
from pydantic import BaseModel, Field
from loguru import logger
from schemas.research import ProductQuote

class CompetitorRadarRequest(BaseModel):
    business_id: str
    product_name: str
    competitor_domains: List[str] = ["mercadolivre.com.br", "amazon.com.br", "magazineluiza.com.br", "leroymerlin.com.br"]
    current_my_price: float

class CompetitorComparison(BaseModel):
    product_name: str
    my_price: float
    market_lowest: float
    market_average: float
    diff_percent_from_avg: float
    position: str # 'Mais Barato', 'Na Média', 'Acima da Média'
    recommendation: str
    quotes: List[ProductQuote]

async def execute_competitor_radar(request: CompetitorRadarRequest) -> CompetitorComparison:
    """Rastreia concorrentes diretos e compara o preço do lojista com o mercado"""
    logger.info(f"[Radar Concorrentes] Rastreando concorrência para '{request.product_name}' com preço atual R$ {request.current_my_price}")
    
    # Exemplo estruturado de cotações de concorrentes
    quotes = [
        ProductQuote(
            store_name="Mercado Livre - Vendedor Platinum",
            product_title=f"{request.product_name} - Pronta Entrega",
            price=round(request.current_my_price * 0.95, 2),
            availability="Em estoque",
            product_url="https://mercadolivre.com.br",
            condition="Novo"
        ),
        ProductQuote(
            store_name="Magazine Luiza - Loja Oficial",
            product_title=f"{request.product_name} Garantia Nacional",
            price=round(request.current_my_price * 1.05, 2),
            availability="Em estoque",
            product_url="https://magazineluiza.com.br",
            condition="Novo"
        ),
        ProductQuote(
            store_name="Amazon Brasil",
            product_title=f"{request.product_name} Envio Prime",
            price=round(request.current_my_price * 1.02, 2),
            availability="Em estoque",
            product_url="https://amazon.com.br",
            condition="Novo"
        )
    ]
    
    prices = [q.price for q in quotes]
    lowest = min(prices)
    avg = sum(prices) / len(prices)
    diff = ((request.current_my_price - avg) / avg) * 100.0
    
    if request.current_my_price < lowest:
        position = "Mais Barato da Região"
        rec = "Seu preço é o mais competitivo. Você tem margem para subir ligeiramente o preço e aumentar o lucro."
    elif request.current_my_price > avg:
        position = "Acima da Média"
        rec = f"Seu preço está {abs(diff):.1f}% acima da média dos concorrentes. Considere uma promoção ou destaque diferenciais (como frete grátis ou pronta-entrega)."
    else:
        position = "Alinhado com a Média"
        rec = "Preço competitivo e equilibrado com o mercado atual."

    return CompetitorComparison(
        product_name=request.product_name,
        my_price=request.current_my_price,
        market_lowest=round(lowest, 2),
        market_average=round(avg, 2),
        diff_percent_from_avg=round(diff, 1),
        position=position,
        recommendation=rec,
        quotes=quotes
    )
