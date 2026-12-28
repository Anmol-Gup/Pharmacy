import { Link } from 'react-router-dom'

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <p className="text-sm font-semibold text-brand-600">Private software demo</p>
      <h1 className="mt-2 text-3xl font-bold text-slate-900 sm:text-4xl">Pharmacy transparency pages, opened by QR code</h1>
      <p className="mt-4 text-slate-600">
        Customers scan a code at the counter to see the pharmacy's licence details, registered pharmacist and medicine stock.
        Owners keep it up to date from a dashboard.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link className="btn btn-primary" to="/demo">
          View the demo pharmacy
        </Link>
        <Link className="btn btn-outline" to="/demo/owner">
          Try the owner demo
        </Link>
        <Link className="btn btn-outline" to="/admin">
          Owner sign in
        </Link>
      </div>
      <p className="mt-10 border-t border-slate-200 pt-4 text-sm text-slate-500">
        Not an official government portal. Not government-approved, and using it does not guarantee legal compliance.
      </p>
    </main>
  )
}
