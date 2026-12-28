// Arma el comprobante que se manda a timbrar, en el formato de FacturAPI (así el bloque 11 no cambia nada).
// Exento y tasa 0% son distintos en el XML (regla «exento-vs-tasa-0»): exento va con factor «Exento» y
// sin tasa ni importe; tasa 0% va con factor «Tasa», tasa 0 e importe 0.
import { r2, sumaPorTasa, type ResultadoMotor } from "../fiscal/motor";
import { TASA } from "../fiscal/iva";
import { fechaCfdi, impuestosDelPago, type DatosComprobante, type DatosPago } from "./xml";

export type ImpuestoCfdi =
  | { type: "IVA"; factor: "Tasa"; rate: number; withholding?: false }
  | { type: "IVA"; factor: "Exento"; rate: 0; withholding?: false } // FacturAPI pide rate aunque el XML de exento no lleve tasa
  | { type: "ISR" | "IVA"; factor: "Tasa"; rate: number; withholding: true };

export type CfdiEntrada = {
  type: "I";
  customer: { legal_name: string; tax_id: string; tax_system: string; email?: string; address: { zip: string } };
  items: {
    quantity: number;
    product: {
      description: string;
      /** NoIdentificacion: en la factura global, el número del ticket. */
      sku?: string;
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
  /** Factura global: periodo que ampara (InformacionGlobal). */
  global?: { periodicity: "day" | "week" | "fortnight" | "month" | "two_months"; months: string; year: number };
  /** Por ejemplo 04 (sustitución) con el folio fiscal de la factura que reemplaza. */
  related_documents?: { relationship: string; documents: string[] }[];
  /** Lugar de expedición: el código postal del consultorio. */
  address?: { zip: string };
};

/** Complemento de pago (CFDI tipo P) en el formato de FacturAPI. */
export type CfdiPago = {
  type: "P";
  customer: CfdiEntrada["customer"];
  complements: {
    type: "pago";
    data: {
      payment_form: string;
      date: string; // AAAA-MM-DD
      related_documents: {
        uuid: string;
        amount: number;
        installment: number;
        last_balance: number;
        taxability: "02";
        taxes: { base: number; type: "IVA" | "ISR"; factor: "Tasa" | "Exento"; rate?: number; withholding?: boolean }[];
      }[];
    }[];
  }[];
  series?: string;
  folio_number?: number;
  address?: { zip: string };
};

export function construirCfdi(
  r: ResultadoMotor,
  opciones: { serie: string; folio: number; email?: string | null; lugarExpedicion?: string },
): CfdiEntrada {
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
          ? { type: "IVA", factor: "Exento", rate: 0 }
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
    ...(opciones.lugarExpedicion ? { address: { zip: opciones.lugarExpedicion } } : {}),
  };
}

/** Totales como los calcularía el servicio de timbrado a partir del comprobante (para comprobar el motor). */
export function totalesDelCfdi(c: CfdiEntrada) {
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  let subtotal = 0;
  const trasladados: [number, number][] = [];
  let isr = 0;
  let ivaRet = 0;
  for (const item of c.items) {
    const importe = r6(item.quantity * item.product.price);
    subtotal += importe;
    for (const t of item.product.taxes) {
      if (t.factor === "Exento") continue;
      const monto = r6(importe * t.rate);
      if (!t.withholding) trasladados.push([t.rate, monto]);
      else if (t.type === "ISR") isr += monto;
      else ivaRet += monto;
    }
  }
  const sub = r2(subtotal);
  const tras = sumaPorTasa(trasladados);
  const ret = r2(r2(isr) + r2(ivaRet)); // retenciones: una por impuesto
  return { subtotal: sub, trasladados: tras, retenidos: ret, total: r2(sub + tras - ret) };
}

const PERIODICIDAD_PROVEEDOR = { "01": "day", "02": "week", "03": "fortnight", "04": "month", "05": "two_months" } as const;

/** Del comprobante ya armado (factura global) al formato del proveedor. */
export function cfdiDesdeComprobante(d: DatosComprobante): CfdiEntrada {
  return {
    type: "I",
    customer: { legal_name: d.receptor.nombre, tax_id: d.receptor.rfc, tax_system: d.receptor.regimen, address: { zip: d.receptor.codigoPostal } },
    items: d.renglones.map((r) => ({
      quantity: r.cantidad,
      product: {
        description: r.descripcion,
        ...(r.noIdentificacion ? { sku: r.noIdentificacion } : {}),
        product_key: r.claveSat,
        unit_key: r.unidad,
        price: r.valorUnitario,
        tax_included: false,
        taxability: "02",
        taxes: [r.tratamiento === "EXENTO" ? { type: "IVA", factor: "Exento", rate: 0 } : { type: "IVA", factor: "Tasa", rate: TASA[r.tratamiento] }],
      },
    })),
    use: d.usoCfdi,
    payment_form: d.formaPago,
    payment_method: d.metodoPago,
    series: d.serie,
    folio_number: d.folio,
    currency: "MXN",
    ...(d.global ? { global: { periodicity: PERIODICIDAD_PROVEEDOR[d.global.periodicidad], months: d.global.meses, year: d.global.anio } } : {}),
    ...(d.relacionados ? { related_documents: [{ relationship: d.relacionados.tipoRelacion, documents: d.relacionados.uuids }] } : {}),
    ...(d.lugarExpedicion ? { address: { zip: d.lugarExpedicion } } : {}),
  };
}

/** Complemento de pago en el formato del proveedor. */
export function cfdiDePago(d: DatosPago): CfdiPago {
  const imp = impuestosDelPago(d.documento);
  return {
    type: "P",
    customer: { legal_name: d.receptor.nombre, tax_id: d.receptor.rfc, tax_system: d.receptor.regimen, address: { zip: d.receptor.codigoPostal } },
    complements: [
      {
        type: "pago",
        data: [
          {
            payment_form: d.formaPago,
            date: fechaCfdi(d.fechaPago).slice(0, 10),
            related_documents: [
              {
                uuid: d.documento.uuid,
                amount: d.documento.pagado,
                installment: d.documento.parcialidad,
                last_balance: d.documento.saldoAnterior,
                taxability: "02",
                taxes: [
                  ...imp.traslados.map((t) =>
                    t.importe === null
                      ? { base: t.base, type: "IVA" as const, factor: "Exento" as const }
                      : { base: t.base, type: "IVA" as const, factor: "Tasa" as const, rate: TASA[t.tratamiento] },
                  ),
                  ...imp.retenciones.map((r) => ({
                    base: r.base,
                    type: r.impuesto === "001" ? ("ISR" as const) : ("IVA" as const),
                    factor: "Tasa" as const,
                    rate: r.tasa,
                    withholding: true,
                  })),
                ],
              },
            ],
          },
        ],
      },
    ],
    series: d.serie,
    folio_number: d.folio,
    ...(d.lugarExpedicion ? { address: { zip: d.lugarExpedicion } } : {}),
  };
}
