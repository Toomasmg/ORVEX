# Análisis de competencia — 30/11/2026

## Cómo se hizo (y sus límites)
- Se abrió un Chrome aislado con depuración local y se inspeccionaron con **REA** (`inspect_web_page`, modo pasivo, sin ejecutar JS ni hacer clics) las páginas públicas de: Planner 5D, RoomSketcher, Homestyler, Floorplanner y ReimagineHome.
- Se extrajo el texto visible (propuesta de valor, funciones, cifras) y los recursos cargados. Se complementó con búsquedas web de precios y reseñas.
- **Límites:** solo se vieron las *landing pages*. No se entró a los editores (piden cuenta), así que **no se sabe cómo generan ni calculan** sus planos. De la parte técnica solo hay un dato firme: ReimagineHome usa Next.js (rutas `/_next/static/...` y Turbopack). En los otros cuatro sitios no hubo señales de stack. No se copió código ni recursos de nadie.
- Las cifras (usuarios, modelos, etc.) son **autodeclaradas por cada empresa** (marketing), no verificadas.

## Fichas

| | Qué es | Funciones que anuncian | Modelo / precio |
|---|---|---|---|
| **Planner 5D** (Lituania, 2011) | Editor 2D/3D todo-en-uno. «100M+ usuarios» | Reconocimiento de plano con IA, **distribución automática de muebles**, generador automático de ambientes, +8.000 objetos, renders 4K, lista de compras, costo estimado, mood boards, recorrido 360º, AR, importar modelos 3D, apps en todas las plataformas, diseño con IA | Freemium. Reseñas citan precio alto en países de moneda débil. Precio actual no confirmado |
| **RoomSketcher** (Noruega) | Creador de planos para profesionales y particulares. «10M+ usuarios, 170+ países» | Planos 2D/3D, render con IA y prompts, Live 3D, vistas 360, marca propia en planos, captura con LiDAR del celular, **servicio de dibujo por encargo** (te lo hacen desde un boceto) | Gratis para empezar; planes de pago |
| **Homestyler** | Diseño 3D + render. «20M+ diseñadores» | Subir/dibujar plano 2D → 3D, +10M modelos 3D, +500 plantillas, cursos, desafíos semanales | Gratis con complementos pagos |
| **Floorplanner** (Países Bajos, 2007) | Planos 2D/3D simples. «50M proyectos» | 260.000 modelos 3D, API, gratis para escuelas, uso para inmobiliarias/retail | Free $0 / Plus ~$5 / Pro ~$29 al mes (según Capterra, sin confirmar en su sitio) |
| **ReimagineHome** (EE.UU.) | Rediseño con IA **a partir de fotos** | Bloquear estructura (paredes, ventanas, puertas), diseñar con **productos reales** comprables (Amazon/Shopify), recrear un look de Pinterest, lote de 50 fotos para inmobiliarias | 5 diseños gratis sin registro; foco en inmobiliarias |

## Qué aprendemos
1. **Lo básico ya está resuelto y es gratis.** Dibujar un plano y poner muebles en 3D lo hacen cinco productos con millones de usuarios. Competir ahí es perder.
2. **Ya hay distribución automática de muebles** (Planner 5D la anuncia como función). No somos los primeros; el diferencial no puede ser solo «lo hace solo».
3. **Las herramientas de IA generativa dan imágenes, no planos con medidas** (ReimagineHome, renders). La IA de texto a plano tiene límites documentados: las superficies no cierran, no son dibujos medidos y requieren revisión.
4. **Nadie se ve pensado para Argentina**: ninguna landing menciona muebles con medidas locales, tiendas ni precios en pesos. Una búsqueda en español tampoco encontró nada local (no prueba que no exista).
5. **Lo que sí se repite como valor:** lista de compras/costo, exportar con marca propia (profesionales), captura desde el celular, servicio «hecho para vos».

## Dónde podemos ganar (hipótesis a validar)
- **Medidas y muebles reales del mercado local** (cama 2 plazas 140×190, placard de 60 cm de profundidad, etc.) en español rioplatense.
- **Distribución con reglas explicables**: puertas que abren, circulación, distancia al TV, zona de uso de cada mueble. Mostrar *por qué* se puso cada cosa.
- **Plano acotado, listo para llevar**: medidas, lista de muebles con dimensiones, versión imprimible. Un solo flujo corto en lugar de un editor complejo.
- **Motor determinista** (código) para la geometría y **IA solo para interpretar pedidos y estilos**. Así el plano no «alucina» medidas.
- **Más adelante:** exportar a DXF/PDF a escala para profesionales, precios en pesos con catálogos locales.

## Riesgos que muestra el análisis
- Planner 5D puede copiar cualquier función en semanas. La defensa es el **dato local** (catálogo, precios, normativa) y la **calidad de las reglas**, no el algoritmo.
- Sin catálogo local con precios propios, el diferencial es débil. Hay que decidir pronto de dónde sale ese dato.

## Fuentes
- Páginas oficiales inspeccionadas: planner5d.com, roomsketcher.com, es.homestyler.com, floorplanner.com/es, reimaginehome.ai
- Reseñas y precios: Capterra y G2 (Planner 5D, RoomSketcher, Floorplanner, Homestyler)
- Límites de IA texto→plano: arXiv 2509.00543; guías de Coohom, Fast.io y RoomSketcher (fuentes con interés comercial)
