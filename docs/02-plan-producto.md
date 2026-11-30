# Plan de producto — ORVEX

## Propuesta
Cargás las medidas de un ambiente, dónde están las puertas y ventanas, qué muebles querés y tu estilo. En segundos obtenés **3 propuestas de distribución con plano acotado**, lista de muebles con medidas y avisos de lo que no funciona.

## Para quién
1. **Fase 1 — Gente que rediseña o amobla un ambiente** (living, dormitorio, oficina, comedor). Sin permisos ni firma profesional.
2. **Fase 3 — Profesionales** (interioristas, arquitectos): exportar a escala, marca propia, más control.

## Lo que NO es (v0.1)
No es plano de obra, de permiso ni estructural. Todo plano lleva el aviso: *«Esquema orientativo. No apto para obra ni trámites; consultá a un profesional matriculado.»*

## Decisiones de diseño
| Decisión | Motivo |
|---|---|
| Geometría la calcula **código determinista**, no la IA | La IA de texto→plano falla en medidas; el código no |
| Reglas de interiorismo explícitas (circulación, puertas, zonas de uso) | Se pueden explicar, testear y mejorar sin reentrenar nada |
| Sin build, JS/SVG nativo | Cero dependencias; se prueba abriendo un servidor local |
| Medidas en cm internamente, metros en pantalla | Evita errores de unidades |
| IA en fases siguientes: interpretar texto, estilo, renders | Es donde aporta sin arriesgar la precisión |

## Alcance v0.1 (construido)
- 7 tipos de ambiente: living, dormitorio, oficina, comedor, cocina, baño, lavadero.
- Medidas del ambiente + aberturas (puertas/ventanas) en cualquier pared.
- Mueble principal elegible (tamaño de sofá, cama, escritorio, mesa) y extras.
- 4 estilos (paleta de colores del plano + sugerencias de materiales).
- Motor: 3 propuestas distintas con restricciones duras (no pisar puertas, no tapar ventanas con muebles altos, zonas de uso libres) y chequeo de circulación (que todo sea alcanzable desde la puerta).
- Salida: plano SVG acotado, métricas, avisos, lista de muebles; descargar SVG e imprimir/PDF.
- Tests automáticos del motor sobre cientos de ambientes aleatorios.

## Roadmap
| Fase | Qué | Se valida con |
|---|---|---|
| **0.1** (hecha) | Prototipo web, motor de reglas | Que 5 personas armen su ambiente y digan si el plano les sirve |
| **0.2** (hecha en parte) | ✅ Guardar proyectos, ✅ editar a mano (arrastrar/girar/agregar/deshacer), ✅ enlace compartible, ✅ exportar/importar proyecto (.orvex), ✅ app de escritorio, ✅ compilación automática. ✅ ambientes en L, ✅ cocina y baño, ✅ columnas y partes salientes, ✅ lavadero, ✅ sofá en L, cuna y placard corredizo. Pendiente: nichos hacia afuera de la pared | Uso repetido |
| **0.3** | ✅ Pedir en texto → datos del formulario (hoy con reglas locales; una IA puede reemplazar el intérprete sin tocar el resto). ✅ Exportar PDF a escala y DXF | Menos fricción; primeros profesionales |
| **0.4** | Foto del ambiente → IA sugiere medidas aproximadas y aberturas (a confirmar por el usuario) | Precisión aceptable |
| **1.0** | ✅ Vista 3D isométrica, ✅ presupuesto con precios cargados por la persona y lista de compras (CSV). Pendiente: catálogo local con precios reales, render con IA del estilo elegido | Disposición a pagar |
| **2.0** | Profesionales: DXF/PDF a escala, marca propia, normativa por municipio | Primeros clientes que pagan |

## Métricas
- % de usuarios que llegan a una propuesta que descargan/imprimen (meta inicial 40%).
- Propuestas que el usuario marca como «útil».
- Ambientes en que el motor devuelve «no entra» (para mejorar reglas y catálogo).

## Riesgos
- **Competencia grande** (ver análisis): la defensa es dato local y reglas de calidad.
- **Medidas mal tomadas por el usuario**: validar y avisar.
- **Responsabilidad**: aviso legal visible; nada de promesas de «plano de obra».
- **Catálogo local sin fuente de datos**: decidir si es acuerdo con tiendas, carga manual o scraping autorizado.

## Pendiente de decidir con vos
1. Nombre definitivo y dominio.
2. Primera ciudad/mercado para el catálogo (Argentina → ¿AMBA?).
3. Modelo de negocio: freemium, suscripción para profesionales o comisión por compras.
