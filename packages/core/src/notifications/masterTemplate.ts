/**
 * ==========================================================================
 * TAMBLI — TEMPLATE MESTRE OFICIAL DE E-MAILS (SINGLE SOURCE OF TRUTH - SSOT)
 * ==========================================================================
 * Baseado 1:1 no HTML aprovado `tambli-email-v2.html`.
 * REGRA PERMANENTE: Nenhum módulo pode criar layout próprio ou sobrescrever
 * cores, fonte (Poppins), logo, faixa degradê, cartão ou rodapé externo.
 */

export const TAMBLI_EMAIL_TOKENS = Object.freeze({
  bluePrimary: '#2454E8',
  blueMid: '#3479FF',
  white: '#FFFFFF',
  whiteSoft: '#F0F1F3',
  greenMid: '#B8F66A',
  lime: '#CEFB33',
  limeDot: '#AEF91C',
  black: '#000000',
  grayText: '#555555',
  graySecondary: '#666666',
  outerBg: '#F4F4F4',
  infoCardBg: '#FBFBFD',
  border: '#EBEBED',
  fontFamily: "'Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
  gradientBar: 'linear-gradient(90deg,#2454e8 0%,#3479ff 22%,#ffffff 50%,#b8f66a 77%,#cefb33 100%)',
  gradientText: 'linear-gradient(90deg,#2454e8 0%,#3479ff 22%,#f0f1f3 50%,#b8f66a 77%,#cefb33 100%)',
})

export const TAMBLI_COMPANY_INFO = Object.freeze({
  brand: 'TAMBLI',
  legalShort: 'TAMBLI • Comércio LTDA',
  legalFull: 'TAMBLI COMÉRCIO LTDA.',
  cnpj: '38.068.360/0001-06',
  storeUrl: 'https://tambli.com.br',
  supportEmail: 'contato@tambli.com.br',
})

export function escapeHtml(input: unknown): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface TambliMasterEmailParams {
  documentTitle?: string
  previewText?: string
  statusBadge?: string
  categoryLabel: string
  titlePrefix: string
  titleHighlight: string
  subtitle: string
  infoMain?: string
  infoSub?: string
  infoLines?: Array<{ label: string; value: string }>
  rawInfoHtml?: string
  ctaLabel?: string
  ctaUrl?: string
  year?: number
}

export function renderTambliEmailLogo(): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td align="center" style="vertical-align:middle;padding:0;"><svg width="178" height="46" role="img" aria-label="Tambli" style="display:block;margin:0 auto;" id="Camada_2" data-name="Camada 2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 773.69 199.46"><g id="Camada_1-2" data-name="Camada 1"><g><path fill="#2454e8" d="M336.63,107.09c-3.69-6.91-11.6-9.23-18.98-6.49-6.3,2.33-12.13,8.48-13.44,15.88l-12.94,72.64c-.35,1.98-.9,3.48-2.16,4.93l-42.47.03-2.33-1.15c-.64-.32-.32-2.12-.14-3.13l17.61-97.07,4.58-26.8c.54-3.14,2.11-4.49,5.31-4.49l35.51.02c1.85,0,3.19,1.7,3.05,3.45l-.75,9.62c5.86-5.43,10.37-10.16,17.53-13.05,12.24-4.95,25.89-2.99,37.17,3.96,5.78,3.56,10.14,8.45,14.7,13.71,4.54-4.46,8.53-8.78,13.4-12.09,23.76-16.16,57.22-7.91,70.48,17.63,4.93,9.5,6.02,20.53,4.18,31.27l-5.94,34.65c-.63,3.69.34,6.7,2.74,8.84s6.23,2.24,9.24.33c3.6-2.28,6.18-6.03,6.94-10.51l16.82-99.18,7.04-43.1c.4-2.42,2.14-3.64,4.6-3.59l15.25.3,25.72.21-4.92,29.66-6.57,40.79c24.17-23.16,62.47-20.3,81.87,6.96,8.17,11.48,11.36,25.5,10.81,39.4l-.23,5.84c-2.14,20.29-10.28,39.67-25.48,53.36-11.51,10.36-25.53,15.61-40.56,17.71l-6.66.39c-16.48.97-37.19-7.04-46.44-20.95-15.82,19.66-43.35,26.96-66.54,19.56-19.52-6.23-32.59-24.47-29.23-44.8l5.39-32.62c.94-5.71-1.18-12.38-5.5-15.99-7.06-5.9-17.14-4.26-23.2,2.34-3,3.27-5.19,7.45-5.99,12l-13.4,76.25-42.04-.05c-1.19,0-3.36-.83-3.91-1.69s.02-2.76.28-4.25l11.3-64.42c.97-5.5,1.19-10.93-1.68-16.31ZM582.02,114.56c-2.1-8.44-7.55-13.9-16.03-15.51-18.99-3.6-36.87,11.73-38.56,32.2-.57,6.88.64,14.01,5.32,19.15,8.13,8.93,20.97,9.99,31.43,4.62,14.38-7.38,21.82-24.5,17.84-40.47Z"/><path fill="#2454e8" d="M226.92,193.9l-40.85.23c-.63,0-2.2-.59-2.51-1.11s-.49-1.98-.43-2.69l.74-10.18c-8.24,7.8-16.67,14.12-27.79,16.08-22.16,3.9-44.04-6.17-55.12-25.93-13.13-23.41-8.41-58.75,6.6-80.95,12.41-18.36,31.57-29.07,53.13-30.93h7.65c13.31,1.34,25.09,6.39,32.79,17.77l2.06-9.75c.29-1.35,1.45-4.37,3.1-4.36l40.33.08c1.5,0,3.23,1.18,2.91,3.03l-22.61,128.71ZM164.24,156.53c22.6-1.97,35.57-30.5,26.28-48.38-4.84-9.31-18.35-12.6-30.27-8.19-15.62,5.79-24.68,22.95-21.41,39.41,1.78,8.96,8.88,17.25,18.11,17.2l7.29-.04Z"/><path fill="#2454e8" d="M83.51,190.02c-27.31,12.93-68.35,10.84-75.53-20.3-1.71-7.42-2.16-15.35-.8-23.09l8.7-49.43-13.36-.05c-1.34,0-2.74-2.1-2.5-3.58l4.84-29.77c.15-.94,1.76-2.66,2.66-2.66l14.81-.04,4.74-27.61c.55-3.18,2.24-5.6,5.49-6.26l36.81-7.48c.86-.17,2.46-.15,2.98.33s.92,1.91,1.17,2.99l-6.79,38.08,30.91.3-5.46,31.89c-.37,2.17-2.49,3.67-4.62,3.67l-26.25.07-8.33,47.78c-1.1,6.32,3.56,13.44,9.65,12.91l6.9-.6,9.97-2.14,6.63,31.84c-.13.74-1.5,2.59-2.63,3.12Z"/><path fill="#2454e8" d="M674.7,194.12l-41.19-.22c-1.8-.07-3.16-1.73-2.82-3.66l12.44-72.31,18.53-110.03c-.41-2.8,1.73-4.61,4.24-4.56l43.4.8-16.28,97.26-15.45,90.17c-.16.94-1.97,2.32-2.86,2.56Z"/><path fill="#2454e8" d="M739.68,194.11l-44.34-.38,22.84-131.67,46.38.38-22.1,129.35c-.25.7-1.96,2.34-2.78,2.33Z"/><path fill="#aef91c" d="M758.29,48.86c-12.34,6.2-27.53,2.02-33.73-9.96-4.63-8.94-3.49-18.85,2.22-26.96,9.04-12.82,28.28-16.39,39.9-5.39,5.33,5.05,7.36,12.02,6.96,19.83-.5,9.66-6.25,17.91-15.35,22.48Z"/></g></g></svg></td></tr></table>`
}

export function renderTambliEmailShell(bodyInnerHtml: string, documentTitle = 'Tambli', previewText = '', year = new Date().getFullYear()): string {
  const safeTitle = escapeHtml(documentTitle)
  const safePreview = escapeHtml(previewText)
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} • Tambli</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:${TAMBLI_EMAIL_TOKENS.outerBg};font-family:${TAMBLI_EMAIL_TOKENS.fontFamily};">
  ${safePreview ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${safePreview}&nbsp;</div>` : ''}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${TAMBLI_EMAIL_TOKENS.outerBg};padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.12);">
          <tr>
            <td bgcolor="${TAMBLI_EMAIL_TOKENS.white}" style="background-color:${TAMBLI_EMAIL_TOKENS.white};padding:46px 32px 50px;text-align:center;border-radius:12px 12px 0 0;">
              ${renderTambliEmailLogo()}
            </td>
          </tr>
          <tr>
            <td bgcolor="${TAMBLI_EMAIL_TOKENS.white}" style="background-color:${TAMBLI_EMAIL_TOKENS.white};padding:0;line-height:0;font-size:0;">
              <svg width="600" height="44" viewBox="0 0 600 44" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;max-width:600px;height:auto;">
                <defs>
                  <linearGradient id="tambliWave" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#2454e8"/>
                    <stop offset="22%" stop-color="#3479ff"/>
                    <stop offset="50%" stop-color="#ffffff"/>
                    <stop offset="77%" stop-color="#b8f66a"/>
                    <stop offset="100%" stop-color="#cefb33"/>
                  </linearGradient>
                </defs>
                <path d="M0,32 C85,29 145,34 190,30 C215,28 228,10 256,10 C282,10 291,31 300,31 C309,31 318,10 344,10 C372,10 385,28 410,30 C455,34 515,29 600,32" fill="none" stroke="url(#tambliWave)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </td>
          </tr>
          <tr>
            <td style="background:${TAMBLI_EMAIL_TOKENS.white};border-radius:0 0 12px 12px;padding:60px 44px 56px;color:${TAMBLI_EMAIL_TOKENS.black};text-align:center;font-family:'Poppins',Arial,sans-serif;">
              ${bodyInnerHtml}
            </td>
          </tr>
        </table>
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:transparent;">
          <tr>
            <td style="background:transparent;padding:52px 32px 56px;text-align:center;font-family:'Poppins',Arial,sans-serif;">
              <p style="margin:0 0 10px;font-size:13px;color:${TAMBLI_EMAIL_TOKENS.grayText};line-height:1.6;font-style:italic;font-weight:600;">
                ${TAMBLI_COMPANY_INFO.legalShort}
              </p>
              <p style="margin:0 0 8px;font-size:12px;color:${TAMBLI_EMAIL_TOKENS.graySecondary};line-height:1.6;">
                © ${year} — <a href="${TAMBLI_COMPANY_INFO.storeUrl}" style="color:${TAMBLI_EMAIL_TOKENS.grayText};text-decoration:underline;">Tambli</a> · Todos os direitos reservados.
              </p>
              <p style="margin:0 0 4px;font-size:11px;color:${TAMBLI_EMAIL_TOKENS.graySecondary};line-height:1.6;">
                ${TAMBLI_COMPANY_INFO.legalFull} · CNPJ ${TAMBLI_COMPANY_INFO.cnpj}
              </p>
              <p style="margin:0;font-size:11px;color:${TAMBLI_EMAIL_TOKENS.graySecondary};line-height:1.6;">
                <a href="${TAMBLI_COMPANY_INFO.storeUrl}" style="color:${TAMBLI_EMAIL_TOKENS.grayText};text-decoration:underline;">Visite nossa loja</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function renderTambliMasterEmail(params: TambliMasterEmailParams): string {
  const statusHtml = params.statusBadge
    ? `<span style="display:inline-block;background:${TAMBLI_EMAIL_TOKENS.lime};color:${TAMBLI_EMAIL_TOKENS.black};font-size:11px;font-weight:600;letter-spacing:0.04em;padding:3px 8px;border-radius:6px;line-height:1;">${escapeHtml(params.statusBadge)}</span>`
    : ''

  const infoLinesHtml =
    params.infoLines && params.infoLines.length > 0
      ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:${params.infoMain ? '18px' : '0'};text-align:left;">${params.infoLines
          .map(
            l =>
              `<tr><td style="padding:6px 0;font-size:13px;color:${TAMBLI_EMAIL_TOKENS.graySecondary};border-bottom:1px solid ${TAMBLI_EMAIL_TOKENS.border};">${escapeHtml(l.label)}</td><td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:${TAMBLI_EMAIL_TOKENS.black};border-bottom:1px solid ${TAMBLI_EMAIL_TOKENS.border};">${escapeHtml(l.value)}</td></tr>`
          )
          .join('')}</table>`
      : ''

  const hasInfoCard = Boolean(params.infoMain || params.infoSub || infoLinesHtml || params.rawInfoHtml)
  const infoCardHtml = hasInfoCard
    ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${TAMBLI_EMAIL_TOKENS.infoCardBg};border:1px solid ${TAMBLI_EMAIL_TOKENS.border};border-radius:24px;margin:0 auto 44px;max-width:480px;">
        <tr>
          <td style="padding:38px 24px;text-align:center;font-family:'Poppins',Arial,sans-serif;">
            ${params.infoMain ? `<div style="font-family:'Poppins',Arial,sans-serif;font-size:40px;font-weight:600;color:${TAMBLI_EMAIL_TOKENS.bluePrimary};line-height:1.1;letter-spacing:-0.04em;">${escapeHtml(params.infoMain)}</div>` : ''}
            ${params.infoSub ? `<div style="margin-top:14px;font-family:'Poppins',Arial,sans-serif;font-size:14px;color:${TAMBLI_EMAIL_TOKENS.grayText};font-weight:600;">${escapeHtml(params.infoSub)}</div>` : ''}
            ${infoLinesHtml}
            ${params.rawInfoHtml || ''}
          </td>
        </tr>
      </table>`
    : ''

  const ctaHtml =
    params.ctaLabel && params.ctaUrl
      ? `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0;">
          <tr>
            <td align="center">
              <a href="${escapeHtml(params.ctaUrl)}" style="display:inline-block;background:${TAMBLI_EMAIL_TOKENS.bluePrimary};color:${TAMBLI_EMAIL_TOKENS.white}!important;text-decoration:none;font-family:'Poppins',Arial,sans-serif;font-weight:500;font-size:15px;padding:14px 36px;border-radius:10px;">
                ${escapeHtml(params.ctaLabel)} &rarr;
              </a>
            </td>
          </tr>
        </table>`
      : ''

  const body = `
    <div style="margin-bottom:30px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:'Poppins',Arial,sans-serif;">
      <span style="font-size:13px;font-weight:600;color:${TAMBLI_EMAIL_TOKENS.black};letter-spacing:0.04em;">TAMBLI</span>
      ${statusHtml}
      <span style="font-size:13px;font-weight:400;color:${TAMBLI_EMAIL_TOKENS.grayText};margin-left:4px;">• ${escapeHtml(params.categoryLabel)}</span>
    </div>
    <h1 style="margin:6px auto 26px;font-family:'Poppins',Arial,sans-serif;font-size:38px;font-weight:500;color:${TAMBLI_EMAIL_TOKENS.black};letter-spacing:-0.04em;line-height:1.15;max-width:460px;text-wrap:balance;">
      ${escapeHtml(params.titlePrefix).replace(/\n/g, '<br>')} <span style="color:${TAMBLI_EMAIL_TOKENS.bluePrimary};background-image:${TAMBLI_EMAIL_TOKENS.gradientText};-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;display:inline-block;">${escapeHtml(params.titleHighlight)}</span>
    </h1>
    <p style="margin:0 auto 44px;font-family:'Poppins',Arial,sans-serif;font-size:16px;color:${TAMBLI_EMAIL_TOKENS.grayText};line-height:1.55;max-width:340px;font-weight:400;text-wrap:balance;">
      ${escapeHtml(params.subtitle)}
    </p>
    ${infoCardHtml}
    ${ctaHtml}
  `

  return renderTambliEmailShell(body, params.documentTitle || params.categoryLabel, params.previewText || params.subtitle, params.year)
}

export interface TambliEmailTypeDefinition {
  id: string
  group: 'conta' | 'pedido' | 'logistica' | 'pos_venda' | 'marketing' | 'sistema'
  name: string
  subject: string
  statusBadge?: string
  categoryLabel: string
  titlePrefix: string
  titleHighlight: string
  subtitle: string
  infoMain?: string
  infoSub?: string
  ctaLabel?: string
  ctaUrl?: string
}

export const TAMBLI_EMAIL_REGISTRY: TambliEmailTypeDefinition[] = [
  // 1. Conta & Segurança (5)
  { id: 'boas_vindas', group: 'conta', name: 'Boas-vindas', subject: 'Bem-vindo à Tambli!', statusBadge: 'NOVO', categoryLabel: 'BOAS-VINDAS', titlePrefix: 'Sua conta Tambli está', titleHighlight: 'pronta.', subtitle: 'Olá, {{NOME_CLIENTE}}. Sua conta já está ativa na Tambli.', ctaLabel: 'Explorar a loja', ctaUrl: 'https://tambli.com.br' },
  { id: 'confirmacao_cadastro', group: 'conta', name: 'Confirmação de cadastro', subject: 'Confirme seu cadastro • Tambli', statusBadge: 'CADASTRO', categoryLabel: 'CONFIRMAÇÃO DE CADASTRO', titlePrefix: 'Confirme seu cadastro na', titleHighlight: 'Tambli.', subtitle: 'Olá, {{NOME_CLIENTE}}. Ative sua conta no botão abaixo.', ctaLabel: 'Confirmar cadastro', ctaUrl: '{{CONFIRM_URL}}' },
  { id: 'verificacao_email', group: 'conta', name: 'Verificação de e-mail', subject: 'Verifique seu e-mail • Tambli', statusBadge: 'VERIFICAÇÃO', categoryLabel: 'VERIFICAÇÃO DE E-MAIL', titlePrefix: 'Verifique seu endereço de', titleHighlight: 'e-mail.', subtitle: 'Olá, {{NOME_CLIENTE}}. Confirme seu e-mail para proteger sua conta.', ctaLabel: 'Verificar e-mail', ctaUrl: '{{VERIFY_URL}}' },
  { id: 'recuperacao_senha', group: 'conta', name: 'Recuperação de senha', subject: 'Redefinir senha • Tambli', statusBadge: 'SEGURANÇA', categoryLabel: 'RECUPERAÇÃO DE SENHA', titlePrefix: 'Redefina agora a sua', titleHighlight: 'senha.', subtitle: 'Olá, {{NOME_CLIENTE}}. Crie uma nova senha no link abaixo.', ctaLabel: 'Redefinir minha senha', ctaUrl: '{{RESET_URL}}' },
  { id: 'codigo_seguranca', group: 'conta', name: 'Código de segurança (2FA)', subject: 'Seu código de segurança • Tambli', statusBadge: '2FA', categoryLabel: 'CÓDIGO DE SEGURANÇA', titlePrefix: 'Seu código de acesso', titleHighlight: 'chegou.', subtitle: 'Olá, {{NOME_CLIENTE}}. Use o código abaixo em até 10 minutos.', infoMain: '{{CODIGO_SEGURANCA}}', infoSub: 'Válido por 10 minutos' },

  // 2. Pedido & Pagamento (8)
  { id: 'pedido_recebido', group: 'pedido', name: 'Pedido recebido', subject: 'Pedido #{{NUMERO_PEDIDO}} recebido • Tambli', statusBadge: 'RECEBIDO', categoryLabel: 'PEDIDO RECEBIDO', titlePrefix: 'Recebemos o seu', titleHighlight: 'pedido.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pedido #{{NUMERO_PEDIDO}} registrado com sucesso.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Aguardando pagamento', ctaLabel: 'Acompanhar pedido', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'confirmacao_pedido', group: 'pedido', name: 'Confirmação de pedido', subject: 'Pedido #{{NUMERO_PEDIDO}} confirmado • Tambli', statusBadge: 'CONFIRMADO', categoryLabel: 'CONFIRMAÇÃO DE PEDIDO', titlePrefix: 'Seu pedido foi', titleHighlight: 'confirmado.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pedido #{{NUMERO_PEDIDO}} em preparação.', infoMain: '{{VALOR_TOTAL}}', infoSub: '✓ Pedido confirmado', ctaLabel: 'Ver pedido', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'pagamento_aprovado', group: 'pedido', name: 'Pagamento aprovado', subject: 'Pagamento aprovado — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'PAGO', categoryLabel: 'CONFIRMAÇÃO DE PAGAMENTO', titlePrefix: 'O pagamento do seu pedido foi', titleHighlight: 'confirmado.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pagamento do pedido #{{NUMERO_PEDIDO}} confirmado.', infoMain: '{{VALOR_TOTAL}}', infoSub: '✓ Pagamento confirmado', ctaLabel: 'Acompanhar meu pedido', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'pagamento_pendente', group: 'pedido', name: 'Pagamento pendente', subject: 'Pagamento pendente — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'PENDENTE', categoryLabel: 'PAGAMENTO PENDENTE', titlePrefix: 'Seu pagamento ainda está', titleHighlight: 'pendente.', subtitle: 'Olá, {{NOME_CLIENTE}}. Finalize o pagamento do pedido #{{NUMERO_PEDIDO}}.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Aguardando pagamento', ctaLabel: 'Concluir pagamento', ctaUrl: '{{PAGAMENTO_URL}}' },
  { id: 'pagamento_recusado', group: 'pedido', name: 'Pagamento recusado', subject: 'Pagamento não aprovado — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'RECUSADO', categoryLabel: 'PAGAMENTO RECUSADO', titlePrefix: 'Não aprovamos o seu', titleHighlight: 'pagamento.', subtitle: 'Olá, {{NOME_CLIENTE}}. Tente novamente no pedido #{{NUMERO_PEDIDO}}.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Pagamento não autorizado', ctaLabel: 'Tentar novamente', ctaUrl: '{{PAGAMENTO_URL}}' },
  { id: 'cobranca_pix', group: 'pedido', name: 'Cobrança via Pix', subject: 'Seu código Pix — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'PIX', categoryLabel: 'COBRANÇA VIA PIX', titlePrefix: 'Pague seu pedido com', titleHighlight: 'Pix.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pix disponível para o pedido #{{NUMERO_PEDIDO}}.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Aprovação imediata', ctaLabel: 'Abrir QR Code Pix', ctaUrl: '{{PAGAMENTO_URL}}' },
  { id: 'cobranca_boleto', group: 'pedido', name: 'Cobrança via boleto', subject: 'Seu boleto — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'BOLETO', categoryLabel: 'COBRANÇA VIA BOLETO', titlePrefix: 'Seu boleto está', titleHighlight: 'pronto.', subtitle: 'Olá, {{NOME_CLIENTE}}. Boleto do pedido #{{NUMERO_PEDIDO}} vence em {{DATA_VENCIMENTO}}.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Compensação em até 2 dias úteis', ctaLabel: 'Visualizar boleto', ctaUrl: '{{BOLETO_URL}}' },
  { id: 'emissao_nfe', group: 'pedido', name: 'Emissão de nota fiscal (NF-e)', subject: 'Nota Fiscal emitida — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'NF-E', categoryLabel: 'NOTA FISCAL EMITIDA', titlePrefix: 'Sua nota fiscal foi', titleHighlight: 'emitida.', subtitle: 'Olá, {{NOME_CLIENTE}}. NF-e do pedido #{{NUMERO_PEDIDO}} autorizada.', infoMain: 'NF-e #{{NUMERO_NFE}}', infoSub: 'DANFE e XML disponíveis', ctaLabel: 'Baixar Nota Fiscal', ctaUrl: '{{DANFE_URL}}' },

  // 3. Logística & Entrega (5)
  { id: 'pedido_separacao', group: 'logistica', name: 'Pedido em separação', subject: 'Separando seu pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'SEPARAÇÃO', categoryLabel: 'PEDIDO EM SEPARAÇÃO', titlePrefix: 'Seu pedido está sendo', titleHighlight: 'preparado.', subtitle: 'Olá, {{NOME_CLIENTE}}. Estamos separando o pedido #{{NUMERO_PEDIDO}}.', ctaLabel: 'Acompanhar pedido', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'pedido_enviado', group: 'logistica', name: 'Pedido enviado', subject: 'Pedido #{{NUMERO_PEDIDO}} enviado! • Tambli', statusBadge: 'ENVIADO', categoryLabel: 'PEDIDO ENVIADO', titlePrefix: 'Seu pedido já foi', titleHighlight: 'enviado.', subtitle: 'Olá, {{NOME_CLIENTE}}. O pedido #{{NUMERO_PEDIDO}} saiu para entrega.', infoMain: '{{CODIGO_RASTREIO}}', infoSub: 'Previsão: {{PRAZO_ENTREGA}}', ctaLabel: 'Rastrear entrega', ctaUrl: '{{RASTREIO_URL}}' },
  { id: 'codigo_rastreamento', group: 'logistica', name: 'Código de rastreamento', subject: 'Código de rastreio — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'RASTREIO', categoryLabel: 'CÓDIGO DE RASTREAMENTO', titlePrefix: 'Acompanhe sua entrega em tempo', titleHighlight: 'real.', subtitle: 'Olá, {{NOME_CLIENTE}}. Rastreio do pedido #{{NUMERO_PEDIDO}} liberado.', infoMain: '{{CODIGO_RASTREIO}}', infoSub: 'Transportadora: {{TRANSPORTADORA}}', ctaLabel: 'Rastrear agora', ctaUrl: '{{RASTREIO_URL}}' },
  { id: 'pedido_transporte', group: 'logistica', name: 'Pedido em transporte', subject: 'Pedido #{{NUMERO_PEDIDO}} em rota • Tambli', statusBadge: 'EM ROTA', categoryLabel: 'PEDIDO EM TRANSPORTE', titlePrefix: 'Seu pedido está a', titleHighlight: 'caminho.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pedido #{{NUMERO_PEDIDO}} em trânsito.', infoMain: '{{PRAZO_ENTREGA}}', infoSub: 'Código: {{CODIGO_RASTREIO}}', ctaLabel: 'Ver rastreamento', ctaUrl: '{{RASTREIO_URL}}' },
  { id: 'pedido_entregue', group: 'logistica', name: 'Pedido entregue', subject: 'Pedido #{{NUMERO_PEDIDO}} entregue! • Tambli', statusBadge: 'ENTREGUE', categoryLabel: 'PEDIDO ENTREGUE', titlePrefix: 'Seu pedido foi', titleHighlight: 'entregue.', subtitle: 'Olá, {{NOME_CLIENTE}}. Entrega do pedido #{{NUMERO_PEDIDO}} concluída.', ctaLabel: 'Avaliar compra', ctaUrl: '{{PEDIDO_URL}}' },

  // 4. Pós-venda & Cancelamento (4)
  { id: 'cancelamento_pedido', group: 'pos_venda', name: 'Cancelamento de pedido', subject: 'Pedido #{{NUMERO_PEDIDO}} cancelado • Tambli', statusBadge: 'CANCELADO', categoryLabel: 'CANCELAMENTO DE PEDIDO', titlePrefix: 'Seu pedido foi', titleHighlight: 'cancelado.', subtitle: 'Olá, {{NOME_CLIENTE}}. Pedido #{{NUMERO_PEDIDO}} cancelado com sucesso.', ctaLabel: 'Voltar para a loja', ctaUrl: 'https://tambli.com.br' },
  { id: 'solicitacao_troca', group: 'pos_venda', name: 'Solicitação de troca', subject: 'Solicitação de troca — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'TROCA', categoryLabel: 'SOLICITAÇÃO DE TROCA', titlePrefix: 'Recebemos seu pedido de', titleHighlight: 'troca.', subtitle: 'Olá, {{NOME_CLIENTE}}. Troca do pedido #{{NUMERO_PEDIDO}} em análise.', ctaLabel: 'Acompanhar troca', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'solicitacao_devolucao', group: 'pos_venda', name: 'Solicitação de devolução', subject: 'Devolução registrada — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'DEVOLUÇÃO', categoryLabel: 'SOLICITAÇÃO DE DEVOLUÇÃO', titlePrefix: 'Sua devolução foi', titleHighlight: 'registrada.', subtitle: 'Olá, {{NOME_CLIENTE}}. Confira as instruções do pedido #{{NUMERO_PEDIDO}}.', ctaLabel: 'Ver instruções', ctaUrl: '{{PEDIDO_URL}}' },
  { id: 'confirmacao_reembolso', group: 'pos_venda', name: 'Confirmação de reembolso', subject: 'Reembolso processado — Pedido #{{NUMERO_PEDIDO}} • Tambli', statusBadge: 'REEMBOLSADO', categoryLabel: 'CONFIRMAÇÃO DE REEMBOLSO', titlePrefix: 'Seu reembolso foi', titleHighlight: 'processado.', subtitle: 'Olá, {{NOME_CLIENTE}}. Estorno do pedido #{{NUMERO_PEDIDO}} concluído.', infoMain: '{{VALOR_TOTAL}}', infoSub: '✓ Estorno confirmado', ctaLabel: 'Ver comprovante', ctaUrl: '{{PEDIDO_URL}}' },

  // 5. Marketing & Conversão (4)
  { id: 'carrinho_abandonado', group: 'marketing', name: 'Carrinho abandonado', subject: 'Itens esperando na sua sacola • Tambli', statusBadge: 'SACOLA', categoryLabel: 'CARRINHO ABANDONADO', titlePrefix: 'Seus produtos ainda estão', titleHighlight: 'esperando.', subtitle: 'Olá, {{NOME_CLIENTE}}. Conclua sua compra antes que acabe.', infoMain: '{{VALOR_TOTAL}}', infoSub: '5% de desconto no Pix', ctaLabel: 'Finalizar compra', ctaUrl: '{{CARRINHO_URL}}' },
  { id: 'cupom_desconto', group: 'marketing', name: 'Cupom de desconto', subject: 'Cupom exclusivo para você • Tambli', statusBadge: 'CUPOM', categoryLabel: 'CUPOM DE DESCONTO', titlePrefix: 'Um desconto especial para', titleHighlight: 'você.', subtitle: 'Olá, {{NOME_CLIENTE}}. Use o cupom abaixo na sua compra.', infoMain: '{{CODIGO_CUPOM}}', infoSub: 'Por tempo limitado', ctaLabel: 'Usar meu cupom', ctaUrl: 'https://tambli.com.br' },
  { id: 'ofertas_campanhas', group: 'marketing', name: 'Ofertas e campanhas', subject: 'Ofertas especiais • Tambli', statusBadge: 'OFERTA', categoryLabel: 'OFERTAS E CAMPANHAS', titlePrefix: 'Aproveite nossas melhores', titleHighlight: 'ofertas.', subtitle: 'Olá, {{NOME_CLIENTE}}. Descontos selecionados com envio rápido.', ctaLabel: 'Ver ofertas', ctaUrl: 'https://tambli.com.br' },
  { id: 'avise_me_estoque', group: 'marketing', name: 'Produto voltou ao estoque', subject: 'Seu produto voltou ao estoque! • Tambli', statusBadge: 'ESTOQUE', categoryLabel: 'AVISO DE ESTOQUE', titlePrefix: 'O produto que você queria', titleHighlight: 'voltou.', subtitle: 'Olá, {{NOME_CLIENTE}}. {{NOME_PRODUTO}} já está disponível.', ctaLabel: 'Comprar agora', ctaUrl: '{{PRODUTO_URL}}' },

  // 6. Atendimento & Operação Interna (3)
  { id: 'atendimento_cliente', group: 'sistema', name: 'Atendimento ao cliente', subject: 'Nova resposta no seu atendimento • Tambli', statusBadge: 'SUPORTE', categoryLabel: 'ATENDIMENTO AO CLIENTE', titlePrefix: 'Respondemos a sua', titleHighlight: 'mensagem.', subtitle: 'Olá, {{NOME_CLIENTE}}. Sua solicitação recebeu uma nova resposta.', ctaLabel: 'Ver resposta', ctaUrl: '{{CHAMADO_URL}}' },
  { id: 'notificacao_administrativa', group: 'sistema', name: 'Notificação administrativa', subject: 'Alerta operacional • Tambli Hub', statusBadge: 'ADMIN', categoryLabel: 'NOTIFICAÇÃO ADMINISTRATIVA', titlePrefix: 'Nova atualização no seu', titleHighlight: 'painel.', subtitle: 'Olá, {{NOME_ADMIN}}. Há uma ação aguardando revisão no Hub.', ctaLabel: 'Abrir Tambli Hub', ctaUrl: 'https://hub.tambli.com.br' },
  { id: 'notificacao_financeira', group: 'sistema', name: 'Notificação financeira', subject: 'Resumo financeiro • Tambli', statusBadge: 'FINANCEIRO', categoryLabel: 'NOTIFICAÇÃO FINANCEIRA', titlePrefix: 'Resumo financeiro', titleHighlight: 'disponível.', subtitle: 'Olá, {{NOME_ADMIN}}. Confira o consolidado do período.', infoMain: '{{VALOR_TOTAL}}', infoSub: 'Consolidado do período', ctaLabel: 'Abrir Financeiro', ctaUrl: 'https://hub.tambli.com.br/hub/financeiro' },
]
