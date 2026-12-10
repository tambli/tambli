import type { TambliProductId, TambliProductMeta } from '../../types'

/**
 * ==========================================================================
 * REGISTRO CENTRAL OFICIAL DOS 16 PRODUTOS COMERCIAIS TAMBLI
 * 
 * Cada produto possui:
 * - Porta pública comercial (subdomínio oficial)
 * - Identidade, narrativa e benefícios próprios
 * - Modelo comercial / precificação
 * - Contexto operacional associado no Workspace Master
 * ==========================================================================
 */

export const TAMBLI_PRODUCT_REGISTRY: Record<TambliProductId, TambliProductMeta> = {
  agenda: {
    id: 'agenda',
    slug: 'agenda',
    name: 'Tambli Agenda',
    brandName: 'Agenda',
    hostname: 'agenda.tambli.com.br',
    tagline: 'Organize seus horários. Atenda melhor. Tenha seu dia sob controle.',
    shortDescription: 'Agendamento online inteligente para profissionais autônomos, clínicas, estúdios e equipes de atendimento.',
    fullDescription: 'Elimine mensagens perdidas no WhatsApp e horários duplicados. O Tambli Agenda oferece página de agendamento exclusiva para seus clientes, sincronização automática de horários, confirmações e gestão de profissionais.',
    color: '#1D5EFF',
    accentColor: '#EFF6FF',
    badgeText: 'Agendamento Inteligente',
    iconName: 'Calendar',
    ctaLabel: 'Começar com Agenda Grátis',
    secondaryCtaLabel: 'Ver Demonstração Interativa',
    pricingModel: 'hybrid',
    startingPrice: 'Grátis até 50 agendamentos/mês',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Link de agendamento 24h para seus clientes marcarem direto',
      'Lembretes automáticos via WhatsApp que reduzem faltas em até 80%',
      'Gestão de horários, folgas, serviços e comissões da equipe'
    ],
    features: [
      { title: 'Página Pública de Agendamento', description: 'Seu cliente escolhe o serviço, profissional e horário sem precisar de cadastro complexo.', iconName: 'Globe' },
      { title: 'Controle de Múltiplos Profissionais', description: 'Distribua atendimentos, configure horários individuais e comissões automáticas.', iconName: 'Users' },
      { title: 'Pagamento & Sinal no Agendamento', description: 'Cobre o valor integral ou um sinal via Pix Play no ato do agendamento.', iconName: 'CreditCard' },
      { title: 'Histórico & Ficha do Cliente', description: 'Acompanhe preferências, frequência e total investido por cada cliente.', iconName: 'FileText' }
    ],
    pricingTiers: [
      {
        name: 'Autônomo',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Ideal para quem trabalha sozinho e quer organizar seus horários.',
        ctaText: 'Criar Agenda Grátis',
        features: ['1 Profissional', 'Até 50 agendamentos/mês', 'Link público personalizado', 'Lembretes básicos']
      },
      {
        name: 'Profissional Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Mais Escolhido',
        description: 'Para negócios em crescimento que querem automatizar tudo.',
        ctaText: 'Começar Teste de 14 Dias',
        features: ['Até 5 Profissionais', 'Agendamentos Ilimitados', 'Avisos automáticos WhatsApp', 'Sinal/Pagamento antecipado Pix', 'Relatórios financeiros']
      }
    ],
    faq: [
      { question: 'Meus clientes precisam baixar algum aplicativo?', answer: 'Não. Seus clientes agendam diretamente pelo navegador em qualquer celular ou computador.' },
      { question: 'Posso aceitar pagamentos antecipados?', answer: 'Sim. Você pode exigir um sinal de 50% ou o valor integral via Pix Play para garantir o horário.' },
      { question: 'Funciona para mais de um profissional?', answer: 'Sim. Você pode adicionar colaboradores e definir a escala e serviços de cada um.' }
    ]
  },

  link: {
    id: 'link',
    slug: 'link',
    name: 'Tambli Link',
    brandName: 'Link',
    hostname: 'link.tambli.com.br',
    tagline: 'Cobre em segundos. Compartilhe o link. Receba no Pix ou Cartão.',
    shortDescription: 'Criação ágil de cobranças digitais, links de pagamento compartilháveis e split imediato com taxas justas.',
    fullDescription: 'Esqueça máquinas caras e burocracia bancária. Crie cobranças no Pix ou cartão em até 12x, envie pelo WhatsApp e receba confirmação de pagamento instantânea.',
    color: '#10B981',
    accentColor: '#ECFDF5',
    badgeText: 'Cobrança Rápida',
    iconName: 'Link2',
    ctaLabel: 'Criar Meu Primeiro Link',
    secondaryCtaLabel: 'Calcular Taxas',
    pricingModel: 'usage_fee',
    startingPrice: '0,99% no Pix · 2,49% no Cartão',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Crie um link de pagamento em menos de 10 segundos',
      'Receba Pix à vista com taxa a partir de 0,99% e dinheiro na hora',
      'Parcelamento em até 12x no cartão com antecipação automática'
    ],
    features: [
      { title: 'Pix Instantâneo Play', description: 'QR Code dinâmico e Pix Copia e Cola com liquidação direta e conciliação em tempo real.', iconName: 'Zap' },
      { title: 'Checkout Translúcido de Alta Conversão', description: 'Interface rápida e segura 1:1 Apple Store sem fricção para o comprador.', iconName: 'ShieldCheck' },
      { title: 'Cobrança com Vencimento & Juros', description: 'Configure limite de pagamento, descontos pontuais ou acréscimo automático.', iconName: 'Clock' },
      { title: 'Recibos & Comprovantes Automáticos', description: 'Envio imediato de comprovante oficial para o e-mail ou WhatsApp do cliente.', iconName: 'CheckCircle' }
    ],
    pricingTiers: [
      {
        name: 'Plano Grátis (Pay-as-you-go)',
        price: 'Grátis',
        period: 'sem mensalidade',
        description: 'Pague apenas uma pequena taxa quando vender. Sem custo fixo.',
        ctaText: 'Criar Link Grátis',
        features: ['Links de pagamento ilimitados', 'Pix instantâneo Play (0,99%)', 'Cartão em até 12x (2,49%)', 'Checkout translúcido Apple']
      },
      {
        name: 'Link Pro',
        price: 'R$ 39,90',
        period: '/mês',
        highlighted: true,
        badge: 'Mais Vantajoso',
        description: 'Taxas reduzidas e recursos avançados para empresas de alto volume.',
        ctaText: 'Ativar Link Pro',
        features: ['Taxa reduzida no Pix (0,79%)', 'Cartão com antecipação D+1', 'Múltiplos operadores e links por equipe', 'Relatórios fiscais de recebimento']
      }
    ],
    faq: [
      { question: 'Preciso de CNPJ para usar o Tambli Link?', answer: 'Você pode começar como pessoa física (CPF) ou jurídica (CNPJ) com ativação imediata.' },
      { question: 'Quando o dinheiro cai na minha conta?', answer: 'Vendas via Pix caem na hora. Vendas no cartão podem ser antecipadas para D+1 ou D+30.' }
    ]
  },

  orcamentos: {
    id: 'orcamentos',
    slug: 'orcamentos',
    name: 'Tambli Orçamentos',
    brandName: 'Orçamentos',
    hostname: 'orcamentos.tambli.com.br',
    tagline: 'Propostas comerciais elegantes que seus clientes aprovam com 1 clique.',
    shortDescription: 'Envie orçamentos profissionais em link interativo com aprovação digital e pagamento embutido.',
    fullDescription: 'Substitua PDFs frios e planilhas amadoras por propostas interativas. Seu cliente recebe um link exclusivo, visualiza os itens com clareza, tira dúvidas e aprova digitalmente.',
    color: '#8B5CF6',
    accentColor: '#F5F3FF',
    badgeText: 'Propostas & Conversão',
    iconName: 'FileSpreadsheet',
    ctaLabel: 'Criar Proposta Comercial',
    secondaryCtaLabel: 'Ver Modelo de Orçamento',
    pricingModel: 'subscription',
    startingPrice: 'Grátis até 5 propostas ativas',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Propostas interativas com fotos, descrição técnica e prazos',
      'Notificação instantânea quando o cliente abre a proposta',
      'Aprovação formal com assinatura digital e botão de pagamento'
    ],
    features: [
      { title: 'Tabela Dinâmica de Itens', description: 'Selecione produtos ou serviços pré-cadastrados com cálculo automático de impostos e desconto.', iconName: 'ListCheck' },
      { title: 'Rastreamento de Leitura', description: 'Saiba o dia e horário exato em que seu cliente visualizou a proposta.', iconName: 'Eye' },
      { title: 'Aprovação com 1 Clique', description: 'O cliente clica em "Aprovar Proposta" e formaliza o aceite sem imprimir papel.', iconName: 'CheckSquare' },
      { title: 'Conversão Automática para Pedido', description: 'Assim que aprovado, o orçamento gera a ordem de serviço ou pedido no Workspace.', iconName: 'ArrowRight' }
    ],
    pricingTiers: [
      {
        name: 'Orçamentos Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Para autônomos e pequenas empresas emitirem propostas modernas.',
        ctaText: 'Começar Grátis',
        features: ['Até 5 propostas ativas/mês', 'Link interativo com fotos', 'Rastreamento de abertura', 'Aceite digital padrão']
      },
      {
        name: 'Orçamentos Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Recomendado',
        description: 'Propostas ilimitadas e automação completa para fechar mais vendas.',
        ctaText: 'Assinar Pro com Teste Grátis',
        features: ['Propostas Ilimitadas', 'Assinatura digital avançada', 'Conversão automática para pedido/OS', 'Botão de pagamento do sinal embutido']
      }
    ]
  },

  loja: {
    id: 'loja',
    slug: 'loja',
    name: 'Tambli Loja',
    brandName: 'Loja',
    hostname: 'loja.tambli.com.br',
    tagline: 'Sua loja virtual própria com padrão Apple Store e checkout sem fricção.',
    shortDescription: 'Crie seu e-commerce oficial de alta performance com catálogo conectado, cálculo de frete e gestão unificada.',
    fullDescription: 'Tenha seu próprio site de vendas sem depender apenas de marketplaces. Design editorial de alto padrão, integração com Correios e transportadoras, pagamentos Pix e cartão.',
    color: '#2563EB',
    accentColor: '#EFF6FF',
    badgeText: 'E-commerce Próprio',
    iconName: 'ShoppingBag',
    ctaLabel: 'Montar Minha Loja Virtual',
    secondaryCtaLabel: 'Explorar Vitrine Modelo',
    pricingModel: 'subscription',
    startingPrice: 'A partir de R$ 69,90/mês',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Design padrão Apple oficial com vitrine limpa e elegante',
      'Checkout Tambli Play com conversão de ponta a ponta',
      'Controle integrado de estoque e cálculo de frete automático'
    ],
    features: [
      { title: 'Page Builder Oficial', description: 'Personalize banners, vitrines e categorias com blocos prontos e responsivos.', iconName: 'Layout' },
      { title: 'Integração Logística', description: 'Cálculo de frete em tempo real com Correios e transportadoras parceiras.', iconName: 'Truck' },
      { title: 'Domínio Personalizado', description: 'Conecte sualoja.com.br com SSL gratuito e certificado de segurança.', iconName: 'Globe' }
    ],
    pricingTiers: [
      {
        name: 'Loja Start',
        price: 'Grátis',
        period: 'para começar',
        description: 'Monte seu catálogo e comece a vender sem mensalidade.',
        ctaText: 'Criar Loja Grátis',
        features: ['Até 20 produtos cadastrados', 'Checkout Tambli Play integrado', 'Cálculo de frete automático', 'Suporte a Pix e Cartão']
      },
      {
        name: 'Loja Pro',
        price: 'R$ 69,90',
        period: '/mês',
        highlighted: true,
        badge: 'Mais Vendido',
        description: 'Tudo o que você precisa para escalar suas vendas online.',
        ctaText: 'Assinar Loja Pro',
        features: ['Produtos e vendas ilimitadas', 'Domínio próprio (sualoja.com.br)', 'Taxas reduzidas no checkout Play', 'Integração com transportadoras e Correios', 'Recuperação de carrinho abandonado']
      }
    ]
  },

  pedidos: {
    id: 'pedidos',
    slug: 'pedidos',
    name: 'Tambli Pedidos',
    brandName: 'Pedidos',
    hostname: 'pedidos.tambli.com.br',
    tagline: 'Fila operacional unificada para separar, expedir e entregar.',
    shortDescription: 'Organize todos os pedidos da sua loja, balcão e canais em um Kanban operacional claro e em tempo real.',
    fullDescription: 'Elimine erros na expedição. Acompanhe cada pedido desde o pagamento até a entrega final com atualização automática de status e rastreamento para o cliente.',
    color: '#EA580C',
    accentColor: '#FFF7ED',
    badgeText: 'Fila Operacional',
    iconName: 'Boxes',
    ctaLabel: 'Controlar Minha Expedição',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Painel Kanban em tempo real para equipe de estoque e expedição',
      'Etiquetas de envio e código de rastreamento com 1 clique',
      'Status automáticos enviados ao cliente por WhatsApp e e-mail'
    ],
    features: [
      { title: 'Fila de Separação Inteligente', description: 'Visualize pedidos aguardando separação, embalados e prontos para envio.', iconName: 'Kanban' },
      { title: 'Impressão em Lote', description: 'Gere listas de separação (picking) e etiquetas de envio com agilidade.', iconName: 'Printer' }
    ],
    pricingTiers: [
      {
        name: 'Pedidos Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Organize suas primeiras entregas sem custo.',
        ctaText: 'Começar Grátis',
        features: ['Até 50 pedidos/mês', 'Kanban de separação e expedição', 'Etiquetas de envio padrão']
      },
      {
        name: 'Pedidos Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Operação Ágil',
        description: 'Para estoques e equipes de expedição com alto volume diário.',
        ctaText: 'Ativar Pedidos Pro',
        features: ['Pedidos ilimitados', 'Impressão em lote com 1 clique', 'Múltiplos operadores de expedição', 'Avisos automáticos de rastreamento no WhatsApp']
      }
    ]
  },

  cardapio: {
    id: 'cardapio',
    slug: 'cardapio',
    name: 'Tambli Cardápio',
    brandName: 'Cardápio',
    hostname: 'cardapio.tambli.com.br',
    tagline: 'Cardápio digital para mesas, balcão e delivery sem comissões abusivas.',
    shortDescription: 'Menu interativo por QR Code para restaurantes, bares, cafeterias e hamburguerias.',
    fullDescription: 'Aumente o ticket médio do seu estabelecimento gastronômico. Seus clientes escaneiam o QR Code na mesa, veem fotos apetitosas em alta definição e fazem o pedido sem esperar o garçom.',
    color: '#E11D48',
    accentColor: '#FFF1F2',
    badgeText: 'Gastronomia & Mesas',
    iconName: 'Utensils',
    ctaLabel: 'Criar Meu Cardápio Digital',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'QR Code na mesa com abertura rápida sem download de app',
      'Gestão de complementos, adicionais e pontos da carne',
      'Controle de pedidos direto na cozinha (KDS) ou impressora térmica'
    ],
    features: [
      { title: 'Modo Mesas & Comandas', description: 'Controle o consumo por mesa em tempo real com fechamento facilitado.', iconName: 'Grid' },
      { title: 'Pausa de Itens Esgotados', description: 'Pause pratos que acabaram no estoque com um toque no celular.', iconName: 'AlertCircle' }
    ],
    pricingTiers: [
      {
        name: 'Cardápio Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Cardápio digital moderno por QR Code sem custo de adesão.',
        ctaText: 'Criar Cardápio Grátis',
        features: ['Até 30 itens/pratos', 'QR Code de mesa para imprimir', 'Fotos em alta definição', 'Acesso sem instalar app']
      },
      {
        name: 'Cardápio Pro',
        price: 'R$ 59,90',
        period: '/mês',
        highlighted: true,
        badge: 'Restaurantes & Bares',
        description: 'Controle de mesas, comandas, cozinha e adicionais sem limite.',
        ctaText: 'Testar Cardápio Pro',
        features: ['Itens e pratos ilimitados', 'Gestão de comandas por mesa', 'Tela de pedidos na cozinha (KDS)', 'Impressão automática em impressora térmica', 'Sem taxa sobre os pedidos']
      }
    ]
  },

  catalogo: {
    id: 'catalogo',
    slug: 'catalogo',
    name: 'Tambli Catálogo',
    brandName: 'Catálogo',
    hostname: 'catalogo.tambli.com.br',
    tagline: 'Vitrine digital compartilhável para vender no WhatsApp e redes sociais.',
    shortDescription: 'Apresente seus produtos em um catálogo moderno sem a complexidade de um e-commerce tradicional.',
    fullDescription: 'Ideal para quem vende por encomenda, atacado ou WhatsApp. Crie seu catálogo digital em minutos, compartilhe o link nas redes e receba pedidos organizados no seu WhatsApp.',
    color: '#0D9488',
    accentColor: '#F0FDFA',
    badgeText: 'Vitrine Digital',
    iconName: 'BookOpen',
    ctaLabel: 'Criar Catálogo Digital',
    pricingModel: 'hybrid',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Link limpo e profissional para colocar na bio do Instagram',
      'Carrinho inteligente que monta a mensagem pronta para o WhatsApp',
      'Atualização instantânea de fotos, preços e disponibilidade'
    ],
    features: [
      { title: 'Categorização Elegante', description: 'Organize itens por categorias com busca instantânea.', iconName: 'Folder' },
      { title: 'Exportação em PDF', description: 'Gere uma versão em PDF para imprimir ou enviar para representantes.', iconName: 'FileDown' }
    ],
    pricingTiers: [
      {
        name: 'Catálogo Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Vitrine digital ágil para link na bio e atendimento rápido.',
        ctaText: 'Começar Catálogo Grátis',
        features: ['Até 30 produtos na vitrine', 'Carrinho de compras para WhatsApp', 'Link personalizado bio', 'Categorias básicas']
      },
      {
        name: 'Catálogo Pro',
        price: 'R$ 39,90',
        period: '/mês',
        highlighted: true,
        badge: 'Mais Escolhido',
        description: 'Catálogo profissional sem limites para atacado e varejo.',
        ctaText: 'Ativar Catálogo Pro',
        features: ['Produtos e fotos ilimitados', 'Exportação para PDF com 1 clique', 'Tabela de preços por atacado/varejo', 'Links diretos para pagamento via Tambli Link']
      }
    ]
  },

  encomendas: {
    id: 'encomendas',
    slug: 'encomendas',
    name: 'Tambli Encomendas',
    brandName: 'Encomendas',
    hostname: 'encomendas.tambli.com.br',
    tagline: 'Gestão de pedidos sob medida, produção artesanal e prazos de entrega.',
    shortDescription: 'Controle prazos de produção e encomendas personalizadas para confeitarias, marcenarias e ateliês.',
    fullDescription: 'Nunca mais perca uma data de entrega de encomenda. Acompanhe a esteira de confecção, prazos combinados com clientes e pagamentos de sinal com total previsibilidade.',
    color: '#D97706',
    accentColor: '#FFFBEB',
    badgeText: 'Produção Sob Medida',
    iconName: 'Sparkle',
    ctaLabel: 'Organizar Minhas Encomendas',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Calendário visual de entregas e capacidade de produção diária',
      'Ficha técnica com detalhes de personalização do cliente',
      'Cobrança automática de sinal e saldo final'
    ],
    features: [
      { title: 'Esteira de Confecção', description: 'Status de produção: Em projeto, Em confecção, Em acabamento, Pronto.', iconName: 'Clock' }
    ],
    pricingTiers: [
      {
        name: 'Encomendas Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Ideal para ateliês e confeiteiros autônomos.',
        ctaText: 'Começar Grátis',
        features: ['Até 15 encomendas ativas/mês', 'Calendário de entrega visual', 'Ficha básica de personalização']
      },
      {
        name: 'Encomendas Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Produção em Escala',
        description: 'Gestão completa de capacidade, esteira e sinal antecipado.',
        ctaText: 'Assinar Encomendas Pro',
        features: ['Encomendas ilimitadas', 'Cobrança automática de sinal e saldo Pix', 'Ficha técnica detalhada com fotos', 'Avisos automáticos de status no WhatsApp']
      }
    ]
  },

  recorrencia: {
    id: 'recorrencia',
    slug: 'recorrencia',
    name: 'Tambli Recorrência',
    brandName: 'Recorrência',
    hostname: 'recorrencia.tambli.com.br',
    tagline: 'Planos, assinaturas e mensalidades cobradas automaticamente no cartão ou Pix.',
    shortDescription: 'Automatize cobranças mensais, planos de serviços e assinaturas com gestão de inadimplência.',
    fullDescription: 'Tenha receita previsível todo mês. Crie planos recorrentes para academias, cursos, consultorias, serviços contínuos e clubes de assinatura sem precisar cobrar manualmente.',
    color: '#4F46E5',
    accentColor: '#EEF2FF',
    badgeText: 'Assinaturas & Mensalidades',
    iconName: 'Repeat',
    ctaLabel: 'Criar Meu Primeiro Plano',
    pricingModel: 'hybrid',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Cobrança automática recorrente sem consumir limite do cartão',
      'Régua inteligente de cobrança via Pix e WhatsApp para evitar atrasos',
      'Controle de membros ativos, cancelamentos e faturamento mensal (MRR)'
    ],
    features: [
      { title: 'Planos Personalizáveis', description: 'Crie opções mensais, trimestrais ou anuais com períodos de teste.', iconName: 'CheckCircle' },
      { title: 'Recuperação de Inadimplência', description: 'Tentativas automáticas de retentativa e avisos gentis de vencimento.', iconName: 'ShieldAlert' }
    ],
    pricingTiers: [
      {
        name: 'Recorrência Start',
        price: 'Grátis',
        period: 'até R$ 2.000/mês',
        description: 'Comece a cobrar mensalidades sem custo de plataforma.',
        ctaText: 'Criar Planos Grátis',
        features: ['Cobrança recorrente no Pix e Cartão', 'Até R$ 2.000 em assinaturas ativas', 'Régua básica de lembretes']
      },
      {
        name: 'Recorrência Pro',
        price: 'R$ 59,90',
        period: '/mês',
        highlighted: true,
        badge: 'Receita Recorrente',
        description: 'Volume ilimitado e recuperação automática de inadimplência.',
        ctaText: 'Ativar Recorrência Pro',
        features: ['Assinaturas e membros ilimitados', 'Régua inteligente de cobrança no WhatsApp', 'Retentativa inteligente de cartão recusado', 'Painel de métricas MRR e Churn']
      }
    ]
  },

  reservas: {
    id: 'reservas',
    slug: 'reservas',
    name: 'Tambli Reservas',
    brandName: 'Reservas',
    hostname: 'reservas.tambli.com.br',
    tagline: 'Locação de quadras, salas, estúdios e espaços por hora ou diária.',
    shortDescription: 'Sistema completo de agendamento e pagamento antecipado para espaços físicos e recursos de locação.',
    fullDescription: 'Seus clientes escolhem o dia, horário e espaço, realizam o pagamento antecipado e recebem as instruções de acesso automaticamente. Elimine conflitos de horários em quadras e salas.',
    color: '#0284C7',
    accentColor: '#F0F9FF',
    badgeText: 'Espaços & Horários',
    iconName: 'Building2',
    ctaLabel: 'Configurar Meus Espaços',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Grade visual de ocupação de salas, quadras e equipamentos',
      'Bloqueio automático de horários para manutenção ou feriados',
      'Recebimento antecipado do valor total ou caução de reserva'
    ],
    features: [
      { title: 'Múltiplos Espaços e Quadras', description: 'Configure diferentes salas com valores e regras distintas.', iconName: 'Layers' }
    ],
    pricingTiers: [
      {
        name: 'Reservas Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Para 1 espaço físico, sala de reunião ou quadra.',
        ctaText: 'Criar Espaço Grátis',
        features: ['1 Espaço / Quadra cadastrado', 'Grade visual de horários', 'Pagamento presencial ou Pix']
      },
      {
        name: 'Reservas Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Multi-Espaços',
        description: 'Múltiplas quadras, salas e estúdios com sinal antecipado.',
        ctaText: 'Ativar Reservas Pro',
        features: ['Espaços e quadras ilimitados', 'Pagamento antecipado obrigatório via Play', 'Bloqueio automático de feriados e manutenções', 'Instruções de acesso automatizadas']
      }
    ]
  },

  locacao: {
    id: 'locacao',
    slug: 'locacao',
    name: 'Tambli Locação',
    brandName: 'Locação',
    hostname: 'locacao.tambli.com.br',
    tagline: 'Aluguel de ferramentas, máquinas, frotas, roupas e equipamentos.',
    shortDescription: 'Contratos de locação com checklist de vistoria, controle de devolução e gestão de caução.',
    fullDescription: 'Acompanhe onde está cada bem alugado da sua empresa. Controle prazos de retirada e devolução, contratos assinados digitalmente e cobrança de diárias adicionais.',
    color: '#B45309',
    accentColor: '#FEF3C7',
    badgeText: 'Aluguel de Bens Físicos',
    iconName: 'Wrench',
    ctaLabel: 'Controlar Minha Frota e Bens',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Rastreamento de itens disponíveis, alugados e em manutenção',
      'Termos de responsabilidade e vistoria com fotos antes e depois',
      'Controle automático de caução e devolução pontual'
    ],
    features: [
      { title: 'Vistorias com Fotos', description: 'Registre o estado de entrega e recolha o aceite do locatário.', iconName: 'Camera' }
    ],
    pricingTiers: [
      {
        name: 'Locação Start',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Controle de até 10 itens ou equipamentos alugados.',
        ctaText: 'Começar Grátis',
        features: ['Até 10 itens na frota', 'Termos de locação padrão', 'Controle de prazos de devolução']
      },
      {
        name: 'Locação Pro',
        price: 'R$ 69,90',
        period: '/mês',
        highlighted: true,
        badge: 'Gestão de Frotas',
        description: 'Frota ilimitada, vistorias com fotos e cobrança de caução.',
        ctaText: 'Ativar Locação Pro',
        features: ['Frota e bens ilimitados', 'Vistoria fotográfica antes e depois', 'Gestão automática de caução e diárias extras', 'Contratos assinados digitalmente']
      }
    ]
  },

  eventos: {
    id: 'eventos',
    slug: 'eventos',
    name: 'Tambli Eventos',
    brandName: 'Eventos',
    hostname: 'eventos.tambli.com.br',
    tagline: 'Venda de ingressos, inscrições de lotes e portaria com check-in QR Code.',
    shortDescription: 'Plataforma oficial para congressos, workshops, shows, festas e experiências presenciais.',
    fullDescription: 'Crie a página oficial do seu evento, venda ingressos com taxa baixa e faça o controle de acesso na porta com leitura rápida de QR Code pelo celular dos seus recepcionistas.',
    color: '#0891B2',
    accentColor: '#ECFEFF',
    badgeText: 'Ingressos & Portaria',
    iconName: 'Ticket',
    ctaLabel: 'Criar Meu Primeiro Evento',
    pricingModel: 'hybrid',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Página exclusiva de venda de ingressos com lotes automáticos',
      'App de portaria no navegador para check-in instantâneo via QR Code',
      'Repasse rápido de bilheteria e relatórios de público em tempo real'
    ],
    features: [
      { title: 'Lotes Automáticos', description: 'Vire lotes por data ou quantidade de ingressos vendidos.', iconName: 'Sliders' },
      { title: 'Ingresso Nominativo', description: 'Emita ingressos digitais nominais antifraude com QR Code único.', iconName: 'QrCode' }
    ],
    pricingTiers: [
      {
        name: 'Eventos Free (Sem Mensalidade)',
        price: 'Grátis',
        period: 'taxa só na venda',
        description: 'Eventos gratuitos não pagam nada. Ingressos pagos: taxa de 6%.',
        ctaText: 'Publicar Evento Grátis',
        features: ['Eventos gratuitos 100% livres', 'Página pública de inscrição', 'Check-in por QR Code na porta', 'Taxa de 6% por ingresso pago']
      },
      {
        name: 'Eventos Pro',
        price: 'R$ 59,90',
        period: '/mês',
        highlighted: true,
        badge: 'Produtores de Eventos',
        description: 'Taxa reduzida e ferramentas avançadas para produtores regulares.',
        ctaText: 'Assinar Eventos Pro',
        features: ['Taxa reduzida de 3,5% por ingresso', 'Virada automática de lotes e cupons', 'Portaria simultânea em múltiplos portões', 'Relatórios detalhados de público e repasse D+1']
      }
    ]
  },

  fidelidade: {
    id: 'fidelidade',
    slug: 'fidelidade',
    name: 'Tambli Fidelidade',
    brandName: 'Fidelidade',
    hostname: 'fidelidade.tambli.com.br',
    tagline: 'Pontos, carimbos digitais e cashback para fazer seus clientes voltarem sempre.',
    shortDescription: 'Programa de fidelidade moderno que estimula a recorrência sem cartões de papel.',
    fullDescription: 'Transforme clientes casuais em fregueses fiéis. Substitua os cartõezinhos de papel por um clube digital onde seu cliente acumula pontos por compra e resgata recompensas na sua loja.',
    color: '#9333EA',
    accentColor: '#FAF5FF',
    badgeText: 'Pontos & Cashback',
    iconName: 'Award',
    ctaLabel: 'Criar Clube de Fidelidade',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Pontuação pelo número de celular do cliente sem atrito',
      'Catálogo de prêmios atraentes que incentivam o retorno',
      'Avisos de pontos a expirar via WhatsApp para reativar clientes sumidos'
    ],
    features: [
      { title: 'Cartão Fidelidade Digital', description: 'Acúmulo automático a cada compra realizada no balcão ou site.', iconName: 'CreditCard' }
    ],
    pricingTiers: [
      {
        name: 'Fidelidade Grátis',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Substitua o cartãozinho de papel por pontuação digital.',
        ctaText: 'Criar Clube Grátis',
        features: ['Até 50 clientes ativos no clube', 'Carimbos digitais por compra', 'Catálogo de até 3 recompensas']
      },
      {
        name: 'Fidelidade Pro',
        price: 'R$ 39,90',
        period: '/mês',
        highlighted: true,
        badge: 'Retenção Ativa',
        description: 'Clientes ilimitados, cashback e avisos automáticos.',
        ctaText: 'Ativar Fidelidade Pro',
        features: ['Clientes pontuando sem limites', 'Sistema de Cashback ou Pontos', 'Avisos automáticos de saldo no WhatsApp', 'Reativação automática de clientes inativos']
      }
    ]
  },

  compras: {
    id: 'compras',
    slug: 'compras',
    name: 'Tambli Compras',
    brandName: 'Compras',
    hostname: 'compras.tambli.com.br',
    tagline: 'Cotação de fornecedores, inteligência de compras e reposição de estoque.',
    shortDescription: 'Centralize cotações com múltiplos distribuidores e compre sempre com o melhor preço e prazo.',
    fullDescription: 'Compre melhor para lucrar mais. O Tambli Compras compara tabelas de fornecedores, sugere reposição automática antes que o estoque acabe e mantém o histórico de custos sob controle.',
    color: '#059669',
    accentColor: '#ECFDF5',
    badgeText: 'Inteligência de Compras',
    iconName: 'Scale',
    ctaLabel: 'Conhecer Tambli Compras',
    pricingModel: 'subscription',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Disparo de cotações simultâneas para múltiplos fornecedores',
      'Alerta inteligente de ponto de reposição com cálculo de giro',
      'Histórico de preços praticados para nunca pagar mais caro'
    ],
    features: [
      { title: 'Matriz Comparativa de Cotações', description: 'Compare preços, fretes e condições de pagamento lado a lado.', iconName: 'BarChart' }
    ],
    pricingTiers: [
      {
        name: 'Compras Start',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Cotações manuais organizadas para pequenas empresas.',
        ctaText: 'Começar Grátis',
        features: ['Até 3 distribuidores cadastrados', 'Histórico básico de compras e custos', 'Lista de itens para reposição']
      },
      {
        name: 'Compras Pro',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Economia Garantida',
        description: 'Comparativo automático de cotações e cálculo inteligente de giro.',
        ctaText: 'Ativar Compras Pro',
        features: ['Fornecedores e distribuidores ilimitados', 'Matriz comparativa de menor preço e prazo', 'Alerta automático de ponto de reposição', 'Análise de variação de custos']
      }
    ]
  },

  perto: {
    id: 'perto',
    slug: 'perto',
    name: 'Tambli Perto',
    brandName: 'Perto',
    hostname: 'perto.tambli.com.br',
    tagline: 'Conectando vizinhos aos seus produtos físicos. Encontre perto, compre agora.',
    shortDescription: 'Descoberta local no mapa para atrair clientes do bairro com retirada presencial e pronta-entrega.',
    fullDescription: 'Faça os moradores da sua região encontrarem o que você vende antes de recorrerem a entregas demoradas. Vitrine de balcão, anúncios no raio de 1 km a 10 km e compras para retirada imediata.',
    color: '#16A34A',
    accentColor: '#F0FDF4',
    badgeText: 'Descoberta Local & Balcão',
    iconName: 'MapPin',
    ctaLabel: 'Anunciar Meu Negócio no Perto',
    secondaryCtaLabel: 'Explorar Vitrine Perto de Mim',
    pricingModel: 'hybrid',
    startingPrice: 'Grátis até 10 produtos no radar',
    activationMode: 'self_service',
    hasPublicExperience: true, // Possui a vitrine de busca e mapa além da página comercial
    keyBenefits: [
      'Apareça no topo das buscas para clientes que estão no seu bairro',
      'Operação de retirada no balcão com código de segurança e QR Code',
      'Campanhas Perto Ads hiperlocais a partir de R$ 0,50 por clique'
    ],
    features: [
      { title: 'Radar de Proximidade', description: 'Exibe seus produtos para quem está navegando no raio da sua loja.', iconName: 'Compass' },
      { title: 'Fila de Retiradas Presenciais', description: 'Gerencie pedidos pagos com separação rápida no balcão.', iconName: 'PackageCheck' }
    ],
    pricingTiers: [
      {
        name: 'Radar Básico (Grátis)',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Cadastre seu estabelecimento e apareça no radar da sua vizinhança.',
        ctaText: 'Cadastrar Negócio Grátis',
        features: [
          'Presença no radar local (raio de até 1 km)',
          'Até 10 produtos ou serviços na vitrine',
          'Gestão de retiradas no balcão com código',
          'Botão direto para WhatsApp e agendamento'
        ]
      },
      {
        name: 'Perto Pro & Destaque (Pago)',
        price: 'R$ 49,90',
        period: '/mês',
        highlighted: true,
        badge: 'Mais Atraente',
        description: 'Multiplique as visitas ao seu balcão e domine as buscas da região.',
        ctaText: 'Ativar Perto Pro com Destaque',
        features: [
          'Raio de proximidade ampliado para até 10 km',
          'Produtos, pratos e serviços ilimitados',
          'Posição de destaque no topo da busca do bairro',
          'Selo oficial de Loja Verificada Tambli',
          'R$ 50 em créditos de Perto Ads para impulsionar',
          'Estatísticas de buscas e cliques na sua região'
        ]
      }
    ]
  },

  empresas: {
    id: 'empresas',
    slug: 'empresas',
    name: 'Tambli Empresas',
    brandName: 'Empresas',
    hostname: 'empresas.tambli.com.br',
    tagline: 'O ecossistema definitivo para gerir finanças, clientes e operações do seu negócio.',
    shortDescription: 'A plataforma unificada que conecta suas vendas, catálogo, fluxo de caixa e todas as frentes Tambli em um só lugar.',
    fullDescription: 'Chega de assinar 10 softwares diferentes que não conversam entre si. O Tambli Empresas centraliza seu DRE financeiro, CRM de clientes, faturamento, múltiplos estabelecimentos e integrações oficiais.',
    color: '#1D5EFF',
    accentColor: '#EFF6FF',
    badgeText: 'Gestão Empresarial Unificada',
    iconName: 'Building',
    ctaLabel: 'Criar Minha Conta Empresarial',
    secondaryCtaLabel: 'Conhecer Recursos da Plataforma',
    pricingModel: 'subscription',
    startingPrice: 'A partir de R$ 99,00/mês',
    activationMode: 'self_service',
    hasPublicExperience: false,
    keyBenefits: [
      'Painel financeiro mestre com faturamento, lucro líquido e projeções',
      'CRM de clientes com histórico de compras e atendimentos unificado',
      'Ativação modular das outras 15 frentes comerciais com 1 clique'
    ],
    features: [
      { title: 'Visão Geral Executiva', description: 'Métricas consolidadas de receita, custos e performance em tempo real.', iconName: 'TrendingUp' },
      { title: 'Multi-Unidades & Filiais', description: 'Gerencie múltiplos negócios e equipes com controle fino de permissões.', iconName: 'Network' },
      { title: 'Segurança & RLS Nativo', description: 'Arquitetura com isolamento multi-tenant, criptografia e conformidade.', iconName: 'ShieldCheck' }
    ],
    pricingTiers: [
      {
        name: 'Empresas Start (Grátis)',
        price: 'Grátis',
        period: 'para sempre',
        description: 'Visão financeira essencial e CRM para quem está começando.',
        ctaText: 'Criar Conta Grátis',
        features: [
          '1 Unidade / Empresa ativa',
          'Painel de DRE e fluxo de caixa simplificado',
          'CRM de clientes com até 100 contatos',
          'Acesso completo ao Workspace Master'
        ]
      },
      {
        name: 'Empresas Pro (Pago)',
        price: 'R$ 99,00',
        period: '/mês',
        highlighted: true,
        badge: 'Gestão Completa',
        description: 'Múltiplas filiais, colaboradores e governança para sua empresa crescer.',
        ctaText: 'Começar Teste de 14 Dias',
        features: [
          'Múltiplas unidades, lojas e filiais',
          'CRM e histórico financeiro sem limites',
          'Gestão de sócios, colaboradores e permissões RBAC',
          'Ativação integrada com as outras 15 frentes',
          'Relatórios fiscais, DRE avançado e auditoria'
        ]
      }
    ]
  }
}

/**
 * Array ordenado com os metadados dos 16 produtos oficiais
 */
export const ALL_TAMBLI_PRODUCTS = Object.values(TAMBLI_PRODUCT_REGISTRY)

/**
 * Busca metadados de produto pelo ID
 */
export function getProductMeta(id: TambliProductId): TambliProductMeta {
  return TAMBLI_PRODUCT_REGISTRY[id] || TAMBLI_PRODUCT_REGISTRY.empresas
}

/**
 * Busca produto por hostname
 */
export function getProductByHostname(hostname: string): TambliProductMeta | undefined {
  const cleanHost = hostname.toLowerCase().split(':')[0]
  return ALL_TAMBLI_PRODUCTS.find(p => p.hostname === cleanHost || cleanHost.startsWith(`${p.id}.`))
}
