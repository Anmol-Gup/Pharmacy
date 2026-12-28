// Server-side helpers for the scripts. The service role key never reaches the browser.
import { createClient } from '@supabase/supabase-js'
import { existsSync } from 'node:fs'
import ws from 'ws'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see .env.example).')
  process.exit(1)
}
export const isLocal = /\/\/(127\.0\.0\.1|localhost)[:/]/.test(SUPABASE_URL)
export const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { transport: ws }, // Node 20 has no built-in WebSocket
})

export const must = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

export async function findUser(email) {
  for (let page = 1; ; page++) {
    const { users } = must(await admin.auth.admin.listUsers({ page, perPage: 200 }))
    const user = users.find((u) => u.email === email.toLowerCase())
    if (user || users.length < 200) return user
  }
}
