# ORVEX

**Diseña. Crea. Rediseña. Evoluciona.**

Sistema inteligente de diseño asistido para planos y distribuciones de ambientes.
Cargás medidas, puertas y ventanas, y ORVEX propone distribuciones con plano acotado.

## Estado
v0.1: **aplicación de escritorio para Windows** (Tauri) con motor de distribución por reglas (living, dormitorio, oficina, comedor).

## Requisitos para compilar
- Node.js 20+
- Rust (stable, toolchain MSVC) y Visual Studio Build Tools con "Desarrollo para el escritorio con C++"
- WebView2 (viene con Windows 10/11)

## Comandos
```
npm install            # una sola vez
npm run desktop:dev    # abre la app en modo desarrollo
npm run desktop:build  # genera el .exe y el instalador
npm test               # tests del motor
npm start              # versión en navegador, solo para desarrollo (http://127.0.0.1:5173)
```

El ejecutable queda en `src-tauri/target/release/orvex.exe` y el instalador en
`src-tauri/target/release/bundle/nsis/`.

## Compilación automática (GitHub Actions)
- **CI:** en cada cambio a `main` y en cada pull request corre `npm test`.
- **Instalador de Windows:** en la pestaña *Actions → Instalador de Windows → Run workflow* se compila y queda
  descargable como archivo. Al subir una etiqueta (`git tag v0.2.0 && git push origin v0.2.0`) además se
  publica una versión en *Releases* con `ORVEX.exe` y el instalador.

## Funciones
- 7 ambientes (living, dormitorio, oficina, comedor, cocina, baño y lavadero) con 3 propuestas distintas cada uno.
- **Ambientes en L:** se recorta una esquina; las paredes del recorte también sirven para apoyar muebles.
- **Columnas y partes salientes** (hasta 6): se descuentan de la superficie y sus caras también sirven para apoyar muebles.
- Cocina con **triángulo de trabajo** (pileta–cocina–heladera) y baño con los espacios reglamentarios alrededor del inodoro y el bidet.
- Al elegir un ambiente se cargan sus medidas típicas, mientras no hayas tocado las tuyas.
- Plano acotado en SVG, métricas y avisos de circulación.
- **Ajustar a mano:** arrastrar, girar, agregar y eliminar muebles con validación en vivo y deshacer.
- Guardar proyectos y **exportar/importar** como archivo `.orvex` (copias de seguridad o pasarlos a otra persona).
- **Vista 3D** isométrica del ambiente (se gira desde las 4 esquinas) y **presupuesto**: cargás el precio de cada mueble (se guarda en tu computadora), ves el total y bajás la lista de compras en CSV para Excel.
- **Contanos qué querés:** escribís «dormitorio de 3,5 x 3 con cama de 2 plazas y placard» y se completa el formulario (reglas locales, sin internet).
- Exportar el plano (diálogo nativo «Guardar como»): SVG, **PDF a escala** (1:20 a 1:200, con barra de 1 m) y **DXF para CAD** (capas, en cm). También imprimir.
- Funciona sin internet.

## Estructura
Ver [docs/03-arquitectura.md](docs/03-arquitectura.md).

## Identidad
Paleta: `#7C3AED` · `#B084FF` · `#C9CBD1` · `#16161D` · `#0D0D12`

> Esquema orientativo. No apto para obra ni trámites; consultá a un profesional matriculado.
