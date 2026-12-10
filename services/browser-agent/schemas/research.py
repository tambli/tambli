from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field
from datetime import datetime

class ProductResearchRequest(BaseModel):
    """Requisição de pesquisa de produto vinda do Tambli Workspace (Compass)"""
    business_id: Optional[str] = Field(None, description="ID do tenant/empresa Tambli")
    product_name: str = Field(..., description="Nome ou modelo do produto a pesquisar (ex: 'Furadeira Bosch GSB 450')")
    sku: Optional[str] = Field(None, description="SKU interno do produto")
    target_stores: Optional[List[str]] = Field(
        default=["Google Shopping", "Mercado Livre", "Magazine Luiza", "Amazon Brasil"],
        description="Lojas ou plataformas prioritárias para cotação"
    )
    cost_price: Optional[float] = Field(None, description="Preço de custo pago pelo lojista para cálculo de margem")
    tax_rate_percent: Optional[float] = Field(6.0, description="Alíquota estimada de imposto (ex: Simples Nacional 6%)")
    platform_fee_percent: Optional[float] = Field(16.0, description="Taxa estimada do canal/marketplace (ex: 16%)")
    max_quotes: int = Field(5, description="Quantidade máxima de cotações estruturadas a coletar")

class ProductQuote(BaseModel):
    """Cotação individual encontrada pelo agente no navegador"""
    store_name: str = Field(..., description="Nome da loja ou marketplace (ex: 'Mercado Livre')")
    product_title: str = Field(..., description="Título exato do anúncio encontrado")
    price: float = Field(..., description="Preço à vista ou parcelado normalizado em BRL")
    original_price: Optional[float] = Field(None, description="Preço de 'de' se houver promoção")
    currency: str = Field("BRL", description="Moeda da cotação")
    availability: str = Field("Em estoque", description="Status de estoque (Disponível, Esgotado, Sob Encomenda)")
    shipping_estimate: Optional[float] = Field(None, description="Valor estimado do frete ou 0 para Frete Grátis")
    product_url: str = Field(..., description="Link público direto do produto")
    seller_rating: Optional[float] = Field(None, description="Avaliação do lojista (0 a 5)")
    condition: str = Field("Novo", description="Condição do produto: Novo ou Recondicionado/Usado")
    snapshot_date: str = Field(default_factory=lambda: datetime.utcnow().isoformat(), description="Data e hora da consulta")

class CompassViabilityResult(BaseModel):
    """Resultado da análise de viabilidade e inteligência de margem do Tambli Compass"""
    product_name: str
    cost_price: Optional[float] = None
    market_min_price: float
    market_avg_price: float
    market_max_price: float
    estimated_taxes: Optional[float] = None
    estimated_fees: Optional[float] = None
    estimated_profit: Optional[float] = None
    margin_percentage: Optional[float] = None
    recommendation: str = Field(..., description="'COMPENSA_COMPRAR' | 'ATENCAO_MARGEM_BAIXA' | 'NAO_COMPENSA'")
    recommendation_label: str = Field(..., description="Texto formatado da recomendação (ex: '✓ COMPENSA COMPRAR')")
    quotes: List[ProductQuote] = []
    insights: List[str] = []

class ResearchJobResponse(BaseModel):
    """Resposta com status do job e dados consolidados"""
    job_id: str
    status: str = Field(..., description="'pending' | 'running' | 'completed' | 'failed'")
    product_name: str
    created_at: str
    completed_at: Optional[str] = None
    data: Optional[CompassViabilityResult] = None
    error_message: Optional[str] = None
