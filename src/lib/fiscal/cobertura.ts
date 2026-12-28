/**
 * Dónde se aplica cada regla del catálogo (hoja «Reglas»). Es documentación viva: la muestra
 * /admin/reglas y la prueba `cobertura.test.ts` comprueba que cada regla del catálogo tiene su fila
 * y que las «aplicadas» de verdad aparecen en el código que se indica.
 */
export type EstadoCobertura = "APLICADA" | "AVISO" | "FUERA_DE_ALCANCE";

export const COBERTURA: Record<string, { estado: EstadoCobertura; donde: string; como: string }> = {
  R002: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Uso D01 solo con régimen y forma de pago compatibles; aviso de cédula para psicología y nutrición; 626 sin deducción." },
  R003: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Efectivo liquidado: PUE y forma 01; aviso de que impide la deducción personal." },
  R004: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "PUE con la forma real; pendiente: PPD y 99 con complemento de pago (bloque 7)." },
  R005: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Aviso de deducibilidad para receptor RESICO (626)." },
  R006: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Persona moral a régimen 612: ISR 10% y dos terceras partes del IVA trasladado." },
  R007: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Persona moral a RESICO: ISR 1.25%." },
  R008: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Servicio y venta en renglones propios; los insumos de la consulta no se facturan aparte." },
  R009: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Servicio con unidad E48; otra unidad bloquea." },
  R010: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Producto con H87, PR, XBX, XPK, KGM o XTU según su unidad de venta; otra bloquea." },
  R011: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Ventas que nadie pidió facturar: venta al público y factura global (bloque 7)." },
  R012: { estado: "APLICADA", donde: "src/lib/catalogo/decision.ts", como: "Acto médico exento solo con título médico o dentista, cédula y que el titular preste el servicio." },
  R013: { estado: "APLICADA", donde: "src/lib/catalogo/decision.ts", como: "Exento con factor Exento sin tasa ni importe; tasa 0 con factor Tasa 0 (src/lib/facturacion/cfdi.ts). Tasa nula nunca es 0." },
  R014: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Honorarios médicos exentos a persona moral: solo retención de ISR, sin IVA retenido." },
  R015: { estado: "AVISO", donde: "src/lib/fiscal/motor.ts", como: "Consulta exenta y venta a tasa 0% en renglones separados; el acreditamiento es de la contabilidad, no de la factura." },
  R016: { estado: "FUERA_DE_ALCANCE", donde: "—", como: "Fissa factura a personas físicas profesionales; una S.A. de C.V. no se da de alta." },
  R017: { estado: "AVISO", donde: "src/lib/fiscal/motor.ts", como: "D02 para gastos de discapacidad con aviso de la constancia requerida." },
  R018: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "Lentes graduados (C035 y C036): aviso para describir la graduación y del tope de $2,500." },
  R019: { estado: "APLICADA", donde: "src/lib/fiscal/motor.ts", como: "8% solo con consultorio en franja, aviso y folio de acuse, dentro de la vigencia 2026 y clave con estímulo." },
  R020: { estado: "APLICADA", donde: "src/lib/fiscal/cancelacion.ts", como: "Cancelación con motivo, plazo hasta la anual y aceptación del receptor (bloque 7)." },
};

export const ETIQUETA_COBERTURA: Record<EstadoCobertura, string> = {
  APLICADA: "Aplicada al facturar",
  AVISO: "Solo aviso",
  FUERA_DE_ALCANCE: "Fuera del alcance",
};
