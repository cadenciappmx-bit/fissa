// Arma el comprobante que se manda a timbrar, en el formato de FacturAPI (así el bloque 11 no cambia nada).
// Exento y tasa 0% son distintos en el XML (regla «exento-vs-tasa-0»): exento va con factor «Exento» y
// sin tasa ni importe; tasa 0% va con factor «Tasa», tasa 0 e importe 0.
import { r2, sumaPorTasa, type ResultadoMotor } from "../fiscal/motor";
import { TASA } from "../fiscal/iva";

export type ImpuestoCfdi =
  | { type: "IVA"; factor: "Tasa"; rate: number; withholding?: false }
  | { type: "IVA"; factor: "Exento"; withholding?: false }
  | { type: "ISR" | "IVA"; factor: "Tasa"; rate: number; withholding: true };

export type CfdiEntrada = {
  type: "I";
  customer: { legal_name: string; tax_id: string; tax_system: string; email?: string; address: { zip: string } };
  items: {
    quantity: number;
    product: {
      description: string;
      product_key: string;
      unit_key: string;
      price: number; // valor unitario sin IVA, 6 decimales
      tax_included: false;
      taxability: "02";
      taxes: ImpuestoCfdi[];
    };
  }[];
  use: string;
  payment_form: string;
  payment_method: "PUE" | "PPD";
  series?: string;
  folio_number?: number;
  currency: "MXN";
};

export function construirCfdi(r: ResultadoMotor, opciones: { serie: string; folio: number; email?: string | null }): CfdiEntrada {
  return {
    type: "I",
    customer: {
      legal_name: r.receptor.nombre,
      tax_id: r.receptor.rfc,
      tax_system: r.receptor.regimen,
      ...(opciones.email ? { email: opciones.email } : {}),
      address: { zip: r.receptor.codigoPostal },
    },
    items: r.renglones.map((x) => {
      const taxes: ImpuestoCfdi[] = [
        x.tratamiento === "EXENTO"
          ? { type: "IVA", factor: "Exento" }
          : { type: "IVA", factor: "Tasa", rate: TASA[x.tratamiento ?? "TASA_16"] },
      ];
      if (x.tasaIsrRetenido > 0) taxes.push({ type: "ISR", factor: "Tasa", rate: x.tasaIsrRetenido, withholding: true });
      if (x.tasaIvaRetenido > 0) taxes.push({ type: "IVA", factor: "Tasa", rate: x.tasaIvaRetenido, withholding: true });
      return {
        quantity: x.cantidad,
        product: {
          description: x.descripcion,
          product_key: x.claveSat ?? "",
          unit_key: x.unidad,
          price: x.valorUnitario,
          tax_included: false,
          taxability: "02",
          taxes,
        },
      };
    }),
    use: r.usoCfdi,
    payment_form: r.formaPago,
    payment_method: r.metodoPago,
    series: opciones.serie,
    folio_number: opciones.folio,
    currency: "MXN",
  };
}

/** Totales como los calcularía el servicio de timbrado a partir del comprobante (para comprobar el motor). */
export function totalesDelCfdi(c: CfdiEntrada) {
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  let subtotal = 0;
  const trasladados: [number, number][] = [];
  const isr: [number, number][] = [];
  const ivaRet: [number, number][] = [];
  for (const item of c.items) {
    const importe = r6(item.quantity * item.product.price);
    subtotal += importe;
    for (const t of item.product.taxes) {
      if (t.factor === "Exento") continue;
      const monto = r6(importe * t.rate);
      if (!t.withholding) trasladados.push([t.rate, monto]);
      else (t.type === "ISR" ? isr : ivaRet).push([t.rate, monto]);
    }
  }
  const sub = r2(subtotal);
  const tras = sumaPorTasa(trasladados);
  const ret = r2(sumaPorTasa(isr) + sumaPorTasa(ivaRet));
  return { subtotal: sub, trasladados: tras, retenidos: ret, total: r2(sub + tras - ret) };
}
