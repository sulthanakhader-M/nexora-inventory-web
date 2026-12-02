import { Link } from 'react-router-dom'
import { LogOut, Menu } from 'lucide-react'
import { useAuth, useCompany } from '../../context/AuthContext'
import { Badge } from '../ui/Feedback'

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { session, signOut, isPlatformAdmin } = useAuth()
  const { role } = useCompany()
  return (
    <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4">
      <button aria-label="Open menu" onClick={onMenu} className="rounded p-1 text-slate-600 hover:bg-slate-100 lg:hidden"><Menu className="h-5 w-5" /></button>
      <span className="hidden lg:block" />
      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="max-w-[14rem] truncate text-sm font-medium text-slate-800">{session?.user.email}</p>
        </div>
        {isPlatformAdmin && <Link to="/admin" className="text-sm font-medium text-indigo-600 hover:underline">Platform admin</Link>}
        {role && <Badge tone="blue">{role}</Badge>}
        <button onClick={() => void signOut()} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </header>
  )
}
