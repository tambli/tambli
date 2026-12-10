import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

export function vitePluginUnifiedProducts() {
  const currentDir = path.dirname(fileURLToPath(import.meta.url))
  const dataFilePath = path.resolve(currentDir, 'unified_products.json')

  function readProducts() {
    try {
      if (fs.existsSync(dataFilePath)) {
        const content = fs.readFileSync(dataFilePath, 'utf-8')
        return JSON.parse(content)
      }
    } catch (e) {
      console.warn('[vitePluginUnifiedProducts] Erro ao ler produtos:', e)
    }
    return []
  }

  function writeProducts(prods: any[]) {
    try {
      const dir = path.dirname(dataFilePath)
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(dataFilePath, JSON.stringify(prods, null, 2), 'utf-8')
    } catch (e) {
      console.error('[vitePluginUnifiedProducts] Erro ao salvar produtos:', e)
    }
  }

  return {
    name: 'vite-plugin-unified-products',
    configureServer(server: any) {
      server.middlewares.use('/api/unified-products', (req: any, res: any, next: any) => {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.statusCode = 200
          res.end()
          return
        }

        if (req.method === 'GET') {
          const prods = readProducts()
          res.setHeader('Content-Type', 'application/json')
          res.statusCode = 200
          res.end(JSON.stringify(prods))
          return
        }

        if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk: any) => { body += chunk })
          req.on('end', () => {
            try {
              const newProd = JSON.parse(body)
              const prods = readProducts()
              const index = prods.findIndex((p: any) => p.id === newProd.id || (p.sku && p.sku === newProd.sku))
              if (index >= 0) {
                prods[index] = { ...prods[index], ...newProd, updated_at: new Date().toISOString() }
              } else {
                prods.unshift({ ...newProd, created_at: newProd.created_at || new Date().toISOString() })
              }
              writeProducts(prods)
              res.setHeader('Content-Type', 'application/json')
              res.statusCode = 200
              res.end(JSON.stringify({ success: true, count: prods.length, product: newProd }))
            } catch (err) {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'JSON inválido' }))
            }
          })
          return
        }

        next()
      })
    }
  }
}
