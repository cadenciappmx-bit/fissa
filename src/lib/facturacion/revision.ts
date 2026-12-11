import catalogos from "../../../data/sat/catalogos.json";
import { buscarCodigoPostal } from "../sat/codigos-postales";
import { buscarClave, UNIDADES } from "../sat/claves";
import { validarRfc } from "../sat/rfc";
import { totalesDelCfdi, type CfdiEntrada } from "./cfdi";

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
 * Revisiones que hace un servicio de timbrado real antes de mandar al SAT. El simulador las aplica
 * para que los errores aparezcan desde ya y no hasta conectar FacturAPI.
 */
export function revisarComprobante(c: CfdiEntrada): void {
  const rfc = validarRfc(c.customer.tax_id);
  if (!rfc.valido) throw new ErrorTimbrado("receptor-rfc", `El RFC del receptor no es válido: ${rfc.error}`);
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
}

