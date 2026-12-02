import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

const base = 'block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500'
const ok = 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
const bad = 'border-red-400 focus:border-red-500 focus:ring-red-200'

function Wrap({ label, error, hint, required, id, children }: { label?: string; error?: string; hint?: string; required?: boolean; id: string; children: ReactNode }) {
  return (
    <div>
      {label && <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">{label}{required && <span className="text-red-500"> *</span>}</label>}
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

interface TextProps extends InputHTMLAttributes<HTMLInputElement> { label?: string; error?: string; hint?: string }
export const TextField = forwardRef<HTMLInputElement, TextProps>(function TextField({ label, error, hint, id, required, className = '', ...rest }, ref) {
  const fid = id ?? rest.name ?? label ?? 'field'
  return (
    <Wrap label={label} error={error} hint={hint} required={required} id={fid}>
      <input ref={ref} id={fid} required={required} aria-invalid={!!error} className={`${base} ${error ? bad : ok} ${className}`} {...rest} />
    </Wrap>
  )
})

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> { label?: string; error?: string; hint?: string }
export const SelectField = forwardRef<HTMLSelectElement, SelectProps>(function SelectField({ label, error, hint, id, required, className = '', children, ...rest }, ref) {
  const fid = id ?? rest.name ?? label ?? 'select'
  return (
    <Wrap label={label} error={error} hint={hint} required={required} id={fid}>
      <select ref={ref} id={fid} required={required} aria-invalid={!!error} className={`${base} ${error ? bad : ok} ${className}`} {...rest}>{children}</select>
    </Wrap>
  )
})

interface AreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; error?: string; hint?: string }
export const TextAreaField = forwardRef<HTMLTextAreaElement, AreaProps>(function TextAreaField({ label, error, hint, id, required, className = '', ...rest }, ref) {
  const fid = id ?? rest.name ?? label ?? 'textarea'
  return (
    <Wrap label={label} error={error} hint={hint} required={required} id={fid}>
      <textarea ref={ref} id={fid} required={required} aria-invalid={!!error} rows={3} className={`${base} ${error ? bad : ok} ${className}`} {...rest} />
    </Wrap>
  )
})
