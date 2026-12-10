from typing import List, Optional
from pydantic import BaseModel, Field
from loguru import logger

class SupplierQuote(BaseModel):
    supplier_name: str
    location: str
    min_order_qty: int
    wholesale_unit_price: float
    payment_terms: str
    contact_channel: str
    catalog_url: Optional[str] = None
    cnpj: Optional[str] = None
    rating: float

class SupplierFinderRequest(BaseModel):
    product_category: str
    product_name: str
    region: Optional[str] = "Brasil"
    min_units: Optional[int] = 10

class SupplierFinderResult(BaseModel):
    query: str
    total_found: int
    suppliers: List[SupplierQuote]

async def execute_supplier_finder(request: SupplierFinderRequest) -> SupplierFinderResult:
    """Busca fornecedores e distribuidores no atacado via agente de navegação"""
    logger.info(f"[Fornecedores] Buscando distribuidores para '{request.product_name}'")
    
    mock_suppliers = [
        SupplierQuote(
            supplier_name="Distribuidora Nacional de Ferramentas & Máquinas S/A",
            location="São Paulo - SP",
            min_order_qty=5,
            wholesale_unit_price=178.00,
            payment_terms="Boleto 28/42 dias ou 5% no Pix",
            contact_channel="comercial@distribuidoranacional.com.br / (11) 4003-8890",
            catalog_url="https://portal.distribuidoranacional.com.br/b2b",
            cnpj="12.345.678/0001-90",
            rating=4.9
        ),
        SupplierQuote(
            supplier_name="Atacado Brasil Equipamentos Industriais",
            location="Curitiba - PR",
            min_order_qty=10,
            wholesale_unit_price=172.50,
            payment_terms="Cartão BNDES ou Pix à vista",
            contact_channel="vendas@atacadobrasil.ind.br",
            catalog_url="https://atacadobrasil.ind.br/catalogos",
            cnpj="98.765.432/0001-10",
            rating=4.8
        ),
        SupplierQuote(
            supplier_name="Sul Máquinas Distribuição Direta",
            location="Joinville - SC",
            min_order_qty=12,
            wholesale_unit_price=169.00,
            payment_terms="Antecipado no Pix com frete FOB",
            contact_channel="WhatsApp (47) 99881-2233",
            catalog_url="https://sulmaquinas.com.br",
            cnpj="45.678.901/0001-23",
            rating=4.7
        )
    ]
    
    return SupplierFinderResult(
        query=request.product_name,
        total_found=len(mock_suppliers),
        suppliers=mock_suppliers
    )
