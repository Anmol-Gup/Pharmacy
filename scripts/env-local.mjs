// Writes .env.local from the running local Supabase stack.
import { execSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'

if (existsSync('.env.local') && !process.argv.includes('--force')) {
  console.log('.env.local already exists; left unchanged (use --force to overwrite).')
  process.exit(0)
}
const out = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const vars = Object.fromEntries([...out.matchAll(/^([A-Z0-9_]+)="?(.*?)"?$/gm)].map((m) => [m[1], m[2]]))
writeFileSync(
  '.env.local',
  [
    'VITE_SUPABASE_URL=/supabase',
    `VITE_SUPABASE_ANON_KEY=${vars.ANON_KEY}`,
    'VITE_PUBLIC_SITE_URL=',
    `SUPABASE_URL=${vars.API_URL}`,
    `SUPABASE_SERVICE_ROLE_KEY=${vars.SERVICE_ROLE_KEY}`,
    '',
  ].join('\n'),
)
console.log('Wrote .env.local')
