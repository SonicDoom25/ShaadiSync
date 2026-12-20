# ShaadiSync — Third-Party Credits & Licence Notices

**Project:** ShaadiSync — Intelligent Wedding Seating Optimization on AWS  
**Team:** GlacialCoders (Vedant Belsare, Pragati Srivastava, Roma Dedhia, Indira Dillikar)  
**Repository:** https://github.com/SonicDoom25/ShaadiSync  
**Audit Date:** December 20, 2026  

This document records the open-source libraries, container base images, web fonts, cloud services, and visual references used in ShaadiSync. Licence metadata was verified directly from `frontend/package-lock.json`, installed Python distribution metadata (`backend/.venv`), Google Fonts documentation, and official AWS documentation.

---

## 1. Backend Python Dependencies (Direct & Notable Transitive)

Full audit of `backend/.venv`: **51 installed packages** (direct runtime/test + transitive).

| Component | Version | Purpose in ShaadiSync | Original Author / Project | Licence | Official Source / Licence URL | Required Attribution / Notices |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ortools` | `9.15.6755` | CP-SAT constraint optimization solver engine | Google LLC | Apache-2.0 | https://developers.google.com/optimization/ | Preserve copyright & Apache-2.0 notice; credit Google OR-Tools as solver library (custom model is team-authored). |
| `fastapi` | `0.168.1` | REST API framework, OpenAPI docs, DI | Sebastián Ramírez (`tiangolo`) | MIT | https://github.com/fastapi/fastapi | Retain MIT copyright notice. |
| `pydantic` | `2.14.4` | Request/response schema validation | Samuel Colvin, Eric Jolibois et al. | MIT | https://github.com/pydantic/pydantic | Retain MIT copyright notice. |
| `pydantic-settings` | `2.16.4` | Environment variable settings loader | Pydantic team | MIT | https://github.com/pydantic/pydantic-settings | Retain MIT copyright notice. |
| `boto3` | `1.45.2` | AWS SDK for Python (DynamoDB, Step Functions) | Amazon Web Services | Apache-2.0 | https://github.com/boto/boto3 | Preserve Apache-2.0 notice. |
| `botocore` | `1.45.2` | Low-level AWS SDK core (transitive via `boto3`) | Amazon Web Services | Apache-2.0 | https://github.com/boto/botocore | Preserve Apache-2.0 notice. |
| `mangum` | `0.22.0` | ASGI adapter bridging FastAPI to AWS Lambda / API Gateway | Jordan Eremieff, Marcelo Trylesinski | MIT | https://github.com/Kludex/mangum | Retain MIT copyright notice. |
| `PyJWT` | `2.15.1` | HS256 JWT signing & verification (Option A auth) | Jose Padilla | MIT | https://github.com/jpadilla/pyjwt | Retain MIT copyright notice. |
| `cryptography` | `51.0.1` | Crypto backend for `PyJWT[crypto]` | PyCA & contributors | Apache-2.0 OR BSD-3-Clause | https://cryptography.io/ | Elect Apache-2.0 or BSD-3-Clause; preserve notice. |
| `starlette` | `1.10.0` | ASGI toolkit & CORS middleware (via FastAPI) | Encode / Tom Christie | BSD-3-Clause | https://github.com/encode/starlette | Retain BSD-3-Clause notice. |
| `uvicorn` | `0.58.0` | Local ASGI dev server | Encode / Tom Christie | BSD-3-Clause | https://github.com/encode/uvicorn | Retain BSD-3-Clause notice. |
| `python-multipart` | `0.0.35` | Multipart form handling | Kludex / Andrew Dunham | Apache-2.0 | https://github.com/Kludex/python-multipart | Preserve Apache-2.0 notice. |
| `email-validator` | `2.4.0` | Email syntax validation for auth schemas | Joshua Tauberer | Unlicense | https://github.com/JoshData/python-email-validator | Public domain dedication (Unlicense). |
| `numpy` | `2.5.5` | Numerical dependency (transitive via `ortools`) | NumPy Developers / Travis E. Oliphant et al. | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | https://numpy.org | Retain NumPy BSD-3-Clause & bundled notices. |
| `pandas` | `3.1.2` | Data dependency (transitive via `ortools`) | The Pandas Development Team | BSD-3-Clause | https://pandas.pydata.org | Retain BSD-3-Clause notice. |
| `protobuf` | `6.33.6` | Protocol Buffers serialization (transitive via `ortools`) | Google LLC | BSD-3-Clause | https://developers.google.com/protocol-buffers/ | Retain BSD-3-Clause notice. |
| `httpx` | `0.29.0` | Async HTTP client for API tests | Encode / Tom Christie | BSD-3-Clause | https://github.com/encode/httpx | Retain BSD-3-Clause notice. |
| `pytest` | `8.4.2` | Automated backend test runner | Holger Krekel, Bruno Oliveira et al. | MIT | https://github.com/pytest-dev/pytest | Retain MIT copyright notice. |
| `certifi` *(transitive)* | `2026.11.20` | Mozilla CA certificate bundle (via `httpx`) | Kenneth Reitz / Python Certifi | **MPL-2.0** | https://github.com/certifi/python-certifi | Weak file-level copyleft; permits unmodified redistribution in containers/apps. Preserve MPL-2.0 notice and source link. |

> **Container image note:** `backend/Dockerfile` builds from `public.ecr.aws/lambda/python:3.12`. The AWS Lambda base image infrastructure (`aws/aws-lambda-base-images`) is licensed under **Apache-2.0** (https://github.com/aws/aws-lambda-base-images). Bundled Amazon Linux OS packages and the Python 3.12 runtime remain under their respective upstream open-source licences.

> **Verification note:** Docker builds install `requirements.txt` inside Python 3.12 Linux (`ortools-9.15.6755`, `fastapi-0.168.3`, `pydantic-2.14.4`, `mangum-0.22.0`, `PyJWT-2.15.1`, `boto3-1.43.127`), which are slightly newer patch builds than local Windows `.venv` (`Python 3.13.4`) but carry the same licences. No GPL, AGPL, or LGPL packages were detected among direct runtime dependencies.

---

## 2. Frontend JavaScript/TypeScript Dependencies (Direct & Notable Transitive)

Full audit of `frontend/package-lock.json`: **228 packages** total.  
Licence distribution: **MIT (197)**, **ISC (22)**, **Apache-2.0 (4)**, **BSD-3-Clause (3)**, **MIT AND ISC (1)**, **CC-BY-4.0 (1)**. Zero GPL/AGPL/LGPL or unknown licences.

| Component | Version | Purpose in ShaadiSync | Original Author / Project | Licence | Official Source / Licence URL | Required Attribution / Notices |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `react` | `18.3.1` | UI component library | Meta Platforms, Inc. | MIT | https://github.com/facebook/react | Retain MIT copyright notice. |
| `react-dom` | `18.3.1` | DOM renderer for React | Meta Platforms, Inc. | MIT | https://github.com/facebook/react | Retain MIT copyright notice. |
| `react-router-dom` | `6.30.6` | Client-side SPA routing | Remix Software, Inc. | MIT | https://github.com/remix-run/react-router | Retain MIT copyright notice. |
| `framer-motion` | `15.0.3` | Subtle UI animations & transitions | Framer / Matt Perry | MIT | https://github.com/framer/motion | Retain MIT copyright notice. |
| `lucide-react` | `0.460.0` | UI icon set | Lucide Contributors | ISC | https://github.com/lucide-icons/lucide | Retain ISC copyright notice. |
| `papaparse` | `5.7.2` | In-browser CSV guest list parsing | Matt Holt | MIT | https://github.com/mholt/PapaParse | Retain MIT copyright notice. |
| `recharts` | `2.15.4` | Dashboard analytics charts | Recharts Group | MIT | https://github.com/recharts/recharts | Retain MIT copyright notice. |
| `vite` *(dev)* | `5.4.21` | Frontend bundler & dev server | Evan You & Vite Contributors | MIT | https://github.com/vitejs/vite | Retain MIT copyright notice. |
| `typescript` *(dev)* | `5.9.3` | Static typing & compiler | Microsoft Corporation | Apache-2.0 | https://github.com/microsoft/TypeScript | Build-time tool; preserve Apache-2.0 notice. |
| `tailwindcss` *(dev)* | `3.4.19` | Utility-first CSS framework | Tailwind Labs, Inc. | MIT | https://github.com/tailwindlabs/tailwindcss | Retain MIT copyright notice. |
| `postcss` *(dev)* | `8.5.35` | CSS processing pipeline | Andrey Sitnik | MIT | https://github.com/postcss/postcss | Retain MIT copyright notice. |
| `autoprefixer` *(dev)* | `10.7.1` | Vendor CSS prefixes | Andrey Sitnik | MIT | https://github.com/postcss/autoprefixer | Retain MIT copyright notice. |
| `@vitejs/plugin-react` *(dev)* | `4.7.0` | React Fast Refresh / Babel integration | Vite Contributors | MIT | https://github.com/vitejs/vite-plugin-react | Retain MIT copyright notice. |
| `@types/react`, `@types/react-dom`, `@types/papaparse` *(dev)* | `18.3.33` / `18.3.7` / `5.5.3` | TypeScript type definitions | DefinitelyTyped Contributors | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped | Build-time only. |
| `victory-vendor` *(transitive)* | `36.9.2` | D3/Victory chart utilities (via `recharts`) | Formidable Labs | MIT AND ISC | https://github.com/FormidableLabs/victory | Retain MIT & ISC notices. |
| `caniuse-lite` *(transitive, dev)* | `1.0.30001835` | Browser support data (via `autoprefixer`/`browserslist`) | Ben Briggs / Browserslist (data from CanIUse.com) | **CC-BY-4.0** | https://github.com/browserslist/caniuse-lite | Build-time dev dependency (not bundled in `dist/`). Credit author & CanIUse.com if redistributed. |
| `baseline-browser-mapping` *(transitive, dev)* | `2.11.44` | Browser baseline dataset | WebDX / Baseline | Apache-2.0 | https://www.npmjs.com/package/baseline-browser-mapping | Build-time only. |
| `didyoumean` *(transitive, dev)* | `1.2.2` | Fuzzy match helper (via `tailwindcss`) | Dave Porter | Apache-2.0 | https://www.npmjs.com/package/didyoumean | Build-time only. |
| `ts-interface-checker` *(transitive, dev)* | `0.1.13` | Type checker helper | Grist Labs | Apache-2.0 | https://www.npmjs.com/package/ts-interface-checker | Build-time only. |
| `d3-ease`, `react-transition-group`, `source-map-js` *(transitive)* | `3.0.2` / `4.4.5` / `1.3.0` | Animation / source-map helpers | D3 / React Community / 7rulnik | BSD-3-Clause | npm registry | Retain BSD-3-Clause notices. |

---

## 3. Web Fonts, Templates, Datasets & Visual Assets

| Component | Version / Source | Purpose in ShaadiSync | Original Author / Project | Licence | Official Source / Licence URL | Status / Required Notices |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Playfair Display` | Google Fonts CDN | Heading serif typography | Claus Eggers Sørensen | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Playfair+Display | Loaded dynamically via Google Fonts CDN; free for personal/commercial use under OFL-1.1. |
| `DM Sans` | Google Fonts CDN | Primary body sans-serif typography | Colophon Foundry / Google | SIL Open Font License 1.1 | https://fonts.google.com/specimen/DM+Sans | Loaded dynamically via Google Fonts CDN; OFL-1.1. |
| `Inter` | Google Fonts CDN | Fallback sans-serif typography | Rasmus Andersson | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Inter | Loaded dynamically via Google Fonts CDN; OFL-1.1. |
| Synthetic Demo Dataset | `backend/app/utils/demo_generator.py` (`seed=2026`) | 400 synthetic Indian wedding guests, 42 tables, 22 rules | Team GlacialCoders (generated deterministically in code) | Team original code | Internal repository file | Zero external dataset; zero real guest personal information. |
| `frontend/src/components/VenueTemplateThumbnails.tsx` | Inline SVG | Geometric previews of 6 hall seating layouts | Team GlacialCoders (with AI assistance) | Team original code | Internal repository file | Pure geometric `<rect>` / `<circle>` / `<path>` diagrams. |
| `frontend/src/components/PastelMotifs.tsx` & `ShaadiMotifs.tsx` | Inline SVG (`ShaadiLotusIcon`, `LotusLogo`, `JharokhaArchMotif`, `ChhatriStageMotif`, `PeacockBlossomBackdrop`, `FloralCorner`) | Decorative palace arch, dome, lotus, and floral wedding motifs | Programmatically generated inline SVGs inspired by a **Pinterest reference image** (creator/licence unverified) | **Pending Confirmation** | Pinterest reference (original URL & creator not yet identified) | **Not verified.** See Section 4 below for full visual audit. |

---

## 4. Visual Asset & Pinterest Reference Audit

Our team located a traditional Indian wedding visual reference on Pinterest (featuring palace architecture, jharokhas, chhatris, lotus flowers, and pastel floral motifs) and supplied it to **Google Antigravity** as visual style inspiration.

**Audit findings (December 20, 2026):**
1. **No direct embedding or raster files:** Full repository scans found **zero** `<img>` tags, **zero** `data:image` base64 strings, **zero** `.png`/`.jpg`/`.webp`/`.svg` asset files, and **zero** Pinterest URLs anywhere in the codebase or deployed bundle (`frontend/dist/`).
2. **Structure of implemented SVGs:**
   - `ShaadiLotusIcon` (`PastelMotifs.tsx`) and `LotusLogo` (`ShaadiMotifs.tsx`): Identical simple geometric emblem composed of 2 concentric `<circle>` elements, 5 symmetric `<path>` petals, and 1 base line.
   - `JharokhaArchMotif`: Simple symmetrical arch outline, inner cusped curve, hanging bell shape, and two side vine arcs.
   - `ChhatriStageMotif`: Simple dome path, 4 vertical pillar `<line>` elements, and 2 `<rect>` bars.
   - `PeacockBlossomBackdrop`: Low-opacity radial gradient washes, simple curved branch lines, circles for blossoms, and 5 stylized ellipses for feather eyes.
3. **Creator & licence status:** We do **not** claim ownership of the original Pinterest artwork, nor do we claim it is public domain. Because the exact Pinterest pin URL and original artist are not yet confirmed, **visual asset licence compliance remains `Pending Confirmation`**.
4. **Mitigation in the Hackathon Report PDF:** The Pinterest reference image is **not** reproduced in the PDF, and `ShaadiLotusIcon` is **excluded** from the PDF header in favor of clean typographic branding.
5. **Recommendation (post-submission, subject to team approval):** Either verify and credit the original Pinterest creator/licence, or replace the motifs in `PastelMotifs.tsx` / `ShaadiMotifs.tsx` with freshly authored standalone geometric SVGs derived solely from general traditional Indian architectural elements.

---

## 5. Project Licence Recommendation

The repository currently has **no root `LICENSE` file**. If the team intends to publish or redistribute ShaadiSync as open source, add an explicit `LICENSE` file (e.g., MIT or Apache-2.0, compatible with all direct dependencies above) after team approval. Do **not** modify any upstream copyright notices.
