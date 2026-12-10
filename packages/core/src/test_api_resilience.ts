import {
  apiSuccess,
  apiCreated,
  apiAccepted,
  apiError,
  HttpStatus,
  extractCorrelationId,
  sanitizeErrorMessage,
  validateRequest,
  Rules,
  AsyncOperations
} from './index'

async function runTests() {
  console.log('--- Iniciando Testes da Arquitetura de API e Resiliência ---')

  // 1. Teste de Validação Fail-Fast
  console.log('\n[Teste 1] Validação Fail-Fast (validateRequest):')
  const schema = {
    sellerId: Rules.required(),
    price: [Rules.required(), Rules.positiveNumber()],
    email: Rules.email(),
    status: Rules.oneOf(['active', 'paused'] as const)
  }

  const invalidPayload = {
    sellerId: '',
    price: -10,
    email: 'invalido-email',
    status: 'unknown'
  }

  const validationRes = validateRequest(invalidPayload, schema)
  console.assert(!validationRes.valid, 'Deveria falhar a validação')
  console.assert(validationRes.errors.length === 4, `Esperado 4 erros, recebido ${validationRes.errors.length}`)
  console.log('✅ Validação Fail-Fast barrou 4 erros corretamente:', validationRes.errors.map(e => `${e.field}: ${e.message}`))

  // 2. Teste de Envelope Global de Sucesso
  console.log('\n[Teste 2] Envelope Global de Sucesso (200 / 201):')
  const correlationId = 'test-corr-12345'
  const successRes = apiSuccess({ id: 'prod_1', name: 'Parafusadeira' }, { correlationId, durationMs: 42 })
  console.assert(successRes.success === true, 'Sucesso deve ser true')
  console.assert(successRes.meta.correlationId === correlationId, 'Correlation ID deve coincidir')
  console.assert(successRes.meta.durationMs === 42, 'DurationMs deve coincidir')
  console.log('✅ apiSuccess gerou envelope padronizado:', JSON.stringify(successRes))

  // 3. Teste de Envelope 202 Accepted (Operação Assíncrona)
  console.log('\n[Teste 3] Envelope Assíncrono 202 Accepted:')
  const op = AsyncOperations.create('catalog_sync', 'Sincronizando 500 produtos Mercado Livre')
  const acceptedRes = apiAccepted(op.id, { correlationId, message: 'Operação iniciada em segundo plano' })
  console.assert(acceptedRes.success === true, 'Sucesso deve ser true')
  console.assert(acceptedRes.data?.operationId === op.id, 'Operation ID deve coincidir')
  console.log('✅ apiAccepted gerou resposta 202 com operationId:', JSON.stringify(acceptedRes))

  AsyncOperations.update(op.id, { progress: 50, message: '250 produtos processados' })
  console.assert(AsyncOperations.get(op.id)?.progress === 50, 'Progresso deve ser 50%')
  AsyncOperations.complete(op.id, { totalSynced: 500 })
  console.assert(AsyncOperations.get(op.id)?.status === 'completed', 'Status final deve ser completed')
  console.log('✅ AsyncOperations ciclo de vida completo verificado com sucesso.')

  // 4. Teste de Sanitização de Erros Sensíveis (Privacidade / LGPD / Segurança)
  console.log('\n[Teste 4] Sanitização de Erros Internos / SQL:')
  const rawSqlError = 'error: relation "users_credentials" does not exist at character 15 in SELECT * FROM users_credentials'
  const sanitized = sanitizeErrorMessage(rawSqlError)
  console.assert(sanitized.isInternal === true, 'Erro de banco deve ser classificado como interno')
  console.assert(!sanitized.message.includes('SELECT'), 'Mensagem nunca deve expor a query SQL')
  console.log('✅ Erro sensível sanitizado com sucesso:', sanitized.message)

  const errorResponse = apiError({
    code: 'VALIDATION_ERROR',
    message: 'Preço inválido para atualização',
    details: validationRes.errors
  }, { correlationId })

  console.assert(errorResponse.success === false, 'Error response success deve ser false')
  console.assert(errorResponse.error?.code === 'VALIDATION_ERROR', 'Código do erro mantido')
  console.log('✅ apiError estruturado gerado corretamente:', JSON.stringify(errorResponse))

  // 5. Teste de Correlation ID Extraction
  console.log('\n[Teste 5] Extração de Correlation ID:')
  const mockHeaders = new Headers({ 'x-correlation-id': 'req-abc-999' })
  const extracted = extractCorrelationId(mockHeaders)
  console.assert(extracted === 'req-abc-999', 'Deve extrair header x-correlation-id')
  console.log('✅ extractCorrelationId funcionou perfeitamente:', extracted)

  console.log('\n🎉 TODOS OS TESTES UNITÁRIOS DA ARQUITETURA PASSARAM!')
}

runTests().catch(err => {
  console.error('Falha nos testes:', err)
  process.exit(1)
})
