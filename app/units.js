// Formato de medidas en un solo lugar. Todo el sistema trabaja en centímetros enteros o con medio centímetro (la grilla de
// ambientes es de 2,5 cm): se redondea al centímetro "hacia arriba en la mitad" (277,5 cm → 2,78 m), como se lee en un plano.
// `(cm / 100).toFixed(2)` no sirve para esto: 2,775 se guarda como 2,77499… y mostraba 2,77.

/** Centímetros redondeados al entero (la mitad sube). */
export const roundCm = (cm) => Math.round(cm + 1e-9);

/** "2.78": metros con dos decimales y punto, para campos numéricos. */
export const metersText = (cm) => (roundCm(cm) / 100).toFixed(2);

/** "2,78": metros con coma, sin unidad. */
export const metersComma = (cm) => metersText(cm).replace('.', ',');

/** "2,78 m": medida para mostrar. */
export const fmtM = (cm) => `${metersComma(cm)} m`;
