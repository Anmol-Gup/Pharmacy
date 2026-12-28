import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const configured = Boolean(url && key)

// A relative URL such as "/supabase" goes through the Vite proxy.
export const supabase = createClient(
  configured ? new URL(url, window.location.origin).href.replace(/\/$/, '') : 'http://not-configured.invalid',
  key || 'not-configured',
)

export const PHOTO_BUCKET = 'pharmacist-photos'
export const photoUrl = (path: string | null) =>
  // The private demo keeps its photograph inline.
  path?.startsWith('data:') ? path : path ? supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl : null

export const siteUrl = () => (import.meta.env.VITE_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, '')
export const publicUrl = (slug: string) => `${siteUrl()}/${slug}`
