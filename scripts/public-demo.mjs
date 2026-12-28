// Shares or unshares the demo login:  node scripts/public-demo.mjs on|off|reset
import { admin, must } from './admin.mjs'

const action = process.argv[2]
if (!['on', 'off', 'reset'].includes(action)) {
  console.error('Usage: node scripts/public-demo.mjs on|off|reset')
  process.exit(1)
}
if (action === 'reset') must(await admin.rpc('reset_public_demo'))
else must(await admin.rpc('set_public_demo', { page: 'sharma', enabled: action === 'on' }))
console.log(
  { on: 'Public demo on. The current data is restored every hour.', off: 'Public demo off.', reset: 'Demo data restored.' }[action],
)
