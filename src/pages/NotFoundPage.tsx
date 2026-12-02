import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-2 py-20 text-center">
      <h1 className="text-lg font-semibold text-slate-800">Page not found</h1>
      <p className="text-sm text-slate-500">The page you are looking for does not exist.</p>
      <Link to="/" className="text-sm font-medium text-indigo-600 hover:underline">Go to dashboard</Link>
    </div>
  )
}
