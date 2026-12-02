import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './components/ui/Toast'
import { queryClient } from './lib/queryClient'
import './index.css'

// Supabase puts type=invite / type=recovery in the link's hash. Remember it before the
// client clears the hash, so the user is sent to "choose a password" instead of the dashboard.
const hash = window.location.hash
if (hash.includes('type=invite') || hash.includes('type=recovery')) {
  sessionStorage.setItem('nexora_set_password', '1')
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)
