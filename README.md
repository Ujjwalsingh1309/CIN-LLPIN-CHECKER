# CIN / LLPIN Checker

A responsive, client-side web app for bulk **format checking** of Indian Corporate Identification Numbers (CINs) and Limited Liability Partnership Identification Numbers (LLPINs). Paste a list, inspect pinpoint diagnostics, identify duplicates, and copy or export results. No application backend or account is required to use the deployed site.

> **Important:** This tool checks identifier structure and a configurable starter reference list. It does not query MCA, confirm that an entity exists, or establish its current legal status. Treat `Valid` as “passed the checks configured in this app,” not as MCA verification.

## Supported formats

### CIN — 21 characters

The checker parses a CIN into these positions:

| Positions | Length | Segment | Check performed |
|---|---:|---|---|
| 1 | 1 | Listing flag | `L` (listed) or `U` (unlisted) |
| 2–6 | 5 | NIC code | Five digits; NIC membership is not verified |
| 7–8 | 2 | State / UT code | Checked against the bundled starter reference list; `TS` is flagged for review and `TG` is included |
| 9–12 | 4 | Incorporation year | Four digits and configurable plausibility range (1850 through current year); this is not an MCA allocation rule |
| 13–15 | 3 | Company type | Checked against the bundled common-code list; historical/less-common codes may need review |
| 16–21 | 6 | Registration number | Six digits; leading zeros are preserved; `000000` is flagged for review |

### LLPIN — 8 printed characters

The accepted displayed shape is `AAA-1234`: three letters, a hyphen, and four digits. A seven-character value such as `AAA1234` is recognized and flagged for the missing hyphen rather than silently treated as a fully formatted identifier. This is structural validation only; no registry lookup or checksum is claimed.

## What it does

- Accepts mixed CIN and LLPIN batches, including large pasted lists.
- Normalizes case and common surrounding whitespace/Excel artefacts while retaining the original input for review.
- Reports segment-level errors and character positions where they can be determined.
- Flags duplicates without removing source records.
- Handles blank lines, comma- and tab-separated spreadsheet cells, and mixed-case values.
- Provides search, status/type filters, pagination, expandable diagnostics, and responsive desktop/mobile result layouts.
- Includes sample data, Copy Valid, CSV export, and the `Ctrl/Cmd + Enter` shortcut.
- Runs validation in a Web Worker to keep the interface responsive during larger batches.

## Design and implementation decisions

- **React + TypeScript + Vite:** component-based UI, typed validation records, and a fast static production build.
- **Validation separated from rendering:** normalization and format rules live under `src/validation/`; the UI is in `src/App.tsx`.
- **Web Worker:** bulk validation runs off the main UI thread.
- **Client-side only:** pasted data is processed in the browser; there is no application API or database.
- **Conservative reference data:** state/UT and company-type values in `src/validation/referenceData.ts` are starter lists, not certified exhaustive MCA datasets. Verify and version official reference data before relying on these lists for professional workflows.
- **Safe exports:** CSV generation includes formula-injection mitigation.

## Run locally

Requirements: Node.js (current LTS recommended) and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

Run the automated tests and production build:

```bash
npm test
npm run build
npm run preview
```

The production-ready static site is written to `dist/`.

## Deploy

The app is a static Vite site. Use `npm run build` and publish the `dist/` directory. For GitHub Pages project sites, configure Vite's `base` to `/<REPOSITORY_NAME>/`; for a user/organization site or a root-domain deployment, use `/`. Vercel and Netlify generally use build command `npm run build` and output directory `dist`.

See the [Vite static deployment guide](https://vite.dev/guide/static-deploy.html) for provider-specific steps.

## Limitations and responsible use

- No live MCA API integration, entity existence check, master-data lookup, or legal-status verification is performed.
- NIC codes are checked for five-digit shape only; their membership is not checked against an authoritative NIC dataset.
- State/UT and company-type lists are bundled starter reference sets and may omit historical or less-common values.
- The incorporation-year range is a configurable plausibility heuristic, not a verified statutory or MCA rule.
- An identifier that passes local checks may still be incorrect, inactive, unavailable, or absent from MCA records. Verify important identifiers against official MCA records before professional or legal reliance.

## License

Add a license file before distributing this project under an open-source license. Until then, no license is granted by this README.
