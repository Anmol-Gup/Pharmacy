// Connection values of the running local Supabase stack.
import { execSync } from 'node:child_process'

export function localEnv() {
  const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const vars = Object.fromEntries([...out.matchAll(/^([A-Z0-9_]+)="?(.*?)"?$/gm)].map((m) => [m[1], m[2]]))
  return {
    VITE_SUPABASE_URL: '/supabase',
    VITE_SUPABASE_PUBLISHABLE_KEY: vars.PUBLISHABLE_KEY,
    VITE_PUBLIC_SITE_URL: '',
    SUPABASE_URL: vars.API_URL,
    SUPABASE_SECRET_KEY: vars.SECRET_KEY,
  }
}
