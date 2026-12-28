import { useState } from 'react'
import { Field } from '../components/ui'
import { supabase } from '../lib/supabase'

// One-click demo sign-in. Always on against local Supabase. On a hosted site it needs both variables,
// which makes that login public: run "npm run demo:public -- on" first.
const local = import.meta.env.VITE_SUPABASE_URL === '/supabase'
const demoEmail = import.meta.env.VITE_DEMO_EMAIL || (local ? 'owner@sharma-demo.example' : '')
const demoPassword = import.meta.env.VITE_DEMO_PASSWORD || (local ? 'Demo@12345' : '')

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const next = {
      email: /^\S+@\S+\.\S+$/.test(email.trim()) ? undefined : 'Enter a valid email address.',
      password: password ? undefined : 'Enter your password.',
    }
    setErrors(next)
    if (next.email || next.password) return
    await signIn(email.trim(), password)
  }

  async function signIn(address: string, secret: string) {
    setBusy(true)
    setErrors({})
    const { error } = await supabase.auth.signInWithPassword({ email: address, password: secret })
    if (error) {
      setErrors({ form: error.status === 400 ? 'Email or password is incorrect.' : 'Sign in failed. Please try again.' })
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-bold text-slate-900">Owner sign in</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">Manage your pharmacy page and stock.</p>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label="Email" error={errors.email}>
          {(a) => <input {...a} type="email" autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} />}
        </Field>
        <Field label="Password" error={errors.password}>
          {(a) => <input {...a} type="password" autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        {errors.form && <p role="alert" className="text-sm text-red-700">{errors.form}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      {demoEmail && demoPassword && (
        <div className="mt-6 border-t border-slate-200 pt-5">
          <button type="button" className="btn btn-outline w-full" disabled={busy} onClick={() => signIn(demoEmail, demoPassword)}>
            Try the owner demo
          </button>
          <p className="mt-2 text-sm text-slate-500">Uses a fictional pharmacy. Add, edit or delete medicines freely.</p>
        </div>
      )}
    </main>
  )
}
