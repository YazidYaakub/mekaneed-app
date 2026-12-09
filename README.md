# Mekaneed

**Understand a workshop quotation before approving a repair.**

[![Live app on Vercel](https://img.shields.io/badge/Live_app-Vercel-black?logo=vercel)](https://mekaneed-app.vercel.app/)
[![Pull request checks](https://github.com/YazidYaakub/mekaneed-app/actions/workflows/pull-request.yml/badge.svg?event=pull_request)](https://github.com/YazidYaakub/mekaneed-app/actions/workflows/pull-request.yml)
[![Release and deploy](https://github.com/YazidYaakub/mekaneed-app/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/YazidYaakub/mekaneed-app/actions/workflows/release.yml)
[![Latest release](https://img.shields.io/github/v/release/YazidYaakub/mekaneed-app)](https://github.com/YazidYaakub/mekaneed-app/releases/latest)
[![Apache 2.0 license](https://img.shields.io/github/license/YazidYaakub/mekaneed-app)](LICENSE)

Mekaneed is an ENT600 web app for Malaysian car owners. Photograph the quotation your workshop gave you. The app reads it, compares each charge with reference prices for the same car, and turns anything that looks off into a list you can copy and send to the workshop.

## How it works

1. **Scan.** Take a photo with your phone, or choose one you already have (JPEG or PNG).
2. **Verify.** OCR runs in the browser and fills in the workshop, vehicle, each item with its amount, the total and any warranty line. Fields it cannot read reliably stay blank and are marked. Edit anything, add or remove items, pick the Brand, Model, Year and Generation, or mark a detail as not stated.
3. **Confirm.** Check the final details. You can confirm even with blanks. They show up as flags.
4. **Review.** Each item gets its own verdict against the reference prices: **Above Normal Range** (red), **Within Normal Range** (green) or **Cannot Benchmark Yet** (grey, with the reason). The review lists red flags and one or two questions to ask the workshop, in English and Bahasa Melayu.
5. **Copy.** **Copy red flags and questions** puts the list on your clipboard. **Save this review** keeps up to 20 reviews on this device only.

The photo never leaves your device. OCR (Tesseract.js) loads its worker, core and English and Malay language data from this site, not a CDN. A review you save holds text only, never the photo.

The reference prices are indicative and made for a prototype. Some observations in `data/mvpDB.json` are theoretical estimates (see `metadata.data_disclaimer` in the file). A verdict does not replace a vehicle inspection, and it never calls a workshop a scam.

## Try the demo

Open the [live app](https://mekaneed-app.vercel.app/) and select **Try a sample quotation**. The three samples match the printouts in `scripts/quotation` and run in pitch order.

| Sample | Quotation | Result |
| --- | --- | --- |
| **Fair quotation** | 2010 Myvi 1.3 Auto, rear absorbers (new, 1 pair) + installation, RM240 | Within Normal Range, warranty stated |
| **High price** | 2014 Myvi Lagi Best 1.3 Auto, engine mounting 1 set + upah, RM950 | Above Normal Range against RM580 to RM680 |
| **Known gap** | 2015 Myvi Icon 1.5 SE, "repair bawah depan bunyi + barang + upah", RM850 | Cannot Benchmark Yet: the repair is not identified |

To test real OCR, take a photo of one of the printouts or a screenshot of its text file. `OCR-TESTS.md` records the expected values and the rehearsal results.

## Scope

The reference data covers four Perodua Myvi generations and five repairs: engine mounting, shock absorber, front lower arm, steering rack and alternator. Other repairs show **Cannot Benchmark Yet**. Out of scope: PDFs, handwriting, arbitrary quotation layouts, comparing several quotations, recall checks, accounts, payments and mechanic diagnosis.

## Run locally

Install Node.js 22 or newer, then from the repository root:

```sh
npm ci
node serve.mjs
```

Open [localhost on port 4173](http://127.0.0.1:4173/). To use another port, pass it after the command, for example `node serve.mjs 4174`.

```sh
npm test
npm run build
```

The build writes the site to `dist/`, including the OCR files copied from `node_modules`. Every file the site serves is listed in `assets.mjs`.

## Code map

| File | Role |
| --- | --- |
| `app.mjs`, `index.html`, `styles.css` | The four screens and their wiring |
| `ocr.mjs` | Self-hosted Tesseract.js wrapper |
| `extract.mjs` | Turns OCR lines into workshop, vehicle, items, total and warranty |
| `vehicles.mjs` | Brand, Model, Year and Generation options built from the database |
| `benchmark.mjs` | Matches an item to one reference price and gives the verdict |
| `review.mjs` | Gap flags, workshop questions, the copy list and saved reviews |
| `money.mjs` | RM amounts as whole sen |
| `data/mvpDB.json` | The hardcoded reference price database |

## Pull requests, releases and deployment

Open a pull request to `main` for each feature. Record the review findings in the PR, then squash merge once **Test and build** passes. GitHub Actions tests the merged commit, publishes a release tagged `v0.1.<run number>`, and deploys that commit to Vercel. It verifies every live file and the `release.json` marker. If a newer commit is already live, the workflow keeps it in production.

The deployment uses `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` as GitHub repository variables and `VERCEL_TOKEN` as a secret in the **production** environment. Enter the team-scoped token directly in GitHub. Git-triggered deployments in Vercel are disabled so GitHub Actions can publish the release before deploying.

## License

[Apache License 2.0](LICENSE)
