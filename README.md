<p align="right"><b>🇦🇷 Español</b> · <a href="README.en.md">🇬🇧 English</a></p>

<p align="center">
  <img src="docs/assets/logo-animado.png" width="140" alt="Logo de ORVEX animado">
</p>

<h1 align="center">ORVEX</h1>

<h3 align="center">Diseñá tu casa sin saber de arquitectura.<br>De la idea al plano acotado, el 3D y la documentación, todo en tu PC.</h3>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-7c3aed?style=for-the-badge&labelColor=0d0d12" alt="Windows 10 y 11">
  <img src="https://img.shields.io/badge/versión-0.1.0-b084ff?style=for-the-badge&labelColor=0d0d12" alt="Versión 0.1.0">
  <img src="https://img.shields.io/badge/sin%20internet-✓-3fb950?style=for-the-badge&labelColor=0d0d12" alt="Funciona sin internet">
  <img src="https://img.shields.io/badge/hecho%20con-Tauri%202-c9cbd1?style=for-the-badge&labelColor=0d0d12" alt="Hecho con Tauri 2">
</p>

<p align="center">
  <a href="#rapido">⚡ En 30 segundos</a> ·
  <a href="#por-que">🎯 Por qué ORVEX</a> ·
  <a href="#hace">🧰 Qué hace</a> ·
  <a href="#flujo">🧭 Cómo se usa</a> ·
  <a href="#pantallas">🖼️ Pantallas</a> ·
  <a href="#instalar">💾 Instalar</a> ·
  <a href="#desarrollo">🛠️ Desarrollo</a> ·
  <a href="#contribuir">🤝 Contribuir</a>
</p>

<p align="center">
  <img src="docs/screenshots/plano.png" width="260" alt="Plano de una casa amoblada">
  <img src="docs/screenshots/vista3d.png" width="260" alt="La casa en 3D">
  <img src="docs/screenshots/ambiente.png" width="260" alt="Propuestas para un living">
</p>

<a id="rapido"></a>

## ⚡ En 30 segundos

1. **Instalá ORVEX** desde [Releases](https://github.com/Toomasmg/ORVEX/releases/latest) y abrilo.
2. **Tocá «Asistente»** y elegí dormitorios, baños, plantas y terreno: ORVEX dibuja una casa de ejemplo que después editás como quieras.
3. **Amoblá, revisá y exportá:** «Amoblar con propuestas» en cada ambiente, mirala en 3D y sacá las láminas en PDF.

> [!IMPORTANT]
> Todo lo que genera ORVEX es **orientativo**. No sirve para obra ni para trámites: los planos definitivos los firma un profesional matriculado.

<a id="por-que"></a>

## 🎯 Por qué ORVEX

Antes de hablar con un arquitecto, la mayoría de la gente piensa su casa en un papel sin escala. No sabe si la cama entra al lado del placard, cuántos tomas lleva un dormitorio o cuántos ladrillos suma una pared. Los programas de CAD resuelven todo eso, pero piden meses de práctica.

**ORVEX va al revés:** vos le contás qué necesitás, la app propone y vos ajustás. Mientras dibujás, revisa medidas, circulación, instalaciones y estructura, y te avisa en lenguaje simple cuando algo no cierra.

| Para quién | Qué se lleva |
|---|---|
| 🏡 **Quien va a construir** | Un anteproyecto claro para llevarle al profesional, con plano, 3D y cómputo. |
| 🛋️ **Quien remodela o amuebla** | Distribuciones que respetan circulación y medidas reales, listas para comprar. |
| 📐 **Quien asesora clientes** | Propuestas rápidas para mostrar en la primera reunión, en PDF o DXF. |

<a id="hace"></a>

## 🧰 Qué hace

| Diseñar | Revisar | Entregar |
|---|---|---|
| 🏠 Muros rectos, en diagonal y curvos, aberturas, escaleras y varios niveles. | ⚡ Electricidad, sanitaria, gas, pluvial y calefacción con revisión automática. | 📄 Plantas, fachadas, cortes y planillas en PDF con carátula. |
| 🪄 Asistente de casas de 1 o 2 plantas según el programa y el terreno. | 🧱 Columnas sugeridas, vigas, losa y fundación con pre-dimensionado. | 📏 DXF para CAD y planilla de aberturas en CSV. |
| 🛋️ 3 propuestas de muebles por ambiente, en 7 tipos de ambiente. | 🌄 Retiros, pendiente del lote y techo, también en fachadas y cortes. | 💰 Cómputo de materiales por rubro, para cargarle precios. |
| 🔁 Lo diseñado en un ambiente se lleva al plano de la casa. | 🧊 3D con sombras según la hora y recorrido en primera persona. | 💾 Proyectos guardados en tu PC, sin cuentas ni nube. |

<a id="flujo"></a>

## 🧭 Cómo se usa

```mermaid
flowchart LR
  A[🪄 Asistente<br>o plano en blanco] --> B[🏠 Plano<br>muros y aberturas]
  B --> C[🛋️ Amoblar<br>propuestas por ambiente]
  C --> D[⚡🧱 Instalaciones<br>y estructura]
  D --> E[🧊 Vista 3D]
  E --> F[📄 PDF, DXF<br>y presupuesto]
```

<a id="pantallas"></a>

## 🖼️ Pantallas

### 🏠 Plano de la casa
Una casa de 3 dormitorios armada por el asistente, con muebles en el estar y los dormitorios.

<img src="docs/screenshots/plano.png" width="400" alt="Plano de una casa de 3 dormitorios amoblada">

### 🪄 Asistente de casa
Elegís dormitorios, baños, plantas y terreno, y ves las dos plantas antes de generarla.

<img src="docs/screenshots/asistente.png" width="400" alt="Asistente con vista previa de una casa de dos plantas">

### 🛋️ Diseño de un ambiente
Tres propuestas para un living de 4,20 × 3,60 m, con medidas, áreas de uso y métricas.

<img src="docs/screenshots/ambiente.png" width="400" alt="Tres propuestas de distribución para un living">

### 🧊 Vista 3D
La casa sin techo, con sombras y los muebles en su lugar.

<img src="docs/screenshots/vista3d.png" width="400" alt="Casa en 3D sin techo">

### ⚡ Instalaciones
Bocas de luz y tomas en la capa de electricidad, con la revisión al costado.

<img src="docs/screenshots/instalaciones.png" width="400" alt="Capa de electricidad con revisión automática">

### 🧱 Estructura
Columnas sugeridas en los encuentros de muros, con fundación, losa y avisos de luces largas.

<img src="docs/screenshots/estructura.png" width="400" alt="Capa de estructura con columnas sugeridas">

### 📄 Documentos
Lista de láminas para el PDF y vista previa de la fachada sur.

<img src="docs/screenshots/documentos.png" width="400" alt="Panel de documentos con vista previa de una fachada">

### 💰 Presupuesto
Cómputo por rubro (mampostería, revoques, aberturas…) listo para cargarle precios.

<img src="docs/screenshots/presupuesto.png" width="400" alt="Presupuesto por rubros">

<a id="instalar"></a>

## 💾 Instalar

1. Descargá `ORVEX_x.y.z_x64-setup.exe` desde [Releases](https://github.com/Toomasmg/ORVEX/releases/latest).
2. Ejecutalo. Mientras el instalador no tenga firma de código, Windows SmartScreen va a mostrar un aviso: elegí **Más información → Ejecutar de todas formas**.
3. Abrí **ORVEX** desde el menú Inicio. Para actualizar, andá a **Licencia → Buscar actualizaciones**.

Sin clave de licencia la app funciona completa, pero los PDF salen con la marca «VERSION DE PRUEBA».

<details>
<summary><b>Límites de esta versión</b></summary>

- Los resultados son orientativos: no reemplazan cálculo estructural, normas locales ni la firma de un profesional.
- «Amoblar con propuestas» trabaja con ambientes rectangulares de 1,50 a 12 m de lado.
- En la planta alta de una casa de dos plantas la escalera no se dibuja; se ve en la planta baja.
- Solo Windows 10 y 11 de 64 bits.

</details>

<a id="desarrollo"></a>

## 🛠️ Desarrollo

<details>
<summary><b>Stack</b></summary>

| Capa | Tecnología |
|---|---|
| Escritorio | [Tauri 2](https://tauri.app) (Rust) sobre WebView2. Instalador NSIS y actualizaciones firmadas. |
| Interfaz y motores | JavaScript con módulos ES, sin framework ni paso de build. Los tipos van en JSDoc y los revisa `tsc --checkJs`. |
| 3D | [three.js](https://threejs.org), incluido en `app/vendor/`. |
| Pruebas | Los motores se prueban con `node --test`. La prueba e2e corre contra el `.exe` real por el protocolo de depuración de Chrome (CDP). |
| CI/CD | GitHub Actions: los tests corren en cada push y cada PR. Al subir una etiqueta se arma el instalador y se publica la versión. |

</details>

<details>
<summary><b>Requisitos e instalación en Windows</b></summary>

| Herramienta | Versión |
|---|---|
| [Node.js](https://nodejs.org) | 22 o superior |
| [Rust](https://rustup.rs) | stable, con el toolchain `x86_64-pc-windows-msvc` |
| [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) | 2022 o superior, con la carga **Desarrollo para el escritorio con C++** |
| Git | cualquiera reciente |

```powershell
# 1. Herramientas (una sola vez)
winget install OpenJS.NodeJS.LTS Rustlang.Rustup Git.Git
winget install Microsoft.VisualStudio.2022.BuildTools --override "--add Microsoft.VisualStudio.Workload.VCTools --includeRecommended --passive"
rustup default stable-msvc

# 2. Código y dependencias
git clone https://github.com/Toomasmg/ORVEX.git
cd ORVEX
npm ci

# 3. Abrir la app en modo desarrollo
npm run desktop:dev
```

Si `cargo` no aparece después de instalar Rust, cerrá la terminal y abrí una nueva.

</details>

<details>
<summary><b>Compilar y correr el ejecutable</b></summary>

```powershell
npm run desktop:build
```

| Resultado | Ruta |
|---|---|
| Ejecutable portable (se abre con doble clic) | `src-tauri\target\release\orvex.exe` |
| Instalador | `src-tauri\target\release\bundle\nsis\ORVEX_0.1.0_x64-setup.exe` |

| Comando | Para qué |
|---|---|
| `npm run check` | Revisa los tipos y corre los tests, igual que la CI. |
| `npm test` | Corre solo los tests de los motores. |
| `npm run e2e` | Compila una variante de prueba del `.exe` y recorre la app de punta a punta. Para no recompilar, agregá `-- --no-build`. |
| `npm start` | Sirve `app/` en `http://127.0.0.1:5173`. Sirve solo para depurar: lo nativo (archivos, licencia, actualizaciones) no funciona ahí. |

> [!WARNING]
> `npm run e2e` reemplaza `src-tauri\target\release\orvex.exe` por la variante de prueba, que deja abierto un puerto de depuración. Antes de distribuir el `.exe`, volvé a correr `npm run desktop:build`.

</details>

<details>
<summary><b>Configuración (sin valores secretos)</b></summary>

La app no necesita un `.env` ni variables de entorno.

| Dónde | Qué | ¿Secreto? |
|---|---|---|
| `PORT` | Puerto de `npm start`. Si no se define, usa `5173`. | No |
| `src-tauri/tauri.conf.json` | Versión, clave **pública** del actualizador y URL de `latest.json`. | No |
| `app/license/public-key.js` | Clave **pública** con la que se verifican las licencias. | No |
| `~/.orvex/updater.key` | Clave privada que firma las actualizaciones. Nunca va al repo. | **Sí** |
| `~/.orvex/license-private.json` | Clave privada para emitir licencias. Nunca va al repo. | **Sí** |

Para publicar una versión hay que cargar estos secretos en GitHub Actions: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` y, si querés firmar el instalador, `WINDOWS_CERTIFICATE` y `WINDOWS_CERTIFICATE_PASSWORD`. Los pasos están en [docs/06-publicar.md](docs/06-publicar.md).

</details>

<details>
<summary><b>Estructura de carpetas</b></summary>

```text
ORVEX/
├── app/                  Interfaz y motores (lo que carga el WebView)
│   ├── engine/           Motor de propuestas para un ambiente
│   ├── house/            Modelo de la casa, editor del plano y asistente
│   ├── freewalls/        Muros en diagonal y curvos
│   ├── bridge/           Puente entre un ambiente y la casa
│   ├── installations/    Electricidad, sanitaria, gas, pluvial y calefacción
│   ├── structure/        Columnas, vigas, losas y fundaciones
│   ├── site/  roof/      Terreno, retiros, pendiente y techo
│   ├── documents/        Láminas: plantas, fachadas, cortes y planillas
│   ├── estimate/         Cómputo y presupuesto
│   ├── export/           PDF, DXF y SVG
│   ├── license/          Licencias sin conexión
│   ├── design/           Tokens y estilos
│   └── ui/               Shell, secciones y diseñador de ambientes
├── src-tauri/            Proyecto Tauri: ventana, permisos, íconos e instalador
├── test/                 Tests de los motores
├── tools/                Prueba e2e y herramientas de licencias
├── docs/                 Producto, arquitectura, publicación, capturas y logo
└── .github/workflows/    CI e instalador de Windows
```

Cada dominio tiene su carpeta: un modelo de datos puro por un lado y su interfaz por otro. Los detalles están en [docs/03-arquitectura.md](docs/03-arquitectura.md).

</details>

<a id="contribuir"></a>

## 🤝 Contribuir

1. Creá una rama desde `main` con un nombre claro, por ejemplo `feat/escaleras-en-l`.
2. Seguí las convenciones del código:
   - una carpeta por dominio;
   - modelos puros, separados de la interfaz;
   - formatos de archivo versionados;
   - JSDoc en todo lo que se exporta;
   - textos de la interfaz en español rioplatense.
3. Corré `npm run check`. Si tocaste la interfaz, corré también `npm run e2e`. Si cambiaste la estructura, actualizá `docs/03-arquitectura.md`.
4. Escribí el mensaje del commit en español, contando qué cambia para quien usa la app.
5. Abrí un pull request contra `main`. La CI tiene que pasar antes de integrarlo.

No subas claves privadas, archivos `.env` ni `src-tauri/tauri.release.json`.

<details>
<summary><b>Licencia</b></summary>

El repositorio todavía no tiene una licencia de código abierto. Sin ella, el código no se puede reutilizar ni redistribuir sin permiso del autor. ORVEX es una aplicación comercial.

</details>

<p align="center"><sub>ORVEX · Anteproyecto orientativo, no apto para obra ni trámites</sub></p>
