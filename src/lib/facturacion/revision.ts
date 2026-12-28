import catalogos from "../../../data/sat/catalogos.json";
import { buscarCodigoPostal } from "../sat/codigos-postales";
import { buscarClave, UNIDADES } from "../sat/claves";
import { validarRfc } from "../sat/rfc";
import { totalesDelCfdi, type CfdiEntrada, type CfdiPago } from "./cfdi";

/** Rechazo del servicio de timbrado. `mensaje` ya está en palabras del usuario. */
export class ErrorTimbrado extends Error {
  constructor(
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/**
 * RFC de prueba que publica el SAT, con el nombre que tienen registrado. El SAT rechaza un CFDI cuyo
 * nombre del receptor no corresponde al de su RFC (CFDI40145); Fissa no puede consultar el padrón,
 * así que el simulador lo revisa solo con estos RFC de prueba. Con FacturAPI lo dice el SAT.
 */
export const PADRON_DE_PRUEBA: Record<string, string> = {
  CACX7605101P8: "XOCHILT CASAS CHAVEZ",
  MISC491214B86: "CECILIA MIRANDA SANCHEZ",
  EKU9003173C9: "ESCUELA KEMPER URGATE",
};

const nombreSat = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9Ñ& ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Revisiones que hace un servicio de timbrado real antes de mandar al SAT. El simulador las aplica
 * para que los errores aparezcan desde ya y no hasta conectar FacturAPI.
 */
export function revisarComprobante(c: CfdiEntrada): void {
  const rfc = validarRfc(c.customer.tax_id);
  if (!rfc.valido) throw new ErrorTimbrado("receptor-rfc", `El RFC del receptor no es válido: ${rfc.error}`);
  const registrado = PADRON_DE_PRUEBA[rfc.rfc];
  if (registrado && nombreSat(c.customer.legal_name) !== registrado) {
    throw new ErrorTimbrado(
      "receptor-nombre",
      `El nombre del receptor no coincide con el que tiene el SAT para el RFC ${rfc.rfc}. Escríbelo como aparece en su constancia de situación fiscal, sin «S.A. de C.V.» ni abreviaturas.`,
    );
  }
  const regimen = catalogos.regimenes.find((r) => r.clave === c.customer.tax_system);
  if (!regimen) throw new ErrorTimbrado("receptor-regimen", "El régimen fiscal del receptor no existe en el catálogo del SAT.");
  if (!buscarCodigoPostal(c.customer.address.zip)) {
    throw new ErrorTimbrado("receptor-cp", "El código postal del receptor no está en el catálogo del SAT.");
  }
  const uso = catalogos.usosCfdi.find((u) => u.clave === c.use);
  if (!uso || !uso.regimenes.includes(c.customer.tax_system)) {
    throw new ErrorTimbrado("uso", "El uso de la factura no es compatible con el régimen del receptor.");
  }
  if (c.payment_method === "PPD" ? c.payment_form !== "99" : !catalogos.formasPago.some((f) => f.clave === c.payment_form && f.clave !== "99")) {
    throw new ErrorTimbrado("forma-pago", "La forma de pago no corresponde al método de pago.");
  }
  if (c.items.length === 0) throw new ErrorTimbrado("conceptos", "La factura no tiene conceptos.");
  for (const item of c.items) {
    if (!buscarClave(item.product.product_key)) {
      throw new ErrorTimbrado("clave", `La clave ${item.product.product_key} no existe en el catálogo del SAT.`);
    }
    if (!UNIDADES[item.product.unit_key]) throw new ErrorTimbrado("unidad", `La unidad ${item.product.unit_key} no existe en el catálogo del SAT.`);
    if (!(item.quantity > 0) || !(item.product.price > 0)) throw new ErrorTimbrado("importe", "Cantidad y precio deben ser mayores que cero.");
  }
  if (totalesDelCfdi(c).total <= 0) throw new ErrorTimbrado("total", "El total debe ser mayor que cero.");
  if (c.global) {
    if (c.customer.tax_id !== "XAXX010101000" || c.customer.tax_system !== "616" || c.use !== "S01") {
      throw new ErrorTimbrado("global", "La factura global va a público en general (XAXX010101000, régimen 616, uso S01).");
    }
    if (c.payment_method !== "PUE") throw new ErrorTimbrado("global", "La factura global va en una sola exhibición (PUE).");
    if (c.items.some((i) => i.product.product_key !== "01010101" || i.product.unit_key !== "ACT" || !i.product.sku)) {
      throw new ErrorTimbrado("global", "En la factura global cada venta va con la clave 01010101, la unidad ACT y su número de ticket.");
    }
  } else if (c.customer.tax_id === "XAXX010101000" && c.customer.legal_name === "PUBLICO EN GENERAL") {
    throw new ErrorTimbrado("global", "A público en general se factura con la factura global.");
  }
  for (const r of c.related_documents ?? []) {
    if (!/^0[1-7]$/.test(r.relationship) || r.documents.some((u) => !/^[0-9A-F-]{36}$/i.test(u))) {
      throw new ErrorTimbrado("relacion", "La relación con otra factura no es válida.");
    }
  }
}

/** Revisiones del complemento de pago. */
export function revisarPago(c: CfdiPago): void {
  const rfc = validarRfc(c.customer.tax_id);
  if (!rfc.valido) throw new ErrorTimbrado("receptor-rfc", `El RFC del receptor no es válido: ${rfc.error}`);
  const pagos = c.complements.flatMap((x) => x.data);
  if (pagos.length === 0) throw new ErrorTimbrado("pago", "El complemento no tiene pagos.");
  for (const p of pagos) {
    if (p.payment_form === "99" || !catalogos.formasPago.some((f) => f.clave === p.payment_form)) {
      throw new ErrorTimbrado("forma-pago", "Elige cómo te pagó (efectivo, transferencia, tarjeta…).");
    }
    for (const d of p.related_documents) {
      if (!(d.amount > 0)) throw new ErrorTimbrado("pago", "El monto del pago debe ser mayor que cero.");
      if (d.amount - d.last_balance > 0.005) throw new ErrorTimbrado("pago", "El pago es mayor que lo que falta por pagar.");
      if (!(d.installment >= 1)) throw new ErrorTimbrado("pago", "El número de parcialidad no es válido.");
    }
  }
}

