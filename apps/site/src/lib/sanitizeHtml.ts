const ALLOWED_TAGS = new Set([
  'a', 'b', 'blockquote', 'br', 'code', 'del', 'div', 'em', 'figcaption',
  'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li',
  'ol', 'p', 'pre', 's', 'small', 'span', 'strong', 'sub', 'sup', 'table',
  'tbody', 'td', 'th', 'thead', 'tr', 'u', 'ul'
])

const ALLOWED_ATTRIBUTES = new Set([
  'alt', 'class', 'colspan', 'height', 'href', 'rel', 'rowspan', 'src',
  'target', 'title', 'width'
])

function isSafeUrl(value: string, attribute: string): boolean {
  const normalized = value.trim()
  if (!normalized || normalized.startsWith('#') || normalized.startsWith('/')) return true
  try {
    const url = new URL(normalized, window.location.origin)
    if (attribute === 'src') return url.protocol === 'https:' || url.protocol === 'http:'
    return ['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)
  } catch {
    return false
  }
}

/**
 * Sanitizes editor-managed rich text before it reaches an HTML sink. Keep the
 * allow-list small: editor content must never execute code, embed documents,
 * set arbitrary CSS, or install DOM event handlers in the public storefront.
 */
export function sanitizeHtml(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || typeof window === 'undefined') return ''

  const template = document.createElement('template')
  template.innerHTML = value
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_ELEMENT)
  const elements: Element[] = []
  while (walker.nextNode()) elements.push(walker.currentNode as Element)

  for (const element of elements) {
    const tag = element.tagName.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) {
      // Script-like elements are removed entirely; harmless wrappers are
      // unwrapped so their readable content is retained.
      if (['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'svg', 'math'].includes(tag)) {
        element.remove()
      } else {
        element.replaceWith(...Array.from(element.childNodes))
      }
      continue
    }

    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (!ALLOWED_ATTRIBUTES.has(name) || name.startsWith('on') || name === 'style') {
        element.removeAttribute(attribute.name)
        continue
      }
      if ((name === 'href' || name === 'src') && !isSafeUrl(attribute.value, name)) {
        element.removeAttribute(attribute.name)
      }
    }

    if (tag === 'a' && element.getAttribute('target') === '_blank') {
      element.setAttribute('rel', 'noopener noreferrer')
    }
  }

  return template.innerHTML
}

export function sanitizeCss(value: unknown): string {
  if (typeof value !== 'string') return ''
  // Generated layout CSS may use ordinary selectors and media queries. Block
  // executable/importing constructs and keep the output inert when detected.
  return /(@import|expression\s*\(|url\s*\(|-moz-binding|behavior\s*:|<\/style)/i.test(value) ? '' : value
}
