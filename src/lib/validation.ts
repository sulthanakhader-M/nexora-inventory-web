export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

interface NumberRules { decimals: number; positive?: boolean; required?: boolean }

/** Returns an error message, or null when the text is a valid number for the rules. */
export function checkNumber(value: string, label: string, rules: NumberRules): string | null {
  const v = value.trim()
  if (v === '') return rules.required ? `${label} is required.` : null
  if (!/^-?\d+(\.\d+)?$/.test(v)) return `${label} must be a number.`
  const n = Number(v)
  if (n < 0) return `${label} cannot be negative.`
  if (rules.positive && n <= 0) return `${label} must be greater than zero.`
  const dec = v.includes('.') ? v.split('.')[1].length : 0
  if (dec > rules.decimals) return `${label} allows at most ${rules.decimals} decimal places.`
  if (n >= 100000000000) return `${label} is too large.`
  return null
}

export const numOrNull = (v: string): number | null => (v.trim() === '' ? null : Number(v))
export const textOrNull = (v: string): string | null => (v.trim() === '' ? null : v.trim())
