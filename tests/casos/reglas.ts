// Un caso por cada regla de la hoja «Reglas» del catálogo (R002–R020), en palabras, para la prueba y el reporte.
// La prueba de cada una está en tests/matriz-reglas.test.ts con el mismo id.
export type CasoRegla = { regla: string; caso: string; esperado: string };

export const CASOS_REGLAS: CasoRegla[] = [
  { regla: "R002", caso: "Paciente con régimen de sueldos pide D01; una empresa no puede usar D01; nutriólogo sin cédula", esperado: "D01 pasa; con la empresa se bloquea; sin cédula avisa que no será deducible" },
  { regla: "R003", caso: "Paciente paga en efectivo y quiere deducir", esperado: "PUE, forma 01 y aviso de que el efectivo impide la deducción" },
  { regla: "R004", caso: "Paga con tarjeta de débito; otra se queda pendiente", esperado: "PUE con 28; la pendiente va PPD con 99 y complemento a más tardar el día 5 del mes siguiente" },
  { regla: "R005", caso: "Paciente en RESICO pide D01 y luego G03", esperado: "D01 se bloquea; G03 pasa con el aviso de RESICO" },
  { regla: "R006", caso: "Psicóloga en actividades profesionales (612) le factura $580 a una empresa", esperado: "Retención de 10% de ISR ($50) y dos tercios del IVA ($53.33): recibe $476.67" },
  { regla: "R007", caso: "Nutrióloga en RESICO (626) le factura $580 a una empresa", esperado: "Retención de 1.25% de ISR ($6.25)" },
  { regla: "R008", caso: "Consulta de nutrición y fruta vendida aparte en la misma factura", esperado: "Dos renglones, cada uno con su clave, unidad e IVA" },
  { regla: "R009", caso: "Un servicio con una unidad que no es de servicio", esperado: "Se bloquea: los servicios van con E48" },
  { regla: "R010", caso: "Plantillas por par y un producto con una unidad que no es de venta", esperado: "PR pasa; la otra unidad se bloquea" },
  { regla: "R011", caso: "Venta que nadie pidió facturar", esperado: "Público en general, uso S01, y entra a la factura global, cuyo XML pasa el esquema del SAT" },
  { regla: "R012", caso: "Consulta médica de un médico con cédula que la presta y la factura", esperado: "Exenta; sin título médico, o si la presta otra persona, no se exenta" },
  { regla: "R013", caso: "XML de una consulta exenta y de una medicina a tasa 0%", esperado: "Exento sin tasa ni importe; tasa 0 con TasaOCuota 0.000000 e importe en cero" },
  { regla: "R014", caso: "Médico le factura una consulta exenta a una empresa", esperado: "Retención de 10% de ISR y nada de IVA retenido" },
  { regla: "R015", caso: "Médico factura la consulta y una medicina vendida aparte", esperado: "Consulta exenta y medicina al 0%, en renglones separados" },
  { regla: "R016", caso: "Una clínica S.A. de C.V. quiere darse de alta", esperado: "Fuera del alcance: Fissa es para personas físicas (su RFC es de empresa)" },
  { regla: "R017", caso: "Paciente con discapacidad pide D02", esperado: "Pasa con el aviso del certificado de una institución pública" },
  { regla: "R018", caso: "Venta de lentes graduados para deducir", esperado: "Aviso para describir la graduación y del tope de $2,500" },
  { regla: "R019", caso: "Consultorio en la frontera norte con aviso y acuse, en 2026", esperado: "8% de IVA; fuera de la franja o sin acuse, 16%" },
  { regla: "R020", caso: "Cancelar una factura de 2026 de más de $1,000", esperado: "Plazo hasta abril de 2027, con aceptación del paciente; ya pagada en parcialidades, no" },
];
