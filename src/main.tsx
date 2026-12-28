import { Analytics } from '@vercel/analytics/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { Empty, ErrorState } from './components/ui'
import './index.css'
import { configured } from './lib/supabase'
import Import from './pages/admin/Import'
import AdminLayout from './pages/admin/Layout'
import Medicines from './pages/admin/Medicines'
import Overview from './pages/admin/Overview'
import Profile from './pages/admin/Profile'
import Qr from './pages/admin/Qr'
import DemoRoot, { DemoCustomer, DemoDashboard } from './pages/Demo'
import Home from './pages/Home'
import PublicPharmacy from './pages/PublicPharmacy'

const NotFound = () => (
  <main className="mx-auto max-w-xl px-4 py-16">
    <Empty title="Page not found">
      <Link className="btn-link" to="/">Go to the home page</Link>
    </Empty>
  </main>
)

// Links and printed QR codes from before addresses were shortened keep working.
const RENAMED: Record<string, string> = { 'sharma-medical-store': 'sharma' }
function OldLink() {
  const { slug = '' } = useParams()
  return <Navigate to={`/${RENAMED[slug] ?? slug}`} replace />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/demo" element={<DemoCustomer />} />
          <Route path="/demo/owner" element={<DemoRoot />}>
            <Route element={<DemoDashboard />}>
              <Route index element={<Overview />} />
              <Route path="profile" element={<Profile />} />
              <Route path="medicines" element={<Medicines />} />
              <Route path="import" element={<Import />} />
              <Route path="qr" element={<Qr />} />
            </Route>
          </Route>
          <Route path="/demo/preview" element={<Navigate to="/demo" replace />} />
          <Route path="/sharma" element={<Navigate to="/demo" replace />} />
          <Route path="/pharmacy/:slug" element={<OldLink />} />
          <Route path="/:slug" element={<PublicPharmacy />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Overview />} />
            <Route path="profile" element={<Profile />} />
            <Route path="medicines" element={<Medicines />} />
            <Route path="import" element={<Import />} />
            <Route path="qr" element={<Qr />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    ) : (
      <main className="mx-auto max-w-xl p-6">
        <ErrorState message="Supabase is not configured. Run “npm run env:local” or fill in .env.local (see README)." />
      </main>
    )}
    {/* Counts page views on Vercel; does nothing useful elsewhere, so it is left out of local runs. */}
    {import.meta.env.PROD && <Analytics />}
  </StrictMode>,
)
