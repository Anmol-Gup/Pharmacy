import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { ErrorState, Loading, Notice } from '../../components/ui'
import { publicUrl } from '../../lib/supabase'
import { useAdmin } from './Dashboard'

export default function Qr() {
  const { pharmacy, base } = useAdmin()
  const url = publicUrl(pharmacy.slug)
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(url)

  useEffect(() => {
    QRCode.toDataURL(url, { width: 1024, margin: 4, errorCorrectionLevel: 'M' }).then(setImage, () => setError('Could not create the QR code.'))
  }, [url])

  return (
    <>
      <h1 className="text-xl font-bold">QR code</h1>
      {base === '/demo/owner' && <Notice tone="info">Scanning this opens the original demo page, without the changes you made here.</Notice>}
      {!pharmacy.published && <Notice tone="warning">Your page is not published yet. Customers who scan this will see “Pharmacy not found”.</Notice>}
      {local && (
        <Notice tone="warning">
          This code points to this computer only, so a phone cannot open it. Open the dashboard on your network address or set VITE_PUBLIC_SITE_URL before printing.
        </Notice>
      )}
      {error && <ErrorState message={error} />}
      {!image && !error ? (
        <Loading />
      ) : (
        image && (
          <div className="grid gap-4 md:grid-cols-[1fr_auto]">
            <div id="poster" className="card mx-auto w-full max-w-md text-center">
              <p className="text-3xl font-bold text-slate-900">{pharmacy.name}</p>
              <p className="mt-2 text-slate-600">Scan to see licence details, pharmacist and medicine stock</p>
              <img src={image} alt={`QR code for ${url}`} className="mx-auto my-4 w-full max-w-80" />
              <p className="font-mono text-sm break-all">{url}</p>
              {pharmacy.is_demo && <p className="mt-3 text-sm font-bold text-amber-800">DEMO DATA · NOT A REAL PHARMACY</p>}
            </div>
            <div className="flex flex-col gap-3">
              <a className="btn btn-primary" href={image} download={`${pharmacy.slug}-qr.png`}>Download PNG</a>
              <button className="btn btn-outline" onClick={() => window.print()}>Print counter poster</button>
              {base === '/admin' && <a className="btn btn-outline" href={url} target="_blank" rel="noreferrer">Open public page</a>}
            </div>
          </div>
        )
      )}
    </>
  )
}
