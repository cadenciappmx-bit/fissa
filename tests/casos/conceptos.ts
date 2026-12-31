// Matriz de casos del bloque 10: un caso por cada concepto del catálogo maestro (hoja «Maestro»).
// Los resultados esperados están escritos a mano, a partir de la hoja y su fundamento: no se calculan con el
// mismo código que se prueba. Si la hoja cambia, esta tabla se revisa con ella (una prueba exige un caso por concepto).
import type { ArticuloParaDecision, Confirmacion, Resolucion, Titulo } from "@/lib/catalogo/decision";

export type Emisor = "podologo" | "nutriologo" | "psicologo" | "fisioterapeuta" | "medico" | "dentista" | "optometrista" | "enfermera" | "laboratorio" | "otro";

export const EMISORES: Record<Emisor, { titulo: Titulo; cedula: string | null; texto: string }> = {
  podologo: { titulo: "OTRO", cedula: "12345678", texto: "Podólogo" },
  nutriologo: { titulo: "OTRO", cedula: "12345678", texto: "Nutriólogo" },
  psicologo: { titulo: "OTRO", cedula: "12345678", texto: "Psicólogo" },
  fisioterapeuta: { titulo: "OTRO", cedula: "12345678", texto: "Fisioterapeuta" },
  medico: { titulo: "MEDICO", cedula: "12345678", texto: "Médico con cédula" },
  dentista: { titulo: "CIRUJANO_DENTISTA", cedula: "12345678", texto: "Cirujano dentista con cédula" },
  optometrista: { titulo: "OTRO", cedula: "12345678", texto: "Optometrista" },
  enfermera: { titulo: "OTRO", cedula: "12345678", texto: "Enfermería" },
  laboratorio: { titulo: "OTRO", cedula: null, texto: "Laboratorio privado" },
  otro: { titulo: "OTRO", cedula: null, texto: "Profesional sin título médico" },
};

export type Esperado =
  | { emite: true; clave: string; unidad: string; iva: "TASA_16" | "TASA_0" | "EXENTO"; regla?: string }
  | { emite: false; motivo: RegExp; pregunta?: keyof Confirmacion };

export type CasoConcepto = {
  conceptoId: string;
  caso: string; // en palabras, para el reporte
  emisor: Emisor;
  confirmacion?: Confirmacion;
  articulo?: { claveSat: string; unidad: string; descripcion: string };
  resolucion?: Pick<Resolucion, "supuesto" | "claveSat" | "unidad" | "factor" | "tasa" | "documento">;
  esperado: Esperado;
};

const ord: Confirmacion = { ordinario: "si" };
const prestador: Confirmacion = { prestador: "si" };

/** Caso principal de cada concepto: cómo se factura de ordinario. */
export const CASOS_CONCEPTOS: CasoConcepto[] = [
  // Podología (ACTO_ORDINARIO: se confirma una vez que es la atención ordinaria → 16%)
  { conceptoId: "C002", caso: "Podólogo confirma que es su atención ordinaria", emisor: "podologo", confirmacion: ord, esperado: { emite: true, clave: "85121703", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C003", caso: "Quiropodia como atención ordinaria", emisor: "podologo", confirmacion: ord, esperado: { emite: true, clave: "85121703", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C004", caso: "Uña encarnada como atención ordinaria", emisor: "podologo", confirmacion: ord, esperado: { emite: true, clave: "85121703", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C005", caso: "Curación de pie diabético como atención ordinaria", emisor: "podologo", confirmacion: ord, esperado: { emite: true, clave: "85121703", unidad: "E48", iva: "TASA_16" } },
  // Productos: el artículo identificado da clave y unidad; la hoja, el IVA
  { conceptoId: "C007", caso: "Clotrimazol en crema vendido aparte", emisor: "podologo", articulo: { claveSat: "51101805", unidad: "XTU", descripcion: "Clotrimazol crema 20 g" }, esperado: { emite: true, clave: "51101805", unidad: "XTU", iva: "TASA_0" } },
  { conceptoId: "C008", caso: "Crema hidratante para pies", emisor: "podologo", articulo: { claveSat: "53131614", unidad: "XTU", descripcion: "Crema de urea para pies" }, esperado: { emite: true, clave: "53131614", unidad: "XTU", iva: "TASA_16" } },
  { conceptoId: "C009", caso: "Plantillas a la medida, por par", emisor: "podologo", articulo: { claveSat: "46182208", unidad: "PR", descripcion: "Plantillas ortopédicas" }, esperado: { emite: true, clave: "46182208", unidad: "PR", iva: "TASA_16" } },
  { conceptoId: "C010", caso: "Paquete de gasas vendido aparte", emisor: "podologo", articulo: { claveSat: "42311512", unidad: "XPK", descripcion: "Gasas estériles 10 piezas" }, esperado: { emite: true, clave: "42311512", unidad: "XPK", iva: "TASA_16" } },
  // Nutrición
  { conceptoId: "C011", caso: "Consulta de nutrición", emisor: "nutriologo", esperado: { emite: true, clave: "85151600", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C012", caso: "Plan de alimentación descrito como programación de la nutrición", emisor: "nutriologo", confirmacion: { clave: "85151601" }, esperado: { emite: true, clave: "85151601", unidad: "E48", iva: "TASA_16" } },
  {
    conceptoId: "C013",
    caso: "Medición cobrada aparte, con resolución documentada por administración",
    emisor: "nutriologo",
    confirmacion: { incluida: "no" },
    resolucion: { supuesto: "AUTONOMO", claveSat: "85151600", unidad: "E48", factor: "Tasa", tasa: 0.16, documento: "Resolución de prueba M-1" },
    esperado: { emite: true, clave: "85151600", unidad: "E48", iva: "TASA_16" },
  },
  { conceptoId: "C014", caso: "Consulta en línea a paciente en México", emisor: "nutriologo", confirmacion: { territorio: "si" }, esperado: { emite: true, clave: "85151600", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C015", caso: "Suplemento vitamínico: no es medicina ni alimento, va al 16%", emisor: "nutriologo", articulo: { claveSat: "51191905", unidad: "XBX", descripcion: "Multivitamínico 30 tabletas" }, esperado: { emite: true, clave: "51191905", unidad: "XBX", iva: "TASA_16" } },
  { conceptoId: "C016", caso: "Plátano por kilo: alimento sin preparar al 0%", emisor: "nutriologo", articulo: { claveSat: "50307025", unidad: "KGM", descripcion: "Plátano" }, esperado: { emite: true, clave: "50307025", unidad: "KGM", iva: "TASA_0" } },
  // Psicología y terapias (gravadas al 16%)
  { conceptoId: "C017", caso: "Consulta psicológica", emisor: "psicologo", esperado: { emite: true, clave: "85121608", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C018", caso: "Psicoterapia", emisor: "psicologo", esperado: { emite: true, clave: "85121701", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C019", caso: "Consulta psiquiátrica de médico con cédula que la da y la factura", emisor: "medico", confirmacion: prestador, esperado: { emite: true, clave: "85121607", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C020", caso: "Sesión de fisioterapia", emisor: "fisioterapeuta", esperado: { emite: true, clave: "85122101", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C021", caso: "Rehabilitación deportiva", emisor: "fisioterapeuta", esperado: { emite: true, clave: "85122104", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C022", caso: "Terapia ocupacional", emisor: "fisioterapeuta", esperado: { emite: true, clave: "85122102", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C023", caso: "Terapia de lenguaje descrita como logopedia", emisor: "fisioterapeuta", confirmacion: { clave: "85121704" }, esperado: { emite: true, clave: "85121704", unidad: "E48", iva: "TASA_16" } },
  // Medicina (acto médico exento: título de médico, cédula y que el titular preste el servicio)
  { conceptoId: "C024", caso: "Consulta médica", emisor: "medico", confirmacion: prestador, esperado: { emite: true, clave: "85121502", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C025", caso: "Visita a domicilio", emisor: "medico", confirmacion: prestador, esperado: { emite: true, clave: "85121501", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C026", caso: "Consulta de seguimiento", emisor: "medico", confirmacion: prestador, esperado: { emite: true, clave: "85121503", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C027", caso: "Consulta de dermatología", emisor: "medico", confirmacion: { prestador: "si", clave: "85121611" }, esperado: { emite: true, clave: "85121611", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C028", caso: "Consulta oftalmológica", emisor: "medico", confirmacion: prestador, esperado: { emite: true, clave: "85121610", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  // Odontología (exento con título de cirujano dentista)
  { conceptoId: "C030", caso: "Consulta dental", emisor: "dentista", confirmacion: prestador, esperado: { emite: true, clave: "85122001", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C031", caso: "Ortodoncia", emisor: "dentista", confirmacion: prestador, esperado: { emite: true, clave: "85122005", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C032", caso: "Cirugía maxilofacial", emisor: "dentista", confirmacion: prestador, esperado: { emite: true, clave: "85122004", unidad: "E48", iva: "EXENTO", regla: "R012" } },
  { conceptoId: "C033", caso: "Limpieza de higienista cobrada aparte: 16%", emisor: "otro", confirmacion: { independiente: "si" }, esperado: { emite: true, clave: "85122002", unidad: "E48", iva: "TASA_16" } },
  // Optometría
  { conceptoId: "C034", caso: "Examen de la vista como atención ordinaria", emisor: "optometrista", confirmacion: ord, esperado: { emite: true, clave: "85121702", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C035", caso: "Lentes graduados, armazón y micas", emisor: "optometrista", articulo: { claveSat: "42142901", unidad: "H87", descripcion: "Lentes graduados -1.25" }, esperado: { emite: true, clave: "42142901", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C036", caso: "Lentes de contacto graduados, por caja", emisor: "optometrista", articulo: { claveSat: "42183065", unidad: "XBX", descripcion: "Lentes de contacto -2.00 caja de 6" }, esperado: { emite: true, clave: "42183065", unidad: "XBX", iva: "TASA_16" } },
  // Enfermería y laboratorio
  { conceptoId: "C037", caso: "Aplicación de inyección", emisor: "enfermera", esperado: { emite: true, clave: "85101601", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C038", caso: "Biometría en laboratorio privado, cobrada aparte", emisor: "laboratorio", confirmacion: { independiente: "si" }, esperado: { emite: true, clave: "85121801", unidad: "E48", iva: "TASA_16" } },
  { conceptoId: "C039", caso: "Examen de orina en laboratorio privado", emisor: "laboratorio", confirmacion: { independiente: "si" }, esperado: { emite: true, clave: "85121805", unidad: "E48", iva: "TASA_16" } },
  {
    conceptoId: "C040",
    caso: "Ultrasonido con diagnóstico, con resolución documentada por administración",
    emisor: "medico",
    confirmacion: { estudio: "ultrasonido", alcance: "DIAGNOSTICO" },
    resolucion: { supuesto: "ULTRASONIDO:DIAGNOSTICO", claveSat: "85121807", unidad: "E48", factor: "Exento", tasa: null, documento: "Resolución de prueba U-1" },
    esperado: { emite: true, clave: "85121807", unidad: "E48", iva: "EXENTO" },
  },
  { conceptoId: "C041", caso: "Andadera para rehabilitación", emisor: "fisioterapeuta", articulo: { claveSat: "42211506", unidad: "H87", descripcion: "Andadera plegable" }, esperado: { emite: true, clave: "42211506", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C042", caso: "Aparato auditivo", emisor: "otro", articulo: { claveSat: "42211705", unidad: "H87", descripcion: "Auxiliar auditivo retroauricular" }, esperado: { emite: true, clave: "42211705", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C043", caso: "Libro de recetas: sin tasa 0% en el art. 2-A, va al 16% con la clave elegida", emisor: "nutriologo", articulo: { claveSat: "60105608", unidad: "H87", descripcion: "Recetario saludable" }, esperado: { emite: true, clave: "60105608", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C044", caso: "Cepillo dental", emisor: "dentista", articulo: { claveSat: "53131503", unidad: "H87", descripcion: "Cepillo dental suave" }, esperado: { emite: true, clave: "53131503", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C045", caso: "Guantes de exploración por caja", emisor: "enfermera", articulo: { claveSat: "42132203", unidad: "XBX", descripcion: "Guantes de nitrilo caja con 100" }, esperado: { emite: true, clave: "42132203", unidad: "XBX", iva: "TASA_16" } },
  { conceptoId: "C046", caso: "Glucómetro", emisor: "medico", articulo: { claveSat: "41116201", unidad: "H87", descripcion: "Glucómetro con 10 tiras" }, esperado: { emite: true, clave: "41116201", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C047", caso: "Férula de muñeca", emisor: "fisioterapeuta", articulo: { claveSat: "46182204", unidad: "H87", descripcion: "Férula de muñeca ajustable" }, esperado: { emite: true, clave: "46182204", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C048", caso: "Gel para ultrasonido", emisor: "fisioterapeuta", articulo: { claveSat: "42201708", unidad: "H87", descripcion: "Gel conductor 250 ml" }, esperado: { emite: true, clave: "42201708", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C049", caso: "Material didáctico de terapia", emisor: "psicologo", articulo: { claveSat: "60141102", unidad: "H87", descripcion: "Rompecabezas de madera" }, esperado: { emite: true, clave: "60141102", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C050", caso: "Solución para lentes de contacto", emisor: "optometrista", articulo: { claveSat: "42142914", unidad: "H87", descripcion: "Solución multipropósito 360 ml" }, esperado: { emite: true, clave: "42142914", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C051", caso: "Pilas para aparato auditivo", emisor: "otro", articulo: { claveSat: "26111714", unidad: "XPK", descripcion: "Pilas 312 paquete con 6" }, esperado: { emite: true, clave: "26111714", unidad: "XPK", iva: "TASA_16" } },
  { conceptoId: "C052", caso: "Protector solar", emisor: "medico", articulo: { claveSat: "53131609", unidad: "H87", descripcion: "Protector solar FPS 50" }, esperado: { emite: true, clave: "53131609", unidad: "H87", iva: "TASA_16" } },
  { conceptoId: "C053", caso: "Toallas sanitarias: tasa 0% (LIVA art. 2-A, fr. I, inciso j)", emisor: "medico", articulo: { claveSat: "53131615", unidad: "XPK", descripcion: "Toallas sanitarias paquete con 10" }, esperado: { emite: true, clave: "53131615", unidad: "XPK", iva: "TASA_0" } },
  { conceptoId: "C054", caso: "Jugo: bebida distinta de la leche, va al 16%", emisor: "nutriologo", articulo: { claveSat: "50202304", unidad: "H87", descripcion: "Jugo verde 500 ml" }, esperado: { emite: true, clave: "50202304", unidad: "H87", iva: "TASA_16" } },
];

/** Lo que NO se debe poder facturar así: un caso por cada tipo de condición de la hoja. */
export const CASOS_BLOQUEO: CasoConcepto[] = [
  { conceptoId: "C002", caso: "Sin confirmar si es atención ordinaria: se pregunta una vez", emisor: "podologo", esperado: { emite: false, motivo: /Confirma una vez/, pregunta: "ordinario" } },
  { conceptoId: "C002", caso: "Pide exentarla: no basta su respuesta, se abre revisión", emisor: "podologo", confirmacion: { ordinario: "exencion_solicitada" }, esperado: { emite: false, motivo: /exento/ } },
  { conceptoId: "C007", caso: "Medicina sin identificar el producto", emisor: "podologo", esperado: { emite: false, motivo: /Falta identificar/ } },
  { conceptoId: "C012", caso: "Plan de alimentación sin decir qué describe mejor lo que cobra", emisor: "nutriologo", esperado: { emite: false, motivo: /qué describe mejor/, pregunta: "clave" } },
  { conceptoId: "C013", caso: "Medición incluida en la consulta: no se cobra aparte", emisor: "nutriologo", confirmacion: { incluida: "si" }, esperado: { emite: false, motivo: /no se cobra en un renglón aparte/ } },
  { conceptoId: "C013", caso: "Medición aparte sin resolución documentada", emisor: "nutriologo", confirmacion: { incluida: "no" }, esperado: { emite: false, motivo: /resolución documentada/ } },
  { conceptoId: "C014", caso: "Consulta en línea a paciente en el extranjero", emisor: "nutriologo", confirmacion: { territorio: "no" }, esperado: { emite: false, motivo: /extranjero/ } },
  { conceptoId: "C024", caso: "Consulta médica de quien no tiene título de médico: no se exenta", emisor: "otro", confirmacion: prestador, esperado: { emite: false, motivo: /título/ } },
  { conceptoId: "C024", caso: "Consulta médica que presta otra persona o cobra una clínica", emisor: "medico", confirmacion: { prestador: "no" }, esperado: { emite: false, motivo: /el trato cambia/ } },
  { conceptoId: "C027", caso: "Especialidad sin elegir cuál", emisor: "medico", confirmacion: prestador, esperado: { emite: false, motivo: /especialidad/, pregunta: "clave" } },
  { conceptoId: "C030", caso: "Consulta dental de un médico (no cirujano dentista)", emisor: "medico", confirmacion: prestador, esperado: { emite: false, motivo: /título/ } },
  { conceptoId: "C033", caso: "Limpieza dentro de una consulta dental: no se factura aparte", emisor: "otro", confirmacion: { independiente: "no" }, esperado: { emite: false, motivo: /no se factura aparte/ } },
  { conceptoId: "C040", caso: "Ultrasonido sin decir qué se cobra", emisor: "medico", confirmacion: { estudio: "ultrasonido" }, esperado: { emite: false, motivo: /qué se cobra/, pregunta: "alcance" } },
  { conceptoId: "C040", caso: "Ultrasonido sin resolución documentada", emisor: "medico", confirmacion: { estudio: "ultrasonido", alcance: "DIAGNOSTICO" }, esperado: { emite: false, motivo: /resolución documentada/ } },
];

export function articuloDe(c: CasoConcepto): ArticuloParaDecision | null {
  if (!c.articulo) return null;
  return { id: `a-${c.conceptoId}`, estado: "IDENTIFICADO", conceptoId: c.conceptoId, claveSat: c.articulo.claveSat, unidadVenta: c.articulo.unidad, fuenteClave: "XML_PROVEEDOR", version: 1, motivo: null };
}

export function resolucionesDe(c: CasoConcepto): Resolucion[] {
  if (!c.resolucion) return [];
  return [{ id: `r-${c.conceptoId}`, conceptoId: c.conceptoId, profesionalId: null, vigenteDesde: new Date("2026-01-01T06:00:00Z"), vigenteHasta: null, version: 1, ...c.resolucion }];
}
