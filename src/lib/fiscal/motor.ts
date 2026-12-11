// Motor de reglas para facturar. Puro: recibe los datos y devuelve importes, impuestos y avisos.
// Lo usan la pantalla (vista previa al instante) y el servidor (que vuelve a calcular antes de timbrar).
// Cada aviso cita la clave de su regla en la hoja «Reglas al facturar» (ver catalogo-parser.ts).
import { ivaEnConsultorio, TASA, type TratamientoIva, type ZonaConsultorio } from "./iva";
import type { IvaMaestro, TipoConcepto } from "./catalogo-parser";

export const RFC_PUBLICO_GENERAL = "XAXX010101000";

export type Persona = "FISICA" | "MORAL";

export type UsoParaMotor = { clave: string; fisica: boolean; moral: boolean; regimenes: string[] };

export type RenglonEntrada = {
  conceptoId?: string | null;
  descripcion: string;
  tipo: TipoConcepto;
  iva: IvaMaestro;
  claveSat: string | null;
  unidad: string | null;
  /** Marca del SAT para la clave: null si la clave no está en el catálogo. */
  claveConEstimulo: boolean | null;
  cantidad: number;
  precio: number;
  precioConIva: boolean;
  porVerificar?: string | null; // nota del concepto «Por verificar»
};

export type FormaDePago = "01" | "02" | "03" | "04" | "28" | "29";

export type EntradaMotor = {
  emisor: { regimen: string; profesion: string; tituloMedico: boolean; sellosVencen: Date | null };
  consultorio: ZonaConsultorio & { codigoPostal: string };
  /** null: venta al público en general (va a la factura global). */
  receptor: { rfc: string; nombre: string; regimen: string; codigoPostal: string; persona: Persona } | null;
  renglones: RenglonEntrada[];
  pago: { forma: FormaDePago | null; pendiente: boolean };
  usoCfdi: string | null;
  usos: UsoParaMotor[];
  ahora: Date;
};

export type NivelAviso = "bloqueo" | "aviso" | "info";
export type Aviso = { regla: string; nivel: NivelAviso; texto: string; renglon?: number };

export type RenglonCalculado = RenglonEntrada & {
  unidad: string;
  tratamiento: TratamientoIva | null;
  valorUnitario: number; // sin IVA, hasta 6 decimales
  importe: number; // base sin IVA, hasta 6 decimales (como los impuestos del renglón)
  ivaImporte: number;
  tasaIsrRetenido: number;
  isrRetenido: number;
  tasaIvaRetenido: number;
  ivaRetenido: number;
};

export type ResultadoMotor = {
  renglones: RenglonCalculado[];
  subtotal: number;
  iva: number;
  isrRetenido: number;
  ivaRetenido: number;
  total: number;
  metodoPago: "PUE" | "PPD";
  formaPago: string;
  usoCfdi: string;
  receptor: { rfc: string; nombre: string; regimen: string; codigoPostal: string; persona: Persona };
  ventaPublico: boolean;
  avisos: Aviso[];
  puedeTimbrar: boolean;
};

export const FORMAS_DE_PAGO: { clave: FormaDePago | "pendiente"; texto: string }[] = [
  { clave: "01", texto: "Efectivo" },
  { clave: "28", texto: "Tarjeta de débito" },
  { clave: "04", texto: "Tarjeta de crédito" },
  { clave: "03", texto: "Transferencia" },
  { clave: "02", texto: "Cheque" },
  { clave: "pendiente", texto: "Todavía no me paga" },
];

const BANCARIZADAS: FormaDePago[] = ["02", "03", "04", "28", "29"];
const USOS_DEDUCCION = ["D01", "D02"];

/** Redondeo a centavos sin el error de coma flotante (1.005 → 1.01). */
/** Suma importes agrupados por tasa, redondeando cada grupo a centavos (así se resumen los impuestos en el CFDI). */
export function sumaPorTasa(montos: [tasa: number, monto: number][]): number {
  const grupos = new Map<number, number>();
  for (const [tasa, monto] of montos) grupos.set(tasa, (grupos.get(tasa) ?? 0) + monto);
  return r2([...grupos.values()].reduce((s, m) => s + r2(m), 0));
}

export function r2(n: number): number {
  return Math.round((n + Math.sign(n) * Number.EPSILON) * 100) / 100;
}
function r6(n: number): number {
  return Math.round((n + Math.sign(n) * Number.EPSILON) * 1e6) / 1e6;
}

/**
 * Importes de un renglón. En los conceptos el CFDI admite hasta 6 decimales y solo los totales del
 * comprobante van a centavos: así la base más el IVA dan exactamente lo que paga el paciente.
 * (Con importes a centavos, 1 de cada 7 precios enteros al 16% no cuadraba por un centavo.)
 */
export function calcularBase(precio: number, cantidad: number, tasa: number, conIva: boolean) {
  const valorUnitario = conIva ? r6(precio / (1 + tasa)) : r6(precio);
  const importe = r6(valorUnitario * cantidad);
  return { valorUnitario, importe, iva: r6(importe * tasa) };
}

export function calcularFactura(e: EntradaMotor): ResultadoMotor {
  const avisos: Aviso[] = [];
  const bloquear = (regla: string, texto: string, renglon?: number) => avisos.push({ regla, nivel: "bloqueo", texto, renglon });
  const avisar = (regla: string, texto: string, renglon?: number) => avisos.push({ regla, nivel: "aviso", texto, renglon });
  const informar = (regla: string, texto: string, renglon?: number) => avisos.push({ regla, nivel: "info", texto, renglon });

  const ventaPublico = e.receptor === null;
  const receptor = e.receptor ?? {
    rfc: RFC_PUBLICO_GENERAL,
    nombre: "PUBLICO EN GENERAL",
    regimen: "616",
    codigoPostal: e.consultorio.codigoPostal,
    persona: "FISICA" as const,
  };
  const empresa = receptor.persona === "MORAL" && !ventaPublico;
  const resico = e.emisor.regimen === "626";

  // ── Emisor ──
  if (!e.emisor.sellosVencen) bloquear("general", "Sube tus sellos digitales en tu alta para poder timbrar.");
  else if (e.emisor.sellosVencen <= e.ahora) {
    bloquear("general", "Tus sellos digitales vencieron. Tramita unos nuevos en el SAT y súbelos en tus datos fiscales.");
  }

  if (e.renglones.length === 0) bloquear("general", "Agrega al menos un concepto.");

  // ── Renglones: IVA por concepto y por consultorio, unidad y clave ──
  let estimuloAplicado = false;
  const renglones: RenglonCalculado[] = e.renglones.map((r, i) => {
    const unidad = r.unidad ?? (r.tipo === "SERVICIO" ? "E48" : "H87");
    const tratamiento = ivaEnConsultorio(r.iva, e.consultorio, r.claveConEstimulo !== false);
    if (!tratamiento) bloquear("general", `«${r.descripcion}» va dentro del precio del servicio; no se factura aparte.`, i);
    if (!r.claveSat) bloquear("unidad-producto", `«${r.descripcion}» no tiene clave del SAT. Pónsela en tu catálogo.`, i);
    else if (r.claveConEstimulo === null) bloquear("general", `La clave ${r.claveSat} de «${r.descripcion}» no está en el catálogo del SAT.`, i);
    if (!(r.cantidad > 0)) bloquear("general", `La cantidad de «${r.descripcion}» debe ser mayor que cero.`, i);
    if (!(r.precio > 0)) bloquear("general", `Pon el precio de «${r.descripcion}».`, i);
    if (r.porVerificar) informar("por-verificar", r.porVerificar, i);
    if (tratamiento === "TASA_8") estimuloAplicado = true;
    if (r.iva === "TASA_16" && r.claveConEstimulo === false && e.consultorio.avisoFronterizo && e.consultorio.zona !== "GENERAL") {
      informar("estimulo-fronterizo", `La clave ${r.claveSat} no tiene estímulo fronterizo según el SAT: «${r.descripcion}» va al 16%.`, i);
    }

    const tasa = tratamiento ? TASA[tratamiento] : 0;
    const base =
      r.cantidad > 0 && r.precio > 0 ? calcularBase(r.precio, r.cantidad, tasa, r.precioConIva) : { valorUnitario: 0, importe: 0, iva: 0 };

    // Retenciones cuando paga una empresa (reglas 6, 7 y 14). Solo los servicios son honorarios;
    // en RESICO, el 1.25% de ISR va sobre todo lo cobrado sin IVA.
    let tasaIsrRetenido = 0;
    let tasaIvaRetenido = 0;
    if (empresa) {
      if (resico) tasaIsrRetenido = 0.0125;
      else if (r.tipo === "SERVICIO") tasaIsrRetenido = 0.1;
      if (r.tipo === "SERVICIO" && (tratamiento === "TASA_16" || tratamiento === "TASA_8")) {
        tasaIvaRetenido = r6((TASA[tratamiento] * 2) / 3); // dos terceras partes del IVA: 0.106667 o 0.053333
      }
    }
    return {
      ...r,
      unidad,
      tratamiento,
      valorUnitario: base.valorUnitario,
      importe: base.importe,
      ivaImporte: base.iva,
      tasaIsrRetenido,
      isrRetenido: r6(base.importe * tasaIsrRetenido),
      tasaIvaRetenido,
      ivaRetenido: r6(base.importe * tasaIvaRetenido),
    };
  });

  if (estimuloAplicado) informar("estimulo-fronterizo", "Este consultorio tiene el estímulo fronterizo: lo que va al 16% se factura al 8%.");
  const tipos = new Set(renglones.map((r) => r.tipo));
  if (tipos.has("SERVICIO") && tipos.has("PRODUCTO")) {
    informar("factura-mixta", "El servicio y los productos van en renglones separados, cada uno con su clave, unidad e IVA.");
  }
  const tratamientos = new Set(renglones.map((r) => r.tratamiento));
  if (e.emisor.tituloMedico && tratamientos.has("EXENTO") && tratamientos.has("TASA_0")) {
    informar("medico-vende-medicinas", "La consulta va exenta y la medicina vendida aparte a tasa 0%, cada una en su renglón.");
  }

  // ── Pago (reglas 3 y 4) ──
  let metodoPago: "PUE" | "PPD" = "PUE";
  let formaPago = e.pago.forma ?? "";
  if (e.pago.pendiente) {
    if (ventaPublico) bloquear("pago-transferencia-tarjeta", "Una venta sin factura se registra cuando te pagan.");
    metodoPago = "PPD";
    formaPago = "99";
    informar(
      "pago-transferencia-tarjeta",
      "Queda como pago pendiente. Cuando te pague, haz el complemento de pago a más tardar el día 5 del mes siguiente.",
    );
  } else if (!e.pago.forma) {
    bloquear("general", "Elige cómo te pagó.");
  }

  // ── Uso de la factura (reglas 2, 5 y 17) ──
  const usoCfdi = ventaPublico ? "S01" : (e.usoCfdi ?? "");
  if (!ventaPublico) {
    const uso = e.usos.find((u) => u.clave === usoCfdi);
    if (!uso) bloquear("deduccion", "Elige para qué usará la factura.");
    else if (!uso.regimenes.includes(receptor.regimen) || !(receptor.persona === "FISICA" ? uso.fisica : uso.moral)) {
      bloquear(
        receptor.regimen === "626" && USOS_DEDUCCION.includes(usoCfdi) ? "paciente-resico" : "deduccion",
        receptor.regimen === "626" && USOS_DEDUCCION.includes(usoCfdi)
          ? "Tu paciente está en RESICO: en ese régimen no se aplican deducciones personales. Elige otro uso."
          : "Ese uso de la factura no es compatible con el régimen de tu paciente.",
      );
    }
    if (receptor.regimen === "626" && receptor.persona === "FISICA" && !USOS_DEDUCCION.includes(usoCfdi)) {
      informar("paciente-resico", "Tu paciente está en RESICO: sus ingresos de RESICO no se reducen con deducciones personales.");
    }
    if (USOS_DEDUCCION.includes(usoCfdi)) {
      if (e.pago.forma === "01" && !e.pago.pendiente) {
        avisar("pago-efectivo", "Pagada en efectivo, por regla general tu paciente no podrá deducirla. Con tarjeta o transferencia sí.");
      }
      if (["psicologia", "nutricion"].includes(e.emisor.profesion)) {
        avisar("deduccion", "Para que sea deducible, la consulta debe darla alguien con título profesional registrado (cédula).");
      }
      renglones.forEach((r, i) => {
        if (r.tipo === "PRODUCTO" && /lente/i.test(r.descripcion)) {
          avisar(
            "lentes-graduados",
            "En la descripción pon las características de los lentes graduados. El tope deducible es de $2,500 por persona al año.",
            i,
          );
        }
      });
    }
    if (usoCfdi === "D02") {
      avisar(
        "discapacidad-d02",
        "Para deducir como gasto por incapacidad o discapacidad, tu paciente necesita el certificado de una institución pública.",
      );
    }
  }

  // ── Empresa como cliente (reglas 6, 7 y 14) ──
  if (empresa && renglones.some((r) => r.isrRetenido > 0 || r.ivaRetenido > 0)) {
    informar(
      resico ? "retencion-626" : renglones.some((r) => r.tratamiento === "EXENTO") ? "retencion-medico-empresa" : "retencion-612",
      resico
        ? "Le facturas a una empresa: te retiene 1.25% de ISR" +
            (renglones.some((r) => r.ivaRetenido > 0) ? " y dos terceras partes del IVA del servicio." : ".")
        : "Le facturas a una empresa: te retiene 10% de ISR de tus honorarios" +
            (renglones.some((r) => r.ivaRetenido > 0) ? " y dos terceras partes del IVA." : "."),
    );
  }
  if (ventaPublico) informar("factura-global", "Sin factura a nombre del paciente: la venta se junta en tu factura global.");

  const subtotal = r2(renglones.reduce((s, r) => s + r.importe, 0));
  // Como en el resumen del CFDI: los traslados se suman y redondean por tasa y luego se juntan;
  // las retenciones, por impuesto.
  const iva = sumaPorTasa(renglones.map((r) => [r.tratamiento ? TASA[r.tratamiento] : 0, r.ivaImporte]));
  const isrRetenido = r2(renglones.reduce((s, r) => s + r.isrRetenido, 0));
  const ivaRetenido = r2(renglones.reduce((s, r) => s + r.ivaRetenido, 0));
  const total = r2(subtotal + iva - isrRetenido - ivaRetenido);
  if (renglones.length && !(total > 0)) bloquear("general", "El total debe ser mayor que cero.");

  return {
    renglones,
    subtotal,
    iva,
    isrRetenido,
    ivaRetenido,
    total,
    metodoPago,
    formaPago,
    usoCfdi,
    receptor,
    ventaPublico,
    avisos,
    puedeTimbrar: !avisos.some((a) => a.nivel === "bloqueo"),
  };
}

export function esFormaBancarizada(forma: string): boolean {
  return BANCARIZADAS.includes(forma as FormaDePago);
}
