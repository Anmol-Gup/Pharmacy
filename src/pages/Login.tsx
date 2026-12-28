import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Field } from '../components/ui'
import { supabase } from '../lib/supabase'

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
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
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
      <div className="mt-6 border-t border-slate-200 pt-5">
        <Link className="btn btn-outline w-full" to="/demo/owner">Try the owner demo</Link>
        <p className="mt-2 text-sm text-slate-500">No sign-in needed. Changes stay in your browser.</p>
      </div>
    </main>
  )
}
