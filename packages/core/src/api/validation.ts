/* ==========================================================================
   Tambli MONOREPO — FAIL-FAST REQUEST VALIDATOR
   Validações de entrada rápidas, sem acoplamento e com parada imediata.
   ========================================================================== */

import type { ApiErrorDetail } from './response'

export type ValidationRule<T = unknown> = (value: T, fieldName: string, allData: Record<string, unknown>) => string | null | undefined

export interface ValidationSchema {
  [fieldName: string]: ValidationRule<any>[] | ValidationRule<any>
}

export interface ValidationResult<T = Record<string, unknown>> {
  valid: boolean
  errors: ApiErrorDetail[]
  data?: T
}

export const Rules = {
  required(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val === undefined || val === null || val === '') {
        return customMessage || `O campo '${field}' é obrigatório.`
      }
      return null
    }
  },

  string(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val !== undefined && val !== null && typeof val !== 'string') {
        return customMessage || `O campo '${field}' deve ser uma string.`
      }
      return null
    }
  },

  number(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val !== undefined && val !== null && (typeof val !== 'number' || isNaN(val))) {
        return customMessage || `O campo '${field}' deve ser um número válido.`
      }
      return null
    }
  },

  positiveNumber(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val !== undefined && val !== null && (typeof val !== 'number' || isNaN(val) || val <= 0)) {
        return customMessage || `O campo '${field}' deve ser um número maior que zero.`
      }
      return null
    }
  },

  nonNegativeNumber(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val !== undefined && val !== null && (typeof val !== 'number' || isNaN(val) || val < 0)) {
        return customMessage || `O campo '${field}' deve ser um número maior ou igual a zero.`
      }
      return null
    }
  },

  email(customMessage?: string): ValidationRule {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return (val, field) => {
      if (val && typeof val === 'string' && !emailRegex.test(val.trim())) {
        return customMessage || `O campo '${field}' deve conter um e-mail válido.`
      }
      return null
    }
  },

  cpfOrCnpj(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (!val) return null
      const clean = String(val).replace(/\D/g, '')
      if (clean.length !== 11 && clean.length !== 14) {
        return customMessage || `O campo '${field}' deve conter um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.`
      }
      return null
    }
  },

  oneOf<V extends string | number>(allowedValues: readonly V[], customMessage?: string): ValidationRule {
    return (val, field) => {
      if (val !== undefined && val !== null && !allowedValues.includes(val as V)) {
        return customMessage || `O campo '${field}' deve ser um dos valores: ${allowedValues.join(', ')}.`
      }
      return null
    }
  },

  arrayNotEmpty(customMessage?: string): ValidationRule {
    return (val, field) => {
      if (!Array.isArray(val) || val.length === 0) {
        return customMessage || `O campo '${field}' deve ser uma lista não vazia.`
      }
      return null
    }
  }
}

/**
 * Validador fail-fast para bodies, query params e headers
 */
export function validateRequest<T = Record<string, unknown>>(
  input: unknown,
  schema: ValidationSchema
): ValidationResult<T> {
  const errors: ApiErrorDetail[] = []
  const data = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>

  for (const [field, ruleSet] of Object.entries(schema)) {
    const rules = Array.isArray(ruleSet) ? ruleSet : [ruleSet]
    const value = data[field]

    for (const rule of rules) {
      const errorMsg = rule(value, field, data)
      if (errorMsg) {
        errors.push({
          field,
          message: errorMsg,
          code: 'VALIDATION_ERROR'
        })
        break // Para na primeira violação desse campo específico (fail-fast por campo)
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors }
  }

  return { valid: true, errors: [], data: data as T }
}
