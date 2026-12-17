<p align="right"><a href="README.md">🇦🇷 Español</a> · <b>🇬🇧 English</b></p>

<p align="center">
  <img src="docs/assets/logo-animado.png" width="140" alt="Animated ORVEX logo">
</p>

<h1 align="center">ORVEX</h1>

<h3 align="center">Design your house without knowing architecture.<br>From idea to dimensioned plan, 3D and drawings, all on your PC.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-7c3aed?style=for-the-badge&labelColor=0d0d12" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/version-0.1.0-b084ff?style=for-the-badge&labelColor=0d0d12" alt="Version 0.1.0">
  <img src="https://img.shields.io/badge/offline-✓-3fb950?style=for-the-badge&labelColor=0d0d12" alt="Works offline">
  <img src="https://img.shields.io/badge/built%20with-Tauri%202-c9cbd1?style=for-the-badge&labelColor=0d0d12" alt="Built with Tauri 2">
</p>

<p align="center">
  <a href="#quick">⚡ In 30 seconds</a> ·
  <a href="#why">🎯 Why ORVEX</a> ·
  <a href="#features">🧰 Features</a> ·
  <a href="#flow">🧭 How it works</a> ·
  <a href="#screens">🖼️ Screens</a> ·
  <a href="#install">💾 Install</a> ·
  <a href="#development">🛠️ Development</a> ·
  <a href="#contributing">🤝 Contributing</a>
</p>

<p align="center">
  <img src="docs/screenshots/plano.png" width="260" alt="Furnished house plan">
  <img src="docs/screenshots/vista3d.png" width="260" alt="The house in 3D">
  <img src="docs/screenshots/ambiente.png" width="260" alt="Layout proposals for a living room">
</p>

> [!NOTE]
> The app itself is in Spanish. The screenshots show its Spanish interface.

<a id="quick"></a>

## ⚡ In 30 seconds

1. **Install ORVEX** from [Releases](https://github.com/Toomasmg/ORVEX/releases/latest) and open it.
2. **Click «Asistente»** (wizard) and pick bedrooms, bathrooms, floors and lot size: ORVEX draws a sample house you can then edit freely.
3. **Furnish, check and export:** use «Amoblar con propuestas» (furnish with proposals) on each room, look at it in 3D and export the sheets as PDF.

> [!IMPORTANT]
> Everything ORVEX produces is **for guidance only**. It is not valid for construction or permits: final drawings must be signed by a licensed professional.

<a id="why"></a>

## 🎯 Why ORVEX

Before talking to an architect, most people sketch their house on paper without scale. They don't know whether the bed fits next to the closet, how many outlets a bedroom needs or how many bricks a wall takes. CAD software answers all of that, but takes months to learn.

**ORVEX works the other way around:** you say what you need, the app proposes and you adjust. While you draw, it checks dimensions, circulation, installations and structure, and tells you in plain language when something doesn't add up.

| Who it's for | What they get |
|---|---|
| 🏡 **People about to build** | A clear preliminary design to bring to a professional, with plan, 3D and quantities. |
| 🛋️ **People remodeling or furnishing** | Layouts that respect circulation and real dimensions, ready to shop for. |
| 📐 **People advising clients** | Quick proposals to show at the first meeting, as PDF or DXF. |

<a id="features"></a>

## 🧰 Features

| Design | Check | Deliver |
|---|---|---|
| 🏠 Straight, diagonal and curved walls, doors, windows, stairs and multiple floors. | ⚡ Electrical, plumbing, gas, rainwater and heating with automatic review. | 📄 Floor plans, elevations, sections and schedules as PDF with a cover sheet. |
| 🪄 Wizard for 1- or 2-story houses based on the program and the lot. | 🧱 Suggested columns, beams, slab and foundation with preliminary sizing. | 📏 DXF for CAD and a door and window schedule as CSV. |
| 🛋️ 3 furniture layouts per room, for 7 room types. | 🌄 Setbacks, lot slope and roof, also shown in elevations and sections. | 💰 Material quantities by trade, ready for your prices. |
| 🔁 A room designed on its own can be placed into the house plan. | 🧊 3D with sun shadows by time of day and a first-person walkthrough. | 💾 Projects saved on your PC, no accounts and no cloud. |

<a id="flow"></a>

## 🧭 How it works

```mermaid
flowchart LR
  A[🪄 Wizard<br>or blank plan] --> B[🏠 Plan<br>walls and openings]
  B --> C[🛋️ Furnish<br>proposals per room]
  C --> D[⚡🧱 Installations<br>and structure]
  D --> E[🧊 3D view]
  E --> F[📄 PDF, DXF<br>and budget]
```

<a id="screens"></a>

## 🖼️ Screens

### 🏠 House plan
A 3-bedroom house built by the wizard, with furniture in the living room and bedrooms.

<img src="docs/screenshots/plano.png" width="400" alt="Furnished 3-bedroom house plan">

### 🪄 House wizard
Pick bedrooms, bathrooms, floors and lot, and preview both floors before generating.

<img src="docs/screenshots/asistente.png" width="400" alt="Wizard previewing a two-story house">

### 🛋️ Room design
Three proposals for a 4.20 × 3.60 m living room, with dimensions, use areas and metrics.

<img src="docs/screenshots/ambiente.png" width="400" alt="Three layout proposals for a living room">

### 🧊 3D view
The house without its roof, with shadows and the furniture in place.

<img src="docs/screenshots/vista3d.png" width="400" alt="House in 3D without roof">

### ⚡ Installations
Light points and outlets on the electrical layer, with the review panel alongside.

<img src="docs/screenshots/instalaciones.png" width="400" alt="Electrical layer with automatic review">

### 🧱 Structure
Columns suggested at wall junctions, plus foundation, slab and long-span warnings.

<img src="docs/screenshots/estructura.png" width="400" alt="Structure layer with suggested columns">

### 📄 Drawings
The list of sheets for the PDF and a preview of the south elevation.

<img src="docs/screenshots/documentos.png" width="400" alt="Drawings panel previewing an elevation">

### 💰 Budget
Quantities by trade (masonry, plaster, doors and windows…) ready for prices.

<img src="docs/screenshots/presupuesto.png" width="400" alt="Budget by trade">

<a id="install"></a>

## 💾 Install

1. Download `ORVEX_x.y.z_x64-setup.exe` from [Releases](https://github.com/Toomasmg/ORVEX/releases/latest).
2. Run it. Until the installer is code-signed, Windows SmartScreen shows a warning: choose **More info → Run anyway**.
3. Open **ORVEX** from the Start menu. To update, go to **Licencia → Buscar actualizaciones** (License → Check for updates).

Without a license key the app is fully functional, but PDFs carry a «VERSION DE PRUEBA» (trial version) watermark.

<details>
<summary><b>Limits of this version</b></summary>

- Results are for guidance only: they don't replace structural calculations, local codes or a professional's signature.
- «Amoblar con propuestas» works with rectangular rooms from 1.50 to 12 m per side.
- On the upper floor of a two-story house the stair isn't drawn; it shows on the ground floor.
- Windows 10 and 11, 64-bit only.

</details>

<a id="development"></a>

## 🛠️ Development

<details>
<summary><b>Stack</b></summary>

| Layer | Technology |
|---|---|
| Desktop | [Tauri 2](https://tauri.app) (Rust) on WebView2. NSIS installer and signed updates. |
| UI and engines | Plain JavaScript ES modules, no framework and no build step. Types live in JSDoc and are checked by `tsc --checkJs`. |
| 3D | [three.js](https://threejs.org), vendored in `app/vendor/`. |
| Tests | Engines are tested with `node --test`. The e2e test drives the real `.exe` through the Chrome DevTools Protocol (CDP). |
| CI/CD | GitHub Actions: tests run on every push and PR. Pushing a tag builds the installer and publishes the release. |

</details>

<details>
<summary><b>Requirements and setup on Windows</b></summary>

| Tool | Version |
|---|---|
| [Node.js](https://nodejs.org) | 22 or later |
| [Rust](https://rustup.rs) | stable, with the `x86_64-pc-windows-msvc` toolchain |
| [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) | 2022 or later, with the **Desktop development with C++** workload |
| Git | any recent version |

```powershell
# 1. Tools (once)
winget install OpenJS.NodeJS.LTS Rustlang.Rustup Git.Git
winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --passive"
rustup default stable-msvc

# 2. Code and dependencies
git clone https://github.com/Toomasmg/ORVEX.git
cd ORVEX
npm ci

# 3. Run the app in development mode
npm run desktop:dev
```

If `cargo` isn't found after installing Rust, close the terminal and open a new one.

</details>

<details>
<summary><b>Build and run the executable</b></summary>

```powershell
npm run desktop:build
```

| Output | Path |
|---|---|
| Portable executable (double-click to open) | `src-tauri\target\release\orvex.exe` |
| Installer | `src-tauri\target\release\bundle\nsis\ORVEX_0.1.0_x64-setup.exe` |

| Command | Purpose |
|---|---|
| `npm run check` | Type-checks and runs the tests, same as CI. |
| `npm test` | Runs only the engine tests. |
| `npm run e2e` | Builds a test variant of the `.exe` and walks through the app end to end. Add `-- --no-build` to skip rebuilding. |
| `npm start` | Serves `app/` at `http://127.0.0.1:5173`. For debugging only: native features (files, license, updates) don't work there. |

> [!WARNING]
> `npm run e2e` replaces `src-tauri\target\release\orvex.exe` with the test variant, which opens a debugging port. Run `npm run desktop:build` again before distributing the `.exe`.

</details>

<details>
<summary><b>Configuration (no secret values)</b></summary>

The app needs no `.env` file and no environment variables.

| Where | What | Secret? |
|---|---|---|
| `PORT` | Port for `npm start`. Defaults to `5173`. | No |
| `src-tauri/tauri.conf.json` | Version, the updater's **public** key and the `latest.json` URL. | No |
| `app/license/public-key.js` | **Public** key used to verify licenses. | No |
| `~/.orvex/updater.key` | Private key that signs updates. Never committed. | **Yes** |
| `~/.orvex/license-private.json` | Private key for issuing licenses. Never committed. | **Yes** |

Publishing a release needs these GitHub Actions secrets: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and, to sign the installer, `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD`. The steps are in [docs/06-publicar.md](docs/06-publicar.md) (Spanish).

</details>

<details>
<summary><b>Folder structure</b></summary>

```text
ORVEX/
├── app/                  UI and engines (what the WebView loads)
│   ├── engine/           Layout engine for a single room
│   ├── house/            House model, plan editor and wizard
│   ├── freewalls/        Diagonal and curved walls
│   ├── bridge/           Bridge between a room and the house
│   ├── installations/    Electrical, plumbing, gas, rainwater and heating
│   ├── structure/        Columns, beams, slabs and foundations
│   ├── site/  roof/      Lot, setbacks, slope and roof
│   ├── documents/        Sheets: plans, elevations, sections and schedules
│   ├── estimate/         Quantities and budget
│   ├── export/           PDF, DXF and SVG
│   ├── license/          Offline licenses
│   ├── design/           Tokens and styles
│   └── ui/               Shell, sections and room designer
├── src-tauri/            Tauri project: window, permissions, icons and installer
├── test/                 Engine tests
├── tools/                E2E test and license tools
├── docs/                 Product, architecture, publishing, screenshots and logo
└── .github/workflows/    CI and Windows installer
```

Each domain has its own folder: a pure data model on one side and its UI on the other. Details are in [docs/03-arquitectura.md](docs/03-arquitectura.md) (Spanish).

</details>

<a id="contributing"></a>

## 🤝 Contributing

1. Create a branch from `main` with a clear name, for example `feat/l-shaped-stairs`.
2. Follow the code conventions:
   - one folder per domain;
   - pure models, separate from the UI;
   - versioned file formats;
   - JSDoc on everything exported;
   - UI text in Rioplatense Spanish.
3. Run `npm run check`. If you touched the UI, also run `npm run e2e`. If you changed the structure, update `docs/03-arquitectura.md`.
4. Write the commit message in Spanish, describing what changes for the person using the app.
5. Open a pull request against `main`. CI must pass before it's merged.

Don't commit private keys, `.env` files or `src-tauri/tauri.release.json`.

<details>
<summary><b>License</b></summary>

The repository doesn't have an open-source license yet. Without one, the code may not be reused or redistributed without the author's permission. ORVEX is a commercial application.

</details>

<p align="center"><sub>ORVEX · Preliminary design for guidance only, not valid for construction or permits</sub></p>
