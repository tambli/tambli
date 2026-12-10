import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Editable, useWidgetEdit } from './page-widgets/PageWidgets'
import './CasasBahiaFooter.css'

export default function TambliFooter() {
  const [isExpanded, setIsExpanded] = useState(false)
  const footerEdit = useWidgetEdit('chrome:footer', 'chrome:footer')

  const footerContent = (footerEdit?.content || {}) as Record<string, any>
  const whatsapp = String(footerContent.whatsapp || '11920505472')
  const whatsappClean = whatsapp.replace(/\D/g, '')

  if (footerEdit?.hidden) return null

  return (
    <Editable
      as="footer"
      widgetType="footer"
      widgetId="chrome:footer"
      globalKey="chrome:footer"
      label="Rodapé Oficial Tambli"
      editorKind="container"
      renderContent={false}
      className="mgl-footer-root"
      data-qa="footer"
    >
      {/* ── BOTÃO DE ABA SUPERIOR CENTRALIZADO (EXPANDIR / RECOLHER) ── */}
      <div className="mgl-footer-toggle-wrap">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Menos informações' : 'Mais informações'}
          className="mgl-footer-toggle-btn"
          data-testid="footer-expandable-extra-content-button"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <span>{isExpanded ? 'Menos Informações' : 'Mais Informações'}</span>
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`mgl-chevron-icon ${isExpanded ? 'rotated' : ''}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {/* ── SEÇÃO EXPANSÍVEL: 4 COLUNAS DE LINKS + CERTIFICADOS ── */}
      {isExpanded && (
        <div className="mgl-footer-expanded-panel">
          <div className="mgl-footer-container">
            <div className="mgl-footer-grid">
              {/* Coluna 1: Tambli */}
              <div className="mgl-footer-col">
                <h4 className="mgl-footer-col-title">Tambli</h4>
                <ul className="mgl-footer-col-list">
                  <li><Link to="/news/sobre-nos">Quem somos</Link></li>
                  <li><Link to="/conta/lojas-fisicas">Nossas lojas</Link></li>
                  <li><Link to="/news/sobre-nos#colaboradores">Trabalhe conosco</Link></li>
                  <li><Link to="/conta">Programa Ouro &amp; VIP</Link></li>
                  <li><Link to="/noticias">Assessoria de imprensa</Link></li>
                  <li><Link to="/produtos">Catálogo para e-commerce</Link></li>
                </ul>
              </div>

              {/* Coluna 2: Para sua empresa */}
              <div className="mgl-footer-col">
                <h4 className="mgl-footer-col-title">Para sua empresa</h4>
                <ul className="mgl-footer-col-list">
                  <li><Link to="/produtos">Compre online aqui</Link></li>
                  <li><Link to="/news/nosso-ecossistema">Nossas soluções</Link></li>
                  <li><Link to="/contato">Vendas corporativas</Link></li>
                  <li><Link to="/conta">Incentivo e fidelidade</Link></li>
                  <li><Link to="/conta">Programas de benefício</Link></li>
                  <li><Link to="/contato">Televendas corporativas</Link></li>
                </ul>
              </div>

              {/* Coluna 3: Atendimento */}
              <div className="mgl-footer-col">
                <h4 className="mgl-footer-col-title">Atendimento</h4>
                <ul className="mgl-footer-col-list">
                  <li><Link to="/ajuda/atendimento">Atendimento ao cliente</Link></li>
                  <li><Link to="/ajuda/termo-compra-venda">Termo de compra e venda</Link></li>
                  <li><Link to="/ajuda/direito-arrependimento">Arrependimento ou desistência</Link></li>
                  <li><Link to="/ajuda/devolucoes">Trocas e devoluções</Link></li>
                  <li><Link to="/ajuda/assistencia-tecnica">Assistência técnica de fábrica</Link></li>
                  <li><Link to="/ajuda/politica-privacidade">Política de privacidade</Link></li>
                  <li><Link to="/ajuda/regulamentos">Regulamentos</Link></li>
                </ul>
              </div>

              {/* Coluna 4: Seja nosso parceiro */}
              <div className="mgl-footer-col">
                <h4 className="mgl-footer-col-title">Seja nosso parceiro</h4>
                <ul className="mgl-footer-col-list">
                  <li><Link to="/contato">Venda seus produtos</Link></li>
                  <li><Link to="/contato">Seja revendedor Tambli</Link></li>
                  <li><Link to="/news/sobre-nos">Proteção de marcas</Link></li>
                  <li><Link to="/login">Portal do parceiro</Link></li>
                </ul>
              </div>

              {/* Coluna 5: Certificados e Segurança */}
              <div className="mgl-footer-col mgl-footer-badges-col">
                <div className="mgl-cert-card">
                <p className="mgl-cert-title">Segurança</p>
                <div className="mgl-cert-seals">
                  <img
                    src="/icons/selos/google-rating.webp"
                    alt="Google Rating"
                    className="mgl-cert-seal-img"
                  />
                  <img
                    src="/icons/selos/reclame-aqui.webp"
                    alt="Verificada por Reclame AQUI"
                    className="mgl-cert-seal-img"
                  />
                  <img
                    src="/icons/selos/site-protegido.webp"
                    alt="Compra Segura — Site Protegido SSL"
                    className="mgl-cert-seal-img"
                  />
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BARRA FIXA PRINCIPAL DO RODAPÉ (1:1 MAGALU) ── */}
      <div className="mgl-footer-main" data-testid="footer-container">
        <div className="mgl-footer-container">
          {/* Navegação Horizontal */}
          <nav className="mgl-footer-nav" data-testid="footer-nav">
            <Link to="/blog">Blog da Tambli</Link>
            <Link to="/conta/lojas-fisicas">Nossas lojas</Link>
            <a
              href={`https://api.whatsapp.com/send?phone=${whatsappClean.startsWith('55') ? whatsappClean : `55${whatsappClean}`}&text=Ol%C3%A1%2C%20vim%20pelo%20site%20da%20Tambli`}
              target="_blank"
              rel="noopener noreferrer"
            >
              WhatsApp
            </a>
            <Link to="/legal/regulamento">Regulamento</Link>
            <Link to="/legal/acessibilidade">Acessibilidade</Link>
            <Link to="/legal/seguranca-privacidade">Segurança e Privacidade</Link>
          </nav>

          {/* Conteúdo Legal + Botão de Chat / Televendas */}
          <div className="mgl-footer-content" data-testid="footer-content">
            <div className="mgl-footer-text-col" data-testid="footer-text">
              <span>
                Preços e condições de pagamento exclusivos para compras via internet, podendo variar nas lojas físicas ou revendedores. Ofertas válidas até o término dos nossos estoques para internet. Caso os produtos apresentem divergências de valores, o preço válido é o da sacola de compras.
              </span>
            </div>

            <div className="mgl-footer-text-col" data-testid="footer-text">
              <span>
                A Tambli comercializa ferramentas industriais, máquinas elétricas e equipamentos técnicos com procedência garantida, nota fiscal eletrônica e conformidade integral com a legislação do consumidor e regras de comércio eletrônico no Brasil.
              </span>
            </div>

            <div className="mgl-footer-buttons-col" data-testid="footer-buttons">
              <a
                href={`https://api.whatsapp.com/send?phone=${whatsappClean.startsWith('55') ? whatsappClean : `55${whatsappClean}`}&text=Ol%C3%A1%2C%20gostaria%20de%20comprar%20pelo%20chat`}
                target="_blank"
                rel="noreferrer"
                className="mgl-btn-outline"
                data-testid="button"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>Compre pelo chat</span>
              </a>
              <div className="mgl-phone-wrap" data-testid="footer-text">
                <span>ou compre pelo telefone:</span>
                <strong>{whatsapp}</strong>
              </div>
            </div>
          </div>

          {/* Formas de Pagamento + Redes Sociais */}
          <div className="mgl-footer-bottom-row" data-testid="footer-payments-social">

            {/* Formas de Pagamento */}
            <div className="mgl-footer-payments" data-testid="footer-payments">
              <span className="mgl-footer-payments-label">Formas de pagamento</span>
              <div className="mgl-footer-payments-icons">
                <img src="/icons/payment/pix.svg"                alt="Pix"          title="Pix"             className="mgl-pay-icon" />
                <img src="/icons/payment/boleto.svg"             alt="Boleto"        title="Boleto Bancário" className="mgl-pay-icon" />
                <img src="/icons/payment/visa.svg"               alt="Visa"          title="Visa"            className="mgl-pay-icon" />
                <img src="/icons/payment/mastercard.svg"         alt="Mastercard"    title="Mastercard"      className="mgl-pay-icon" />
                <img src="/icons/payment/elo.svg"                alt="Elo"           title="Elo"             className="mgl-pay-icon" />
                <img src="/icons/payment/amex.svg"               alt="Amex"          title="American Express" className="mgl-pay-icon" />
                <img src="/icons/payment/hipercard.svg"          alt="Hipercard"     title="Hipercard"       className="mgl-pay-icon" />
                <img src="/icons/payment/diners.svg"             alt="Diners"        title="Diners Club"     className="mgl-pay-icon" />
                <img src="/icons/payment/mercadopagocredito.svg" alt="Mercado Pago"  title="Mercado Pago"    className="mgl-pay-icon" />
              </div>
            </div>

            {/* Redes Sociais */}
            <div className="mgl-footer-social" data-testid="footer-social">
              <span className="mgl-footer-payments-label">Redes sociais</span>
              <div className="mgl-footer-social-icons">
                {/* Facebook */}
                <a
                  href="https://www.facebook.com/tambli"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mgl-social-icon"
                  aria-label="Siga a Tambli no Facebook"
                  title="Facebook"
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>
                  </svg>
                </a>
                {/* Instagram */}
                <a
                  href="https://www.instagram.com/tambli"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mgl-social-icon"
                  aria-label="Siga a Tambli no Instagram"
                  title="Instagram"
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
                  </svg>
                </a>
                {/* WhatsApp */}
                <a
                  href={`https://api.whatsapp.com/send?phone=${whatsappClean.startsWith('55') ? whatsappClean : `55${whatsappClean}`}&text=Ol%C3%A1%2C%20vim%20pelo%20site%20da%20Tambli`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mgl-social-icon mgl-social-icon--whatsapp"
                  aria-label="Fale conosco pelo WhatsApp"
                  title="WhatsApp"
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/>
                  </svg>
                </a>
              </div>
            </div>

          </div>

          {/* Razão Social e Direitos Reservados */}
          <div className="mgl-footer-about" data-testid="footer-about">
            TAMBLI LTDA - CNPJ: 63.623.515/0001-68 - Endereço: Rodovia Governador Mário Covas, Km 281, Cariacica/ES - CEP 29157-100 ® Tambli – Todos os direitos reservados.
          </div>
        </div>
      </div>
    </Editable>
  )
}

TambliFooter.editorLabel = "Rodapé"
export { TambliFooter, TambliFooter as TeknixFooter }
