import { useState } from 'react'
import { Field } from '../../components/ui'
import { fail } from '../../lib/data'
import { PHOTO_BUCKET, photoUrl, supabase } from '../../lib/supabase'
import { checkProfile, type Errors, type ProfileInput } from '../../lib/validate'
import { useAdmin } from './Layout'

/** Re-encoding through a canvas shrinks the file and drops camera metadata such as location. */
async function toJpeg(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Choose a JPG, PNG or WebP image.')
  if (file.size > 10 * 1024 * 1024) throw new Error('The image is larger than 10 MB.')
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a readable image.')
  })
  const scale = Math.min(1, 800 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the image.'))), 'image/jpeg', 0.88),
  )
}

export default function Profile() {
  const { pharmacy, publicDemo, reload, notify } = useAdmin()
  const [form, setForm] = useState<ProfileInput & { hospital_mode: boolean; published: boolean }>(() => ({
    ...pharmacy,
    drug_licences: [...pharmacy.drug_licences],
    extra_fields: pharmacy.extra_fields.map((f) => ({ ...f })),
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [processing, setProcessing] = useState(false)

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }))
  const preview = photo?.url ?? (removePhoto ? null : photoUrl(pharmacy.pharmacist_photo_path))

  const text = (key: 'name' | 'licence_holder' | 'address' | 'phone' | 'opening_hours' | 'pharmacist_name' | 'pharmacist_reg_no', label: string, multiline = false) => (
    <Field label={label} error={errors[key]}>
      {(a) =>
        multiline ? (
          <textarea {...a} className="input" rows={2} value={form[key]} onChange={(e) => set(key, e.target.value)} />
        ) : (
          <input {...a} className="input" value={form[key]} onChange={(e) => set(key, e.target.value)} />
        )
      }
    </Field>
  )

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (processing) return // the chosen photo is not ready yet
    const found = checkProfile(form)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    let uploaded: string | null = null
    try {
      let path = removePhoto ? null : pharmacy.pharmacist_photo_path
      if (photo) {
        uploaded = `${pharmacy.id}/pharmacist-${Date.now()}.jpg`
        fail((await supabase.storage.from(PHOTO_BUCKET).upload(uploaded, photo.blob, { contentType: 'image/jpeg' })).error)
        path = uploaded
      }
      const { data, error } = await supabase
        .from('pharmacies')
        .update({
          name: form.name.trim(),
          licence_holder: form.licence_holder.trim(),
          address: form.address.trim(),
          phone: form.phone.trim(),
          opening_hours: form.opening_hours.trim(),
          drug_licences: form.drug_licences.map((l) => l.trim()).filter(Boolean),
          pharmacist_name: form.pharmacist_name.trim(),
          pharmacist_reg_no: form.pharmacist_reg_no.trim(),
          extra_fields: form.extra_fields
            .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
            .filter((f) => f.label),
          hospital_mode: form.hospital_mode,
          published: form.published,
          pharmacist_photo_path: path,
        })
        .eq('id', pharmacy.id)
        .select('id')
      fail(error)
      if (!data?.length) throw new Error('Your changes were not saved. Sign in again and retry.')
      const old = pharmacy.pharmacist_photo_path
      if (old && old !== path) await supabase.storage.from(PHOTO_BUCKET).remove([old])
      setPhoto(null)
      setRemovePhoto(false)
      await reload()
      notify('Profile saved. The public page now shows these details.')
    } catch (err) {
      if (uploaded) await supabase.storage.from(PHOTO_BUCKET).remove([uploaded])
      setErrors({ form: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <section className="card">
        <h2 className="mb-4 font-bold">Pharmacy details</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {text('name', 'Pharmacy / firm name')}
          {text('licence_holder', 'Licence holder name')}
          {text('address', 'Licensed premises address', true)}
          {text('opening_hours', 'Opening hours', true)}
          {text('phone', 'Contact number')}
          <fieldset>
            <legend className="label">Drug licence number(s)</legend>
            <div className="space-y-2">
              {form.drug_licences.map((licence, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className="input"
                    aria-label={`Drug licence number ${i + 1}`}
                    aria-invalid={!!errors.drug_licences}
                    value={licence}
                    onChange={(e) => set('drug_licences', form.drug_licences.map((l, j) => (j === i ? e.target.value : l)))}
                  />
                  {form.drug_licences.length > 1 && (
                    <button type="button" className="btn-link" aria-label={`Remove licence ${i + 1}`} onClick={() => set('drug_licences', form.drug_licences.filter((_, j) => j !== i))}>
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
            {errors.drug_licences && <p className="mt-1 text-sm text-red-700">{errors.drug_licences}</p>}
            {form.drug_licences.length < 10 && (
              <button type="button" className="btn-link mt-1 px-0" onClick={() => set('drug_licences', [...form.drug_licences, ''])}>
                Add another licence
              </button>
            )}
          </fieldset>
        </div>
      </section>

      <section className="card">
        <h2 className="mb-4 font-bold">Registered pharmacist</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {text('pharmacist_name', 'Pharmacist name')}
          {text('pharmacist_reg_no', 'State Pharmacy Council registration number')}
          <div className="flex items-start gap-4 md:col-span-2">
            {preview ? (
              <img src={preview} alt="Pharmacist photograph preview" className="size-24 rounded-lg border object-cover" />
            ) : (
              <div className="flex size-24 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">No photo</div>
            )}
            {publicDemo ? (
              <p className="text-sm text-slate-500">Changing the photograph is switched off in the shared demo.</p>
            ) : (
            <div className="min-w-0">
              <Field label="Pharmacist photograph" error={errors.photo} hint="JPG, PNG or WebP. It is shown publicly.">
                {(a) => (
                  <input
                    {...a}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="w-full text-sm"
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setProcessing(true)
                      try {
                        const blob = await toJpeg(file)
                        setPhoto({ blob, url: URL.createObjectURL(blob) })
                        setRemovePhoto(false)
                        setErrors(({ photo: _, ...rest }) => rest)
                      } catch (err) {
                        e.target.value = ''
                        setErrors((x) => ({ ...x, photo: (err as Error).message }))
                      }
                      setProcessing(false)
                    }}
                  />
                )}
              </Field>
              {preview && (
                <button type="button" className="btn-link px-0" onClick={() => { setPhoto(null); setRemovePhoto(true) }}>
                  Remove photograph
                </button>
              )}
            </div>
            )}
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="font-bold">Extra disclosure fields</h2>
        <p className="mt-1 mb-3 text-sm text-slate-500">
          Confirm the exact requirements with your Drug Inspector. Add anything else you have been asked to display, such as a GSTIN.
        </p>
        <div className="space-y-3">
          {form.extra_fields.map((f, i) => (
            <div key={i} className="flex flex-col gap-2 sm:flex-row">
              {(['label', 'value'] as const).map((k) => (
                <input
                  key={k}
                  className={`input ${k === 'label' ? 'sm:w-64' : ''}`}
                  aria-label={`Extra field ${i + 1} ${k}`}
                  placeholder={k === 'label' ? 'Label' : 'Value'}
                  value={f[k]}
                  onChange={(e) => set('extra_fields', form.extra_fields.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))}
                />
              ))}
              <button type="button" className="btn-link" onClick={() => set('extra_fields', form.extra_fields.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
        </div>
        {errors.extra_fields && <p className="mt-2 text-sm text-red-700">{errors.extra_fields}</p>}
        {form.extra_fields.length < 10 && (
          <button type="button" className="btn-link mt-1 px-0" onClick={() => set('extra_fields', [...form.extra_fields, { label: '', value: '' }])}>
            Add a field
          </button>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Page settings</h2>
        {(
          [
            ['published', 'Publish the public page', 'I have checked these details and want customers to see them.'],
            ['hospital_mode', 'Hospital pharmacy mode', 'Shows Purchase Price (PTR) and Patient Price (PTC) publicly.'],
          ] as const
        ).map(([key, label, hint]) => (
          <label key={key} className="flex cursor-pointer gap-3">
            <input type="checkbox" className="mt-1 size-5 accent-emerald-700" checked={form[key]} onChange={(e) => set(key, e.target.checked)} />
            <span>
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-sm text-slate-500">{hint}</span>
            </span>
          </label>
        ))}
      </section>

      {Object.keys(errors).length > 0 && (
        <p role="alert" className="text-sm text-red-700">{errors.form ?? 'Please fix the highlighted fields.'}</p>
      )}
      <button className="btn btn-primary w-full sm:w-auto" disabled={busy || processing}>{processing ? 'Preparing photo…' : busy ? 'Saving…' : 'Save profile'}</button>
    </form>
  )
}
