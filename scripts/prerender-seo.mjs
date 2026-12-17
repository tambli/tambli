import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {}
  return Object.fromEntries(fs.readFileSync(filePath, 'utf-8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && line.includes('='))
    .map(line => {
      const separator = line.indexOf('=')
      const key = line.slice(0, separator).trim()
      const value = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, '')
      return [key, value]
    }))
}

const siteEnv = readEnvFile(path.resolve(__dirname, '../apps/site/.env'))
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || siteEnv.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || siteEnv.VITE_SUPABASE_ANON_KEY || ''

const SITE_URL = 'https://tambli.com.br'
const SITE_NAME = 'Tambli Ferramentas'
const DIST_DIR = path.resolve(__dirname, '../apps/site/dist')

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function escapeHtml(str) {
  if (!str) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function generateHeadTags({
  title,
  description,
  url,
  image = 'https://tambli.com.br/tambli-logo.png',
  ogType = 'website',
  schemas = []
}) {
  const fullTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`
  const escapedDesc = escapeHtml(description)
  const escapedTitle = escapeHtml(fullTitle)

  const schemaScriptTags = schemas
    .filter(Boolean)
    .map(s => `    <script type="application/ld+json" data-tambli="true" data-teknix="true">${JSON.stringify(s)}</script>`)
    .join('\n')

  return `
    <title>${escapedTitle}</title>
    <meta name="description" content="${escapedDesc}" />
    <link rel="canonical" href="${url}" />

    <!-- Open Graph / Facebook / WhatsApp -->
    <meta property="og:type" content="${ogType}" />
    <meta property="og:title" content="${escapedTitle}" />
    <meta property="og:description" content="${escapedDesc}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:locale" content="pt_BR" />

    <!-- Twitter Card -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapedTitle}" />
    <meta name="twitter:description" content="${escapedDesc}" />
    <meta name="twitter:image" content="${image}" />

    <!-- Structured Data (JSON-LD) -->
${schemaScriptTags}
`
}

function injectIntoTemplate(baseHtml, headTags, bodyContent = '') {
  let result = baseHtml

  // Substitui ou remove title e meta description genéricas existentes no template
  result = result.replace(/<title>.*?<\/title>/i, '')
  result = result.replace(/<meta\s+name="description".*?>/i, '')
  result = result.replace(/<link\s+rel="canonical".*?>/i, '')
  result = result.replace(/<meta\s+property="og:.*?>/gi, '')
  result = result.replace(/<meta\s+name="twitter:.*?>/gi, '')

  // Injeta novas tags no <head>
  result = result.replace('</head>', `${headTags}\n  </head>`)

  // Se houver bodyContent de pré-renderização semântica, injeta no <div id="root">
  if (bodyContent) {
    result = result.replace('<div id="root"></div>', `<div id="root">${bodyContent}</div>`)
  }

  return result
}

function writeStaticRoute(routePath, htmlContent) {
  const cleanPath = routePath.replace(/^\/+/, '').replace(/\/+$/, '')
  const targetDir = path.join(DIST_DIR, cleanPath)
  const targetFile = path.join(targetDir, 'index.html')

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true })
  }
  fs.writeFileSync(targetFile, htmlContent, 'utf-8')
}

async function main() {
  console.log('⚡ [SEO Pré-render] Iniciando geração de snapshots estáticos para rastreadores...')

  const templatePath = path.join(DIST_DIR, 'index.html')
  if (!fs.existsSync(templatePath)) {
    console.error(`❌ Template não encontrado em ${templatePath}. Execute vite build primeiro!`)
    process.exit(1)
  }

  const baseHtml = fs.readFileSync(templatePath, 'utf-8')
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('⚠️ VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY ausentes; mantendo o build SPA sem pré-renderização de catálogo.')
    return
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

  let totalGenerated = 0

  // 1. PRODUTOS (URLs NA RAIZ: /{slug})
  {
    // The public Site is deliberately restricted to this sanitized view; the
    // build must use the same source instead of bypassing RLS on raw tables.
    const { data: storefrontRows, error: storefrontErr } = await supabase
      .from('storefront_products')
      .select('*')

    if (storefrontErr) throw storefrontErr

    if (storefrontRows && storefrontRows.length > 0) {
      for (const row of storefrontRows) {
        // A view pode ser canônica ({ product, store_meta }) ou achatada.
        const isCanonical = row.product && typeof row.product === 'object'
        const p = isCanonical ? row.product : row
        const meta = isCanonical
          ? (row.store_meta || {})
          : {
              slug: row.slug,
              sale_price: row.site_price,
              promotional_price: row.promo_price,
              store_description: row.description,
              short_description: row.description,
            }
        if (!meta.slug) continue
        if (!p || String(p.status || '').toLowerCase() === 'inactive') continue

        const slug = meta.slug
        const url = `${SITE_URL}/${slug}`
        const title = `${p.name} — Tambli Ferramentas`
        const rawDesc = meta.store_description || meta.short_description || p.notes || p.name
        const desc = (rawDesc || '').replace(/<[^>]*>?/gm, '').trim().slice(0, 160) || `${p.name} com qualidade profissional na Tambli.`
        
        let allImages = []
        if (p.images && Array.isArray(p.images)) {
          allImages = p.images.filter(img => typeof img === 'string' && img.startsWith('http'))
        }
        if (p.image_url && !allImages.includes(p.image_url)) allImages.push(p.image_url)
        const image = allImages[0] || 'https://tambli.com.br/tambli-logo.png'

        const price = Number(meta.promotional_price || meta.sale_price || p.price || 0)
        const brandName = p.brand || 'Tambli'
        const categoryName = p.category || 'Ferramentas'

        const productSchema = {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: p.name,
          description: desc,
          image: allImages.length ? allImages : [image],
          url,
          sku: p.sku || p.id,
          brand: { '@type': 'Brand', name: brandName },
          offers: {
            '@type': 'Offer',
            url,
            priceCurrency: 'BRL',
            price: price.toFixed(2),
            availability: (p.stock_quantity ?? p.stock ?? 1) > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@type': 'Organization', name: 'Tambli Ferramentas' }
          }
        }

      const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Tambli', item: SITE_URL },
          { '@type': 'ListItem', position: 2, name: categoryName, item: `${SITE_URL}/categoria/${slugify(categoryName)}` },
          { '@type': 'ListItem', position: 3, name: p.name, item: url }
        ]
      }

      const head = generateHeadTags({
        title,
        description: desc,
        url,
        image,
        ogType: 'product',
        schemas: [productSchema, breadcrumbSchema]
      })

      const semanticFallback = `
        <main style="max-width: 1200px; margin: 0 auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
          <nav aria-label="Breadcrumb" style="font-size: 14px; margin-bottom: 20px; color: #666;">
            <a href="/" style="color: #0071e3; text-decoration: none;">Início</a> &gt;
            <a href="/categoria/${slugify(categoryName)}" style="color: #0071e3; text-decoration: none;">${escapeHtml(categoryName)}</a> &gt;
            <span>${escapeHtml(p.name)}</span>
          </nav>
          <article>
            <h1 style="font-size: 32px; font-weight: 700; color: #1d1d1f; margin-bottom: 12px;">${escapeHtml(p.name)}</h1>
            <p style="font-size: 16px; color: #86868b; margin-bottom: 24px;">SKU: ${escapeHtml(p.sku || p.id)} | Marca: ${escapeHtml(brandName)}</p>
            <div style="font-size: 28px; font-weight: 600; color: #1d1d1f; margin-bottom: 20px;">
              R$ ${Number(price).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <div style="font-size: 16px; line-height: 1.6; color: #333; margin-bottom: 30px;">
              <p>${escapeHtml(p.description || desc)}</p>
            </div>
          </article>
        </main>
      `

      const html = injectIntoTemplate(baseHtml, head, semanticFallback)
      writeStaticRoute(slug, html)
      totalGenerated++
    }
    }
    console.log(`✅ ${totalGenerated} produtos pré-renderizados em dist/[slug]/index.html`)
  }

  // 2. CATEGORIAS (/categoria/[slug])
  {
    const { data: categories, error } = await supabase
      .from('store_categories')
      .select('id, name, slug, parent_id, status')
      .eq('status', 'active')
    if (error) throw new Error(`Falha ao consultar categorias: ${error.message}`)

    const parentMap = new Map()
    categories?.forEach(c => parentMap.set(c.id, c.slug))

    let catCount = 0
    for (const c of categories || []) {
      if (!c.slug) continue
      const isSub = c.parent_id && parentMap.has(c.parent_id)
      const parentSlug = isSub ? parentMap.get(c.parent_id) : null
      const catPath = parentSlug ? `categoria/${parentSlug}/${c.slug}` : `categoria/${c.slug}`
      const fullUrl = `${SITE_URL}/${catPath}`
      const title = `${c.name} — Ferramentas e Equipamentos Profissionais | Tambli`
      const desc = `Confira a linha completa de ${c.name} na Tambli. Equipamentos de alto rendimento, procedência garantida e suporte oficial.`

      const catSchema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: c.name,
        url: fullUrl,
        description: desc
      }

      const breadcrumb = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Tambli', item: SITE_URL },
          ...(parentSlug ? [{ '@type': 'ListItem', position: 2, name: parentSlug.toUpperCase(), item: `${SITE_URL}/categoria/${parentSlug}` }] : []),
          { '@type': 'ListItem', position: parentSlug ? 3 : 2, name: c.name, item: fullUrl }
        ]
      }

      const head = generateHeadTags({
        title,
        description: desc,
        url: fullUrl,
        ogType: 'website',
        schemas: [catSchema, breadcrumb]
      })

      const semanticFallback = `
        <main style="max-width: 1200px; margin: 0 auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
          <nav aria-label="Breadcrumb" style="font-size: 14px; margin-bottom: 20px; color: #666;">
            <a href="/" style="color: #0071e3; text-decoration: none;">Início</a> &gt;
            <span>${escapeHtml(c.name)}</span>
          </nav>
          <header style="margin-bottom: 30px;">
            <h1 style="font-size: 32px; font-weight: 700; color: #1d1d1f; margin-bottom: 12px;">${escapeHtml(c.name)}</h1>
            <p style="font-size: 16px; color: #666; line-height: 1.6;">${escapeHtml(desc)}</p>
          </header>
        </main>
      `

      const html = injectIntoTemplate(baseHtml, head, semanticFallback)
      writeStaticRoute(catPath, html)
      catCount++
    }
    console.log(`✅ ${catCount} categorias pré-renderizadas em dist/categoria/...`)
  }

  // 3. PÁGINAS PRINCIPAIS (Home, Marcas, Lojas, Blog)
  const staticPages = [
    {
      path: 'marcas',
      title: 'Marcas Oficiais — Catálogo Completo | Tambli',
      desc: 'Explore todas as marcas oficiais e parceiras disponíveis no ecossistema Tambli com garantia de procedência.'
    },
    {
      path: 'lojas',
      title: 'Lojas e Vendedores Oficiais | Tambli Marketplace',
      desc: 'Compre diretamente de lojas e revendedores oficiais certificados no marketplace Tambli.'
    },
    {
      path: 'blog',
      title: 'Blog Tambli — Novidades, Guias Técnicos e Dicas de Ferramentas',
      desc: 'Guias de compra, análises de ferramentas, novidades da indústria e tutoriais práticos no Blog da Tambli.'
    }
  ]

  for (const sp of staticPages) {
    const fullUrl = `${SITE_URL}/${sp.path}`
    const head = generateHeadTags({
      title: sp.title,
      description: sp.desc,
      url: fullUrl,
      ogType: 'website'
    })
    const html = injectIntoTemplate(baseHtml, head)
    writeStaticRoute(sp.path, html)
  }

  console.log('🎉 [SEO Pré-render] Concluído com sucesso! Rastreadores receberão HTML completo.')
}

main().catch(err => {
  console.warn('⚠️ Pré-renderizador de SEO pulado (mantendo build SPA padrão):', err?.message || err)
})
