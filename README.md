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

## Funciones
- 4 ambientes (living, dormitorio, oficina, comedor) con 3 propuestas cada uno.
- Plano acotado en SVG, métricas y avisos de circulación.
- **Ajustar a mano:** arrastrar, girar, agregar y eliminar muebles con validación en vivo y deshacer.
- Guardar proyectos y exportar el plano (diálogo nativo «Guardar como»).
- Funciona sin internet.

## Estructura
Ver [docs/03-arquitectura.md](docs/03-arquitectura.md).

## Identidad
Paleta: `#7C3AED` · `#B084FF` · `#C9CBD1` · `#16161D` · `#0D0D12`

> Esquema orientativo. No apto para obra ni trámites; consultá a un profesional matriculado.
