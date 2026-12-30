// Factura de compra CFDI 4.0 de ingreso → datos para identificar los artículos. Se lee con el lector
// seguro; los impuestos, estímulos, retenciones y cargos del proveedor se ignoran a propósito: el IVA
// de la venta nunca se hereda de la compra.
import { validarRfc } from "../sat/rfc";
import { ErrorXml, hijos, leerXml, type Nodo } from "./xml-seguro";

export const NS_CFDI = "http://www.sat.gob.mx/cfd/4";
export const NS_TFD = "http://www.sat.gob.mx/TimbreFiscalDigital";
const LIMITE_CONCEPTOS = 1500;
const UUID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i;

export type ConceptoCompra = {
  indice: number;
  claveProdServ: string;
  noIdentificacion: string | null; // SKU del proveedor: no se toma como GTIN
  cantidad: number;
  claveUnidad: string;
  unidad: string | null;
  descripcion: string;
  valorUnitario: number; // costo: nunca se usa como precio de venta
};

export type Compra = {
  uuid: string;
  fecha: Date;
  emisor: { rfc: string; nombre: string | null };
  receptor: { rfc: string; nombre: string | null };
  total: number;
  subtotal: number; // SubTotal − Descuento: lo que cuenta como gasto
  iva: number; // IVA trasladado (impuesto 002) del comprobante
  formaPago: string | null; // c_FormaPago: 01 efectivo, 03 transferencia, 99 por definir…
  metodoPago: string | null; // PUE o PPD
  usoCfdi: string | null; // con qué uso la pidió el profesional (G03, I04, D01…)
  sello: string;
  selloTimbre: string;
  conceptos: ConceptoCompra[];
};

export class ErrorCompra extends Error {
  constructor(
    readonly codigo: "formato" | "version" | "tipo" | "timbre" | "emisor" | "propia" | "receptor-ajeno" | "conceptos" | "integridad",
    mensaje: string,
  ) {
    super(mensaje);
  }
}

function numero(n: Nodo, attr: string): number {
  const v = Number(n.attrs.get(attr));
  return Number.isFinite(v) ? v : NaN;
}

/** Lee y valida una factura de compra para la cuenta con RFC `rfcCuenta`. */
export function leerCompra(xml: string, rfcCuenta: string): Compra {
  let raiz: Nodo;
  try {
    raiz = leerXml(xml);
  } catch (e) {
    throw new ErrorCompra("formato", e instanceof ErrorXml ? `XML inválido: ${e.message}` : "XML inválido.");
  }
  if (raiz.local !== "Comprobante" || raiz.ns !== NS_CFDI) throw new ErrorCompra("formato", "No es un CFDI 4.0.");
  if (raiz.attrs.get("Version") !== "4.0") throw new ErrorCompra("version", "Solo se leen CFDI versión 4.0.");
  if (raiz.attrs.get("TipoDeComprobante") !== "I") throw new ErrorCompra("tipo", "Solo se leen facturas de ingreso (compras).");

  const emisor = hijos(raiz, "Emisor", NS_CFDI)[0];
  const receptor = hijos(raiz, "Receptor", NS_CFDI)[0];
  if (!emisor || !receptor) throw new ErrorCompra("formato", "Faltan el emisor o el receptor.");
  const rfcEmisor = validarRfc(emisor.attrs.get("Rfc") ?? "");
  if (!rfcEmisor.valido) throw new ErrorCompra("emisor", "El RFC del proveedor no es válido.");
  const rfcReceptor = (receptor.attrs.get("Rfc") ?? "").toUpperCase().trim();
  if (rfcEmisor.rfc === rfcCuenta.toUpperCase().trim() && rfcReceptor !== rfcEmisor.rfc) {
    throw new ErrorCompra("propia", "Esta factura la emitiste tú a un paciente: va en Mis facturas, no en tus compras ni gastos.");
  }
  if (rfcReceptor !== rfcCuenta.toUpperCase().trim()) {
    throw new ErrorCompra("receptor-ajeno", "Esta compra está a nombre de otro RFC: solo se aceptan compras a tu nombre.");
  }

  const timbre = hijos(raiz, "Complemento", NS_CFDI).flatMap((c) => hijos(c, "TimbreFiscalDigital", NS_TFD))[0];
  const uuid = timbre?.attrs.get("UUID") ?? "";
  if (!timbre || !UUID.test(uuid)) throw new ErrorCompra("timbre", "La factura no está timbrada (no trae folio fiscal).");
  const sello = raiz.attrs.get("Sello") ?? "";
  const selloTimbre = timbre.attrs.get("SelloCFD") ?? "";
  if (!sello || sello !== selloTimbre) throw new ErrorCompra("integridad", "El sello de la factura no coincide con su timbre: puede estar alterada.");
  const fecha = new Date(`${raiz.attrs.get("Fecha") ?? ""}-06:00`);
  if (isNaN(fecha.getTime())) throw new ErrorCompra("formato", "La fecha de la factura no es válida.");
  const total = numero(raiz, "Total");
  if (!(total >= 0)) throw new ErrorCompra("formato", "El total no es válido.");

  const descuento = numero(raiz, "Descuento") || 0;
  const subtotal = Math.round(((numero(raiz, "SubTotal") || 0) - descuento) * 100) / 100;
  const iva =
    Math.round(
      hijos(raiz, "Impuestos", NS_CFDI)
        .flatMap((i) => hijos(i, "Traslados", NS_CFDI))
        .flatMap((t) => hijos(t, "Traslado", NS_CFDI))
        .filter((t) => t.attrs.get("Impuesto") === "002")
        .reduce((suma, t) => suma + (numero(t, "Importe") || 0), 0) * 100,
    ) / 100;

  const lista = hijos(raiz, "Conceptos", NS_CFDI).flatMap((c) => hijos(c, "Concepto", NS_CFDI));
  if (!lista.length || lista.length > LIMITE_CONCEPTOS) throw new ErrorCompra("conceptos", `La factura debe traer de 1 a ${LIMITE_CONCEPTOS} conceptos.`);
  const conceptos = lista.map((c, indice): ConceptoCompra => {
    const descripcion = (c.attrs.get("Descripcion") ?? "").replace(/\s+/g, " ").trim();
    const clave = (c.attrs.get("ClaveProdServ") ?? "").trim();
    const unidad = (c.attrs.get("ClaveUnidad") ?? "").trim();
    const cantidad = numero(c, "Cantidad");
    if (!descripcion || descripcion.length > 1000 || !/^\d{8}$/.test(clave) || !unidad || !(cantidad > 0)) {
      throw new ErrorCompra("conceptos", `El concepto ${indice + 1} está incompleto.`);
    }
    return {
      indice,
      claveProdServ: clave,
      noIdentificacion: c.attrs.get("NoIdentificacion")?.trim() || null,
      cantidad,
      claveUnidad: unidad,
      unidad: c.attrs.get("Unidad")?.trim() || null,
      descripcion,
      valorUnitario: numero(c, "ValorUnitario") || 0,
    };
  });

  return {
    uuid: uuid.toUpperCase(),
    fecha,
    emisor: { rfc: rfcEmisor.rfc, nombre: emisor.attrs.get("Nombre") ?? null },
    receptor: { rfc: rfcReceptor, nombre: receptor.attrs.get("Nombre") ?? null },
    total,
    subtotal,
    iva,
    formaPago: raiz.attrs.get("FormaPago")?.trim() || null,
    metodoPago: raiz.attrs.get("MetodoPago")?.trim() || null,
    usoCfdi: receptor.attrs.get("UsoCFDI")?.trim() || null,
    sello,
    selloTimbre,
    conceptos,
  };
}

// ───────── Verificación de vigencia e integridad ─────────

export type ResultadoVerificacion = "VERIFICADA" | "NO_DISPONIBLE" | "RECHAZADA";
export type Verificador = { nombre: string; verificar(c: Compra): Promise<ResultadoVerificacion> };

/**
 * Sin un servicio de consulta del SAT conectado, la compra no se puede verificar: sirve solo para
 * borradores. El simulador de desarrollo da por vigente cualquier compra cuyo folio no empiece con ceros.
 */
export const verificadorNoDisponible: Verificador = { nombre: "no-disponible", verificar: async () => "NO_DISPONIBLE" };
export const verificadorSimulado: Verificador = {
  nombre: "simulador",
  verificar: async (c) => (c.uuid.startsWith("00000000") ? "RECHAZADA" : "VERIFICADA"),
};

export function verificadorConfigurado(): Verificador {
  return process.env.VERIFICACION_CFDI === "simulador" ? verificadorSimulado : verificadorNoDisponible;
}
