// Estimado de cuánto apartar para impuestos: ISR (612 o RESICO) e IVA del mes, con lo que se cobró.
// Las personas físicas pagan ISR e IVA sobre lo efectivamente cobrado (flujo de efectivo), no sobre lo facturado.
// Es un estimado para apartar: la declaración la confirma el contador o el SAT.
import tablas from "../../../data/fiscal/isr.json";

export type Regimen = "612" | "626";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Lo que pasó en un mes, ya en base de flujo de efectivo. */
export type MesFiscal = {
  ingresos: number; // cobrado, sin IVA
  gastos: number; // gastos con factura, sin IVA
  isrRetenido: number; // lo que retuvieron empresas al pagar
};

// ───────── RESICO (626) ─────────

/** Tasa del RESICO para los ingresos cobrados del mes: se aplica a todo el ingreso, no por tramos. */
export function tasaResico(ingresos: number): number {
  if (ingresos <= 0) return 0;
  const renglon = tablas.resico_mensual.renglones.find((r) => ingresos <= r.hasta) ?? tablas.resico_mensual.renglones.at(-1)!;
  return Math.round(renglon.tasa * 100) / 10_000;
}

export type IsrResico = { regimen: "626"; tasa: number; causado: number; retenido: number; aPagar: number; sobreLimite: boolean };

export function isrResico(mes: MesFiscal, ingresosDelAnio: number): IsrResico {
  const tasa = tasaResico(mes.ingresos);
  const causado = r2(mes.ingresos * tasa);
  return {
    regimen: "626",
    tasa,
    causado,
    retenido: r2(mes.isrRetenido),
    aPagar: r2(Math.max(0, causado - mes.isrRetenido)),
    sobreLimite: ingresosDelAnio > tablas.resico_mensual.limite_anual,
  };
}

// ───────── Actividad profesional (612): pago provisional acumulado ─────────

/** ISR con la tarifa del art. 96 acumulada a `meses` meses (límites y cuotas por el número de meses, art. 106). */
export function isrTarifa(base: number, meses: number): number {
  if (base <= 0) return 0;
  const renglones = tablas.tarifa_mensual_612.renglones;
  let elegido = renglones[0];
  for (const r of renglones) if (base >= r.limite_inferior * meses) elegido = r;
  const excedente = base - elegido.limite_inferior * meses;
  return r2(elegido.cuota_fija * meses + (excedente * elegido.porcentaje) / 100);
}

export type Isr612 = {
  regimen: "612";
  ingresosAcumulados: number;
  gastosAcumulados: number;
  base: number;
  causado: number; // ISR del año hasta este mes
  retenidoAcumulado: number;
  pagosAnteriores: number; // los estimados de los meses anteriores (se supone que se pagaron)
  aPagar: number;
};

/**
 * Pagos provisionales del año: cada mes se calcula con lo acumulado desde enero (ingresos menos gastos),
 * se le restan las retenciones del año y los pagos de los meses anteriores.
 * `meses` va de enero al mes que se calcula.
 */
export function pagosProvisionales612(meses: MesFiscal[]): Isr612[] {
  const resultado: Isr612[] = [];
  let ingresos = 0;
  let gastos = 0;
  let retenido = 0;
  let pagados = 0;
  meses.forEach((m, i) => {
    ingresos += m.ingresos;
    gastos += m.gastos;
    retenido += m.isrRetenido;
    const base = r2(Math.max(0, ingresos - gastos));
    const causado = isrTarifa(base, i + 1);
    const aPagar = r2(Math.max(0, causado - retenido - pagados));
    resultado.push({
      regimen: "612",
      ingresosAcumulados: r2(ingresos),
      gastosAcumulados: r2(gastos),
      base,
      causado,
      retenidoAcumulado: r2(retenido),
      pagosAnteriores: r2(pagados),
      aPagar,
    });
    pagados += aPagar;
  });
  return resultado;
}

// ───────── IVA del mes ─────────

export type BasesIva = {
  gravado: number; // cobrado a 16%, 8% o 0%: da derecho a acreditar
  exento: number; // cobrado exento: el IVA de los gastos que le corresponde no se recupera
  ivaCobrado: number;
  ivaRetenido: number;
  ivaGastos: number;
};

export type Iva = {
  proporcion: number; // parte de los gastos que se puede acreditar (0 a 1)
  acreditable: number;
  aPagar: number;
  aFavor: number;
  todoExento: boolean;
};

/**
 * IVA a cargo = cobrado − acreditable − retenido. Si hay actos exentos, el IVA de los gastos solo se acredita en
 * la proporción de lo cobrado con IVA (LIVA art. 5-B: proporción del mes, aquí sin distinguir gastos identificados).
 */
export function estimarIva(b: BasesIva): Iva {
  const total = b.gravado + b.exento;
  const proporcion = total > 0 ? b.gravado / total : 1;
  const acreditable = r2(b.ivaGastos * proporcion);
  const saldo = r2(b.ivaCobrado - acreditable - b.ivaRetenido);
  return {
    proporcion: Math.round(proporcion * 10000) / 10000,
    acreditable,
    aPagar: Math.max(0, saldo),
    aFavor: Math.max(0, -saldo),
    todoExento: total > 0 && b.gravado === 0,
  };
}

/** Día límite para declarar el mes: el 17 del mes siguiente (si es inhábil, el siguiente día hábil). */
export function fechaLimite(anio: number, mes: number): { anio: number; mes: number; dia: number } {
  return mes === 12 ? { anio: anio + 1, mes: 1, dia: 17 } : { anio, mes: mes + 1, dia: 17 };
}

export const FUENTES_ISR = {
  tarifa: tablas.tarifa_mensual_612.fuente,
  resico: tablas.resico_mensual.fuente,
  revisado: tablas.revisado,
  porVerificar: tablas.por_verificar,
};
