import { NavLink } from 'react-router-dom'
import { X } from 'lucide-react'
import { NAV } from '../../config/nav'
import { isBuilt } from '../../config/builtRoutes'
import { useAuth, useCompany } from '../../context/AuthContext'

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { canAny } = useAuth()
  const { company } = useCompany()

  const groups = NAV
    .map((g) => ({ ...g, items: g.items.filter((i) => isBuilt(i.path) && canAny(i.anyOf)) }))
    .filter((g) => g.items.length > 0)

  return (
    <>
      {open && <div className="no-print fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={onClose} />}
      <aside className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">N</span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-900">Nexora Inventory</p>
              <p className="max-w-[9rem] truncate text-[11px] text-slate-500">{company.name}</p>
            </div>
          </div>
          <button aria-label="Close menu" className="text-slate-400 lg:hidden" onClick={onClose}><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {groups.map((g) => (
            <div key={g.title} className="mb-5">
              <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.title}</p>
              {g.items.map((item) => (
                <NavLink key={item.path} to={item.path} end={item.path === '/'} onClick={onClose}
                  className={({ isActive }) => `flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
    </>
  )
}
