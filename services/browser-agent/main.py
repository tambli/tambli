from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from config import settings
from schemas.research import (
    ProductResearchRequest,
    ResearchJobResponse,
    CompassViabilityResult
)
from tasks.competitor_radar import CompetitorRadarRequest, CompetitorComparison, execute_competitor_radar
from tasks.supplier_finder import SupplierFinderRequest, SupplierFinderResult, execute_supplier_finder
from agent import orchestrator

app = FastAPI(
    title="Tambli Browser Agent API",
    description="Microserviço autônomo para pesquisa de mercado, concorrentes e viabilidade econômica para o Tambli Compass",
    version="1.0.0"
)

# CORS deve ser restringido por ambiente antes de expor este microserviço.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health():
    return {
        "status": "healthy",
        "service": "tambli-browser-agent",
        "version": "1.0.0",
        "headless": settings.HEADLESS,
        "environment": settings.ENVIRONMENT
    }

@app.post("/api/agents/research-product", response_model=ResearchJobResponse)
async def research_product(request: ProductResearchRequest):
    """
    Pesquisa um produto em múltiplos marketplaces e calcula a viabilidade econômica do Compass:
    - Preços no Mercado Livre, Magalu, Amazon, Google Shopping
    - Médias, menor preço e maior preço
    - Margem líquida estimada, taxas e recomendação ('COMPENSA COMPRAR')
    """
    logger.info(f"[API] Recebida solicitação de pesquisa para: {request.product_name}")
    try:
        result = await orchestrator.run_product_research(request)
        return result
    except Exception as e:
        logger.error(f"[API] Erro ao pesquisar produto: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/agents/competitor-radar", response_model=CompetitorComparison)
async def competitor_radar(request: CompetitorRadarRequest):
    """
    Rastreia concorrentes diretos para identificar posicionamento de preço e oportunidade de precificação
    """
    try:
        return await execute_competitor_radar(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/agents/suppliers", response_model=SupplierFinderResult)
async def find_suppliers(request: SupplierFinderRequest):
    """
    Busca fornecedores, distribuidores atacadistas e cotações B2B
    """
    try:
        return await execute_supplier_finder(request)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
