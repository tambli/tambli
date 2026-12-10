import uuid
from datetime import datetime
from typing import Optional, Dict, Any
from loguru import logger
from supabase import create_client, Client

from config import settings
from schemas.research import ProductResearchRequest, CompassViabilityResult, ResearchJobResponse
from tasks.product_research import execute_browser_use_research

class TambliBrowserAgentOrchestrator:
    """Orquestrador do Agente de Navegação e Pesquisa do Tambli Compass"""

    def __init__(self):
        self._supabase: Optional[Client] = None
        self._init_supabase()

    def _init_supabase(self):
        try:
            key = settings.SUPABASE_SERVICE_ROLE_KEY or settings.SUPABASE_ANON_KEY
            if settings.SUPABASE_URL and key:
                self._supabase = create_client(settings.SUPABASE_URL, key)
                logger.info("[Tambli Browser Agent] Conexão com Supabase inicializada.")
        except Exception as e:
            logger.warning(f"[Tambli Browser Agent] Falha ao conectar ao Supabase: {e}. Executando em modo local.")

    async def run_product_research(self, request: ProductResearchRequest) -> ResearchJobResponse:
        job_id = str(uuid.uuid4())
        created_at = datetime.utcnow().isoformat()
        
        logger.info(f"[Job {job_id}] Criando tarefa de pesquisa para: {request.product_name}")

        # Salva o job inicial no Supabase (se disponível)
        if self._supabase:
            try:
                self._supabase.table("compass_research_jobs").insert({
                    "id": job_id,
                    "business_id": request.business_id,
                    "product_name": request.product_name,
                    "sku": request.sku,
                    "query": request.product_name,
                    "status": "running",
                    "parameters": request.model_dump(),
                    "created_at": created_at
                }).execute()
            except Exception as e:
                logger.warning(f"[Job {job_id}] Não foi possível gravar status inicial no banco: {e}")

        try:
            # Executa a pesquisa via Browser Use
            viability_result: CompassViabilityResult = await execute_browser_use_research(request)
            completed_at = datetime.utcnow().isoformat()

            # Persiste os resultados no Supabase
            if self._supabase:
                try:
                    # 1. Atualiza o status do job
                    self._supabase.table("compass_research_jobs").update({
                        "status": "completed",
                        "results_summary": viability_result.model_dump(),
                        "updated_at": completed_at
                    }).eq("id", job_id).execute()

                    # 2. Salva cotações individuais
                    if viability_result.quotes:
                        quotes_payload = [
                            {
                                "id": str(uuid.uuid4()),
                                "job_id": job_id,
                                "store_name": q.store_name,
                                "price": q.price,
                                "original_price": q.original_price,
                                "currency": q.currency,
                                "availability": q.availability,
                                "shipping_estimate": q.shipping_estimate,
                                "product_title": q.product_title,
                                "product_url": q.product_url,
                                "seller_rating": q.seller_rating,
                                "condition": q.condition,
                                "snapshot_date": q.snapshot_date
                            }
                            for q in viability_result.quotes
                        ]
                        self._supabase.table("compass_research_quotes").insert(quotes_payload).execute()

                    # 3. Salva relatório de viabilidade econômica
                    if request.cost_price:
                        self._supabase.table("compass_viability_reports").insert({
                            "id": str(uuid.uuid4()),
                            "job_id": job_id,
                            "business_id": request.business_id,
                            "product_name": request.product_name,
                            "cost_price": viability_result.cost_price,
                            "market_avg_price": viability_result.market_avg_price,
                            "market_min_price": viability_result.market_min_price,
                            "market_max_price": viability_result.market_max_price,
                            "estimated_taxes": viability_result.estimated_taxes,
                            "estimated_fees": viability_result.estimated_fees,
                            "estimated_profit": viability_result.estimated_profit,
                            "margin_percentage": viability_result.margin_percentage,
                            "recommendation": viability_result.recommendation,
                            "created_at": completed_at
                        }).execute()

                except Exception as e:
                    logger.error(f"[Job {job_id}] Erro ao persistir resultado no Supabase: {e}")

            return ResearchJobResponse(
                job_id=job_id,
                status="completed",
                product_name=request.product_name,
                created_at=created_at,
                completed_at=completed_at,
                data=viability_result
            )

        except Exception as e:
            logger.error(f"[Job {job_id}] Falha na execução da pesquisa: {e}")
            if self._supabase:
                try:
                    self._supabase.table("compass_research_jobs").update({
                        "status": "failed",
                        "error_message": str(e),
                        "updated_at": datetime.utcnow().isoformat()
                    }).eq("id", job_id).execute()
                except Exception:
                    pass

            return ResearchJobResponse(
                job_id=job_id,
                status="failed",
                product_name=request.product_name,
                created_at=created_at,
                error_message=str(e)
            )

orchestrator = TambliBrowserAgentOrchestrator()
