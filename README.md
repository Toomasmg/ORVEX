<div align="center">

# ORVEX

**Diseñá una casa o un ambiente y obtené planos acotados, 3D y documentación orientativa.**

Aplicación de escritorio para Windows · funciona sin internet · v0.1.0

![Plano de una casa de 3 dormitorios amoblada en ORVEX](docs/screenshots/plano.png)

</div>

## Qué es

ORVEX es una aplicación de escritorio para Windows que ayuda a pensar una casa sin saber de arquitectura:

- **Casa completa:** armás el plano con muros, aberturas, escaleras y muebles. También podés pedírselo al asistente, que arma casas de una o dos plantas a partir de la cantidad de dormitorios, baños y las medidas del terreno.
- **Un ambiente:** cargás las medidas, puertas y ventanas, y ORVEX propone tres distribuciones de muebles con plano acotado. La propuesta elegida se puede llevar a la casa.
- **Para pensar la obra:** suma instalaciones, estructura, terreno y techo, una vista 3D con sombras, láminas en PDF y DXF, cómputo y presupuesto.

> [!IMPORTANT]
> Lo que genera ORVEX es **orientativo**. No sirve para obra ni para trámites: los planos definitivos los firma un profesional matriculado.

## Capturas

| | |
|---|---|
| ![Asistente de casa con vista previa de dos plantas](docs/screenshots/asistente.png) | ![Tres propuestas de distribución para un living](docs/screenshots/ambiente.png) |
| **Asistente:** casas de 1 o 2 plantas a partir del programa y el terreno. | **Ambiente:** tres propuestas con medidas, circulación y métricas. |
| ![Casa en 3D sin techo, con sombras](docs/screenshots/vista3d.png) | ![Capa de electricidad con revisión](docs/screenshots/instalaciones.png) |
| **Vista 3D:** sol según la hora, cortes de muros y recorrido. | **Instalaciones:** electricidad, sanitaria, gas, pluvial y calefacción, con revisión automática. |
| ![Capa de estructura con columnas sugeridas](docs/screenshots/estructura.png) | ![Panel de documentos con vista previa de una fachada](docs/screenshots/documentos.png) |
| **Estructura:** columnas sugeridas, vigas, losa y fundación, con pre-dimensionado. | **Documentos:** plantas, fachadas, cortes con terreno, planillas y PDF con carátula. |

![Presupuesto por rubros a partir del cómputo](docs/screenshots/presupuesto.png)

## Stack

| Capa | Tecnología |
|---|---|
| Escritorio | [Tauri 2](https://tauri.app) (Rust) con WebView2. El instalador es NSIS y las actualizaciones vienen firmadas. |
| Interfaz y motores | JavaScript con módulos ES, sin framework ni paso de build. Los tipos están en JSDoc y los revisa `tsc --checkJs`. |
| 3D | [three.js](https://threejs.org), incluido en `app/vendor/` |
| Pruebas | `node --test` para los motores; el e2e corre contra el `.exe` real por el protocolo de depuración de Chrome (CDP). |
| CI/CD | GitHub Actions: los tests van en cada push y PR; el instalador y la versión publicada salen al subir una etiqueta. |

## Requisitos

Para **usar** la aplicación alcanza con Windows 10 u 11 de 64 bits. WebView2 ya viene instalado en el sistema.

Para **compilarla**:

| Herramienta | Versión | Notas |
|---|---|---|
| [Node.js](https://nodejs.org) | 22 o superior | Es la versión que usa la CI. |
| [Rust](https://rustup.rs) | stable, toolchain `x86_64-pc-windows-msvc` | Se instala con `rustup`. |
| [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) | 2022 o superior | Con la carga de trabajo **Desarrollo para el escritorio con C++**. |
| Git | cualquiera reciente | |

## Instalación

### Como usuario

1. Descargá `ORVEX_x.y.z_x64-setup.exe` desde [Releases](https://github.com/Toomasmg/ORVEX/releases/latest).
2. Ejecutalo. Mientras el instalador no tenga firma de código, Windows SmartScreen muestra un aviso: elegí **Más información → Ejecutar de todas formas**.
3. Abrí **ORVEX** desde el menú Inicio. Las actualizaciones se buscan en **Licencia → Buscar actualizaciones**.

### Como desarrollador (Windows)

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

> [!TIP]
> Si después de instalar Rust o las Build Tools `cargo` no aparece, cerrá y volvé a abrir la terminal.

## Compilar y ejecutar

```powershell
npm run desktop:build
```

| Resultado | Ruta |
|---|---|
| Ejecutable portable | `src-tauri\target\release\orvex.exe` |
| Instalador | `src-tauri\target\release\bundle\nsis\ORVEX_0.1.0_x64-setup.exe` |

El ejecutable se abre con doble clic y no necesita instalación. La primera compilación tarda varios minutos; las siguientes son incrementales.

### Otros comandos

| Comando | Para qué |
|---|---|
| `npm run check` | Revisa los tipos y corre los tests. Es lo mismo que corre la CI. |
| `npm test` | Corre solo los tests de los motores. |
| `npm run e2e` | Compila una variante de prueba del `.exe`, la abre con un perfil temporal y recorre la app. Si ya está compilada, sumá `-- --no-build`. |
| `npm start` | Sirve `app/` en `http://127.0.0.1:5173`. Es solo para depurar: las funciones nativas (guardar archivos, licencia, actualizaciones) no andan. |

> [!WARNING]
> `npm run e2e` pisa `src-tauri\target\release\orvex.exe` con la variante de prueba, que deja abierto un puerto de depuración. Antes de distribuir, volvé a correr `npm run desktop:build`.

## Configuración

La app no necesita archivo `.env` ni variables de entorno para funcionar. Estos son los puntos configurables:

| Dónde | Qué | ¿Secreto? |
|---|---|---|
| `PORT` (variable de entorno) | Puerto de `npm start`. Si no se define, usa `5173`. | No |
| `src-tauri/tauri.conf.json` | La versión, la clave **pública** del actualizador y la URL de `latest.json` en Releases. | No |
| `app/license/public-key.js` | Clave **pública** para verificar licencias. | No |
| `~/.orvex/updater.key` | Clave privada que firma las actualizaciones. **No se sube al repo.** | **Sí** |
| `~/.orvex/license-private.json` | Clave privada para emitir licencias. **No se sube al repo.** | **Sí** |

Secretos de GitHub Actions para publicar una versión. Se cargan en *Settings → Secrets and variables → Actions*:

| Secreto | Uso |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | El contenido de `~/.orvex/updater.key`. |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Su contraseña; puede quedar vacía. |
| `WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD` | Opcionales: certificado `.pfx` en base64 para firmar el instalador. |

El paso a paso para publicar versiones y emitir licencias está en [docs/06-publicar.md](docs/06-publicar.md).

## Estructura

```text
ORVEX/
├── app/                  Interfaz y motores (lo que carga el WebView)
│   ├── index.html        Pantalla única con todas las secciones
│   ├── app.js            Punto de entrada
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
│   ├── license/          Verificación de licencias sin conexión
│   ├── design/           Tokens y estilos del shell
│   └── ui/               Shell, secciones y pantalla del diseñador de ambientes
├── src-tauri/            Proyecto Tauri: ventana, permisos, íconos e instalador
├── test/                 Tests de los motores (node --test)
├── tools/
│   ├── e2e/              Prueba de punta a punta contra el .exe real
│   └── license/          Generar claves y emitir licencias
├── docs/                 Producto, arquitectura, publicación y capturas
└── .github/workflows/    CI e instalador de Windows
```

Cada dominio tiene su carpeta con un modelo de datos puro (entra un dato, sale otro) separado de su interfaz. Los detalles están en [docs/03-arquitectura.md](docs/03-arquitectura.md).

## Cómo contribuir

1. Creá una rama desde `main` con un nombre descriptivo, por ejemplo `feat/escaleras-en-l` o `fix/cotas-curvas`.
2. Respetá las convenciones del código:
   - una carpeta por dominio;
   - modelos puros, sin acceso a la pantalla;
   - formatos de archivo versionados;
   - JSDoc en lo que se exporta;
   - textos de la interfaz en español rioplatense.
3. Agregá o ajustá los tests en `test/` y corré `npm run check`. Si tocaste la interfaz, corré también `npm run e2e`.
4. Si cambiaste la estructura, actualizá `docs/03-arquitectura.md`.
5. Escribí el mensaje del commit en español, describiendo qué cambia para quien usa la app. Por ejemplo: «Vigas dibujadas a mano en la capa Estructura».
6. Abrí un pull request contra `main`. La CI tiene que pasar antes de integrarlo.

No subas claves privadas, archivos `.env` ni `src-tauri/tauri.release.json`. El `.gitignore` ya excluye los más comunes.

## Licencia

El repositorio todavía no tiene una licencia de código abierto. Sin ella, el código no se puede reutilizar ni redistribuir sin permiso del autor.

ORVEX es una aplicación comercial. Sin clave de licencia funciona completa, pero los PDF salen con la marca «VERSION DE PRUEBA».
