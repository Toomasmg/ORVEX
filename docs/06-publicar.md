# Publicar una versión, actualizaciones y licencias

## Publicar una versión nueva
1. Subí la versión en `src-tauri/tauri.conf.json` (y `Cargo.toml`), por ejemplo `0.2.0`.
2. `git tag v0.2.0 && git push origin v0.2.0`.
3. El workflow **Instalador de Windows** compila, corre `npm run check` y publica en GitHub Releases el instalador, `ORVEX.exe` y `latest.json`. Las copias instaladas ven la versión nueva en *Licencia → Buscar actualizaciones*.

La etiqueta tiene que coincidir con la versión de `tauri.conf.json` (el workflow lo verifica).

## Secretos que hay que cargar una sola vez (Settings → Secrets and variables → Actions)
| Secreto | Qué es |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Contenido de `~/.orvex/updater.key` (clave de actualizaciones; **la pública ya está en `tauri.conf.json`**) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Su contraseña (vacía: se generó sin contraseña) |
| `WINDOWS_CERTIFICATE` / `WINDOWS_CERTIFICATE_PASSWORD` | Opcionales: certificado de firma de código `.pfx` en base64 y su contraseña |

**Guardá una copia de `~/.orvex/updater.key`**: si se pierde no se pueden firmar más actualizaciones y habría que redistribuir un instalador nuevo.

## Dos firmas distintas
- **Firma de actualizaciones** (minisign, ya configurada): garantiza que la app solo instala actualizaciones hechas por vos.
- **Firma de código de Windows** (Authenticode): hace que SmartScreen no muestre la advertencia al instalar. Requiere comprar un certificado a una autoridad (Sectigo, DigiCert, Azure Trusted Signing…). Mientras no haya certificado el instalador sale sin esa firma y Windows pide un clic extra ("Más información → Ejecutar de todas formas").

## Licencias (clave offline firmada)
- Par de claves ECDSA P-256: la **privada** está en `~/.orvex/license-private.json` (nunca al repo; hacé copia) y la **pública** en `app/license/public-key.js`.
- Emitir: `node tools/license/issue.mjs --name "Nombre Apellido" --plan personal --days 365` (sin `--days` no vence). Se la mandás a la persona; la pega en *Licencia → Activar*.
- Sin licencia la app funciona completa pero los PDF llevan la marca "VERSION DE PRUEBA - sin licencia".
- Una licencia no se puede revocar a distancia (es offline): usá vencimiento. Para cortar licencias filtradas hay que regenerar el par de claves con `keygen.mjs` y publicar una versión nueva.
