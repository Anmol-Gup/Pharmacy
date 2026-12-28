// Tests always target the local stack, whatever .env.local points to. Import this first.
import { localEnv } from '../scripts/local-status.mjs'

Object.assign(process.env, localEnv(), { DEMO_EMAIL: '', DEMO_PASSWORD: '' })
