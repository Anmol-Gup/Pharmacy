# Pharmacy transparency demo

A public, QR-linked page for a pharmacy (licence details, registered pharmacist, medicine stock) with an owner dashboard.
React, TypeScript, Tailwind and Supabase (Auth, Postgres with row level security, Storage).

**This is a private software demo, not an official government portal.** It is not government-approved and does not
guarantee legal compliance. Confirm the required disclosures with your Drug Inspector. All demo records are fictional.

## Run locally

Needs Node 20+, Docker and (for tests) Google Chrome.

```bash
npm install
npm run db:start    # local Supabase; applies the migration (first run downloads images)
npm run env:local   # writes .env.local
npm run seed        # fictional demo pharmacy with 10 medicines
npm run dev         # http://localhost:5180
```

- Public page: http://localhost:5180/sharma
- Owner dashboard: http://localhost:5180/admin (`owner@sharma-demo.example` / `Demo@12345`)

`npm run db:reset` wipes the local database and reseeds it. `npm run db:stop` stops the containers.

## Demo walkthrough

1. Open the public page.
2. Sign in as the owner, open **QR code**, then scan it (see below) or use **Open public page**.
3. Search and filter medicines on the public page.
4. In **Medicines**, add one and switch another's availability.
5. In **Profile**, change the pharmacist or contact details.
6. Reload the public page to see the changes.

Also worth showing: **Bulk upload** (CSV or .xlsx with preview), and **Profile → Hospital pharmacy mode** (PTR and PTC).

## Scanning from a phone

`localhost` only works on this computer. To scan with a phone on the same Wi-Fi:

```bash
npm run dev:lan
```

Open the dashboard using the "Network" address Vite prints, then open **QR code**. The code encodes that address.
Do this only on a network you trust: the local demo password and Supabase keys are publicly known defaults.

## Hosted deployment

1. Create a Supabase project. Run `npx supabase link` and `npx supabase db push`.
2. In Authentication settings, turn **off** new user sign-ups.
3. Copy `.env.example` to `.env.local` and fill it in, with a strong `DEMO_PASSWORD`.
4. `npm run seed` for the demo, or add a real pharmacy:
   `OWNER_PASSWORD=... node scripts/create-owner.mjs owner@example.com "Pharmacy name"`
5. Deploy `npm run build` output (`dist/`). Set the three `VITE_` variables on the host. `vercel.json` handles page routes.

Never give the secret key a `VITE_` prefix or add it to the web host.

## Public demo login

Lets visitors try the dashboard on the fictional pharmacy.

1. `npm run demo:public -- on` saves the current demo data as the state to restore.
2. Set `VITE_DEMO_EMAIL` and `VITE_DEMO_PASSWORD` on the web host and redeploy. **Try the owner demo** appears.

While on: data is restored every hour, the login and photograph cannot be changed, the page stays published
and holds at most 50 medicines. Visitors can still type anything into the text fields until the next restore.
`npm run demo:public -- reset` restores at once. To stop, remove the two variables and run `npm run demo:public -- off`.
Turn it off before changing the demo data or password, then on again. `npm run seed` also turns it off.

## How it behaves

| Topic | Rule |
|---|---|
| Who can write | Only the pharmacy's own owner. Visitors are read-only. |
| Unpublished page | Hidden from everyone except its owner. |
| PTR and PTC | Stored separately; the database returns them publicly only in hospital mode. |
| Stock date | Set by the database on any add, edit, availability change, delete, upload or "Confirm stock is current". |
| Update due | 7 days after the stock date. The public page also warns visitors. |
| Bulk upload | Matches on medicine name + brand + manufacturer. Adds or updates, never deletes. All rows or none. |
| Photos | Public. JPG, PNG or WebP, resized in the browser. |

## Tests

```bash
npm test
```

`tests/security.mjs` checks access rules against the database; `tests/demo-flow.mjs` runs the walkthrough in Chrome.
Both **reseed the demo pharmacy** and refuse to run against a hosted project.
