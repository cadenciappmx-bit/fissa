// Qué facturas de un paciente le sirven para su declaración anual (deducciones personales, LISR art. 151).
// Fissa revisa lo que está en la factura: uso, régimen del paciente, forma de pago y los avisos del motor.
// El paciente aplica el tope anual de deducciones en su declaración.

export type EstadoDeducible = "DEDUCIBLE" | "REVISAR" | "NO_DEDUCIBLE" | "OTRO_USO";

export type FacturaParaDeducir = {
  id: string;
  serie: string | null;
  folio: number | null;
  estado: string;
  usoCfdi: string;
  formaPago: string;
  metodoPago: "PUE" | "PPD";
  receptorRfc: string | null;
  receptorRegimen: string | null;
  timbrada: Date | null;
  total: number;
  avisos: unknown;
  renglones: { conceptoRef: string | null; descripcion: string }[];
  pagos: { monto: number; fecha: Date; formaPago: string; vigente: boolean }[]; // vigente: timbrado y sin cancelar
};

export type Deducible = {
  facturaId: string;
  folio: string;
  fechaPago: Date; // el último pago del año
  descripcion: string;
  estado: EstadoDeducible;
  montoDeducible: number; // lo pagado en el año con medios que permiten deducir
  montoNoDeducible: number; // lo pagado en el año que no se puede deducir (efectivo, RESICO…)
  formas: string[];
  motivos: string[];
};

const USOS = new Set(["D01", "D02"]);
const EFECTIVO = "01";
const DESFASE = 6 * 3_600_000; // centro de México, UTC−6
const inicioAnio = (anio: number) => new Date(Date.UTC(anio, 0, 1) + DESFASE);
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const reglasDeAvisos = (avisos: unknown): Set<string> =>
  new Set(Array.isArray(avisos) ? avisos.map((a) => (a && typeof a === "object" && "regla" in a ? String((a as { regla: unknown }).regla) : "")) : []);

/** Clasifica una factura para el año `anio`. Devuelve null si no se pagó nada ese año o no es de una persona. */
export function clasificar(f: FacturaParaDeducir, anio: number): Deducible | null {
  if (f.estado !== "TIMBRADA" || !f.timbrada) return null;
  if (!f.receptorRfc || f.receptorRfc.length !== 13 || f.receptorRfc === "XAXX010101000") return null;
  const desde = inicioAnio(anio);
  const hasta = inicioAnio(anio + 1);
  const enAnio = (d: Date) => d >= desde && d < hasta;

  // Lo que se pagó en el año, con su forma de pago (PUE: al facturar; PPD: cada complemento).
  const pagos =
    f.metodoPago === "PUE"
      ? enAnio(f.timbrada)
        ? [{ monto: f.total, fecha: f.timbrada, formaPago: f.formaPago }]
        : []
      : f.pagos.filter((p) => p.vigente && enAnio(p.fecha));
  if (!pagos.length) return null;

  const folio = f.serie && f.folio ? `${f.serie}-${f.folio}` : f.id.slice(-6);
  const descripcion = f.renglones.map((r) => r.descripcion).join(", ");
  const fechaPago = pagos.reduce((ultima, p) => (p.fecha > ultima ? p.fecha : ultima), pagos[0].fecha);
  const pagado = r2(pagos.reduce((s, p) => s + p.monto, 0));
  const efectivo = r2(pagos.filter((p) => p.formaPago === EFECTIVO).reduce((s, p) => s + p.monto, 0));
  const formas = [...new Set(pagos.map((p) => p.formaPago))];
  const base = { facturaId: f.id, folio, fechaPago, descripcion, formas };

  if (!USOS.has(f.usoCfdi)) {
    return { ...base, estado: "OTRO_USO", montoDeducible: 0, montoNoDeducible: pagado, motivos: ["No se pidió para deducir (el uso de la factura es otro)."] };
  }
  if (f.receptorRegimen === "626") {
    return { ...base, estado: "NO_DEDUCIBLE", montoDeducible: 0, montoNoDeducible: pagado, motivos: ["Está en RESICO: ese régimen no aplica deducciones personales."] };
  }

  const motivos: string[] = [];
  let estado: EstadoDeducible = "DEDUCIBLE";
  if (efectivo > 0) motivos.push(efectivo === pagado ? "Pagada en efectivo: no se puede deducir." : "Una parte se pagó en efectivo: esa parte no se puede deducir.");
  const deducible = r2(pagado - efectivo);
  if (deducible <= 0) estado = "NO_DEDUCIBLE";

  const reglas = reglasDeAvisos(f.avisos);
  if (deducible > 0 && reglas.has("R002")) {
    estado = "REVISAR";
    motivos.push("La deducción pide que quien atiende tenga título profesional registrado: confirma tu cédula.");
  }
  if (deducible > 0 && (reglas.has("R018") || f.renglones.some((r) => r.conceptoRef === "C035" || r.conceptoRef === "C036"))) {
    estado = "REVISAR";
    motivos.push("Lentes graduados: se deducen hasta $2,500 por persona al año.");
  }
  if (deducible > 0 && f.usoCfdi === "D02") motivos.push("Por discapacidad: necesita el certificado de una institución pública.");

  return { ...base, estado, montoDeducible: deducible, montoNoDeducible: efectivo, motivos };
}

export type TotalesDeducibles = { deducible: number; revisar: number; noDeducible: number; facturas: number };

export function totales(lista: Deducible[]): TotalesDeducibles {
  const deUso = lista.filter((d) => d.estado !== "OTRO_USO");
  return {
    deducible: r2(deUso.filter((d) => d.estado === "DEDUCIBLE").reduce((s, d) => s + d.montoDeducible, 0)),
    revisar: r2(deUso.filter((d) => d.estado === "REVISAR").reduce((s, d) => s + d.montoDeducible, 0)),
    noDeducible: r2(deUso.reduce((s, d) => s + d.montoNoDeducible, 0)),
    facturas: deUso.length,
  };
}

/** El año que conviene mostrar: hasta abril, el anterior (es el que se declara); después, el actual. */
export function anioPorOmision(ahora: Date): number {
  const local = new Date(ahora.getTime() - DESFASE);
  return local.getUTCMonth() <= 3 ? local.getUTCFullYear() - 1 : local.getUTCFullYear();
}

/** Febrero a abril: temporada de declaración anual de personas físicas. */
export function temporadaDeDeclaracion(ahora: Date): boolean {
  const mes = new Date(ahora.getTime() - DESFASE).getUTCMonth();
  return mes >= 1 && mes <= 3;
}

/** Años que se pueden consultar: los dos anteriores y el actual. */
export function aniosDisponibles(ahora: Date): number[] {
  const actual = new Date(ahora.getTime() - DESFASE).getUTCFullYear();
  return [actual - 2, actual - 1, actual];
}
