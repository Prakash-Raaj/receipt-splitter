import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from './supabase'

const NAME_KEY = 'tabtap:name'

type AuthState = {
  user: User | null
  name: string
  loading: boolean
  error: string | null
  setName: (name: string) => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [name, setNameState] = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabaseConfigured) {
      setError('Supabase is not configured. Copy .env.example to .env.local and fill it in.')
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      let u = data.session?.user ?? null
      if (!u) {
        const res = await supabase.auth.signInAnonymously()
        if (res.error) {
          if (!cancelled) setError(res.error.message)
        }
        u = res.data.user
      }
      if (cancelled) return
      setUser(u)
      // Recover name from metadata if localStorage was cleared
      const metaName = u?.user_metadata?.display_name as string | undefined
      if (metaName && !localStorage.getItem(NAME_KEY)) {
        localStorage.setItem(NAME_KEY, metaName)
        setNameState(metaName)
      }
      setLoading(false)
    })()
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [])

  const setName = useCallback(async (n: string) => {
    const clean = n.trim().slice(0, 30)
    localStorage.setItem(NAME_KEY, clean)
    setNameState(clean)
    await supabase.auth.updateUser({ data: { display_name: clean } })
  }, [])

  return (
    <AuthContext.Provider value={{ user, name, loading, error, setName }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
