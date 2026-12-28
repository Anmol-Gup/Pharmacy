import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16 text-slate-500">
      <span className="size-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      {label}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center">
      <p className="font-semibold text-slate-700">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p>{message}</p>
      {onRetry && (
        <button className="btn btn-outline mt-3" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function Notice({ tone, children }: { tone: 'success' | 'warning' | 'info'; children: ReactNode }) {
  const tones = {
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    info: 'border-sky-200 bg-sky-50 text-sky-900',
  }
  return (
    <div role="status" className={`rounded-lg border px-4 py-3 text-sm ${tones[tone]}`}>
      {children}
    </div>
  )
}

export function DemoBanner() {
  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
      <strong>DEMO DATA.</strong> Fictional pharmacy, licence and medicines. This is not verified stock.
    </div>
  )
}

export function Field(props: {
  label: string
  error?: string
  hint?: string
  children: (a: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const note = props.error || props.hint
  return (
    <div>
      <label className="label" htmlFor={id}>
        {props.label}
      </label>
      {props.children({ id, 'aria-invalid': !!props.error, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={`mt-1 text-sm ${props.error ? 'text-red-700' : 'text-slate-500'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

/** Native dialog: traps focus and closes on Escape. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      className="m-auto max-h-[90vh] w-[min(36rem,calc(100%-2rem))] overflow-y-auto rounded-xl p-5 shadow-xl backdrop:bg-slate-900/50"
    >
      <h2 id={titleId} className="mb-4 text-lg font-bold">
        {title}
      </h2>
      {children}
    </dialog>
  )
}

export function Confirm(props: {
  title: string
  message: string
  action: string
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal title={props.title} onClose={props.onClose}>
      <p className="text-sm text-slate-600">{props.message}</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <button className="btn btn-outline" onClick={props.onClose} disabled={busy}>
          Cancel
        </button>
        <button
          className="btn btn-danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await props.onConfirm()
              props.onClose()
            } catch (e) {
              setError((e as Error).message)
              setBusy(false)
            }
          }}
        >
          {busy ? 'Please wait…' : props.action}
        </button>
      </div>
    </Modal>
  )
}

export const PAGE_SIZE = 8

export function usePaged<T>(rows: T[], resetKey: string) {
  const [state, setState] = useState({ page: 1, key: resetKey })
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = Math.min(state.key === resetKey ? state.page : 1, pages)
  return {
    page,
    pages,
    total: rows.length,
    visible: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    go: (n: number) => setState({ page: n, key: resetKey }),
  }
}

export function Pagination({ page, pages, total, go }: { page: number; pages: number; total: number; go: (n: number) => void }) {
  if (!total) return null
  return (
    <nav aria-label="Pagination" className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <span className="text-slate-500">
        {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
      </span>
      <span className="flex items-center gap-2">
        <button className="btn btn-outline" disabled={page <= 1} onClick={() => go(page - 1)}>
          Previous
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button className="btn btn-outline" disabled={page >= pages} onClick={() => go(page + 1)}>
          Next
        </button>
      </span>
    </nav>
  )
}

export const StockBadge = ({ available }: { available: boolean }) => (
  <span
    className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${available ? 'bg-brand-100 text-brand-700' : 'bg-red-100 text-red-800'}`}
  >
    {available ? 'Available' : 'Out of Stock'}
  </span>
)
