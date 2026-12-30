// Mis gastos: de qué es cada factura de compra y si cuenta para el ISR y el IVA del Resumen.
// Es un estimado para apartar: no sustituye a un contador. Reglas (personas físicas):
// - Lo pagado en efectivo de más de $2,000 no se deduce (LISR art. 27 fr. III), y la gasolina pagada en
//   efectivo no se deduce por ningún monto. Sin deducción de ISR tampoco se acredita su IVA (LIVA art. 5 fr. II).
// - Una factura pedida con uso de deducción personal (D01–D10) o «sin efectos fiscales» (S01, CP01) no es del consultorio.
// - A crédito (PPD) cuenta hasta que se paga (flujo de efectivo): se marca «Ya la pagué».
// - Una inversión (usos I01–I08: equipo, cómputo, mobiliario…) se deduce en partes cada año: aquí cuenta su IVA,
//   pero no su ISR (eso lo calcula tu contador con el porcentaje que toque).
import type { ConceptoCompra } from "@/lib/compras/cfdi-compra";

export const CATEGORIAS = {
  renta: "Renta del consultorio",
  servicios: "Luz, agua y gas",
  telefono: "Teléfono e internet",
  gasolina: "Gasolina",
  material: "Material y equipo médico",
  productos: "Productos y medicamentos",
  computo: "Cómputo y oficina",
  profesionales: "Contador y otros servicios",
  otros: "Otros gastos",
} as const;
export type Categoria = keyof typeof CATEGORIAS;

/** Por la clave del SAT del concepto de mayor importe. */
export function categoriaPorClave(clave: string): Categoria {
  if (clave.startsWith("801315")) return "renta"; // arrendamiento de inmuebles
  if (clave.startsWith("831015") || clave.startsWith("831018") || clave.startsWith("831016") || clave.startsWith("151115")) return "servicios"; // agua, luz, gas
  if (clave.startsWith("8311") || clave.startsWith("811121") || clave.startsWith("811125")) return "telefono"; // telecomunicaciones e internet
  if (clave.startsWith("151015")) return "gasolina"; // combustibles
  if (clave.startsWith("42")) return "material"; // equipo y suministros médicos
  if (clave.startsWith("51") || clave.startsWith("53") || clave.startsWith("50")) return "productos";
  if (clave.startsWith("43") || clave.startsWith("44") || clave.startsWith("14") || clave.startsWith("56")) return "computo";
  if (/^8[0-6]/.test(clave)) return "profesionales";
  return "otros";
}

export function categoriaDeConceptos(conceptos: ConceptoCompra[]): Categoria {
  const mayor = [...conceptos].sort((a, b) => b.cantidad * b.valorUnitario - a.cantidad * a.valorUnitario)[0];
  return mayor ? categoriaPorClave(mayor.claveProdServ) : "otros";
}

export type GastoParaRevisar = {
  total: number;
  fecha: Date;
  formaPago: string | null;
  metodoPago: string | null;
  usoCfdi: string | null;
  categoria: string | null;
  pagada: Date | null;
  excluida: boolean;
};

export type EstadoGasto = {
  isr: boolean; // su subtotal cuenta como gasto del mes
  iva: boolean; // su IVA se resta del IVA cobrado
  cuando: Date | null; // mes en que cuenta (null: todavía no)
  tono: "verde" | "ambar" | "gris";
  texto: string; // etiqueta corta
  motivo: string | null; // por qué, en palabras
};

export const TOPE_EFECTIVO = 2000;

export function estadoGasto(g: GastoParaRevisar): EstadoGasto {
  const no = (texto: string, motivo: string, tono: EstadoGasto["tono"] = "gris"): EstadoGasto => ({ isr: false, iva: false, cuando: null, tono, texto, motivo });
  if (g.excluida) return no("No es del consultorio", "Marcaste que este gasto no es del consultorio: no se suma.");
  const uso = g.usoCfdi ?? "";
  if (/^D(0[1-9]|10)$/.test(uso)) {
    return no("Deducción personal", "La pediste con un uso de deducción personal: cuenta en tu declaración anual, no como gasto del consultorio. Si sí era del consultorio, pide que la rehagan con uso G03.", "ambar");
  }
  if (uso === "S01" || uso === "CP01") return no("Sin efectos fiscales", "La pediste «sin efectos fiscales»: no se puede deducir. Si era del consultorio, pide que la rehagan con uso G03.", "ambar");
  if (g.formaPago === "01" && g.categoria === "gasolina") return no("No deducible", "La gasolina pagada en efectivo no se deduce. Págala con tarjeta o transferencia.", "ambar");
  if (g.formaPago === "01" && g.total > TOPE_EFECTIVO) {
    return no("No deducible", `Se pagó en efectivo y pasa de $${TOPE_EFECTIVO.toLocaleString("es-MX")}: no se deduce ni se resta su IVA. Págalo con tarjeta o transferencia.`, "ambar");
  }
  if (g.metodoPago === "PPD" && !g.pagada) {
    return { isr: false, iva: false, cuando: null, tono: "ambar", texto: "A crédito", motivo: "Es a crédito: cuenta hasta que la pagues. Cuando la pagues, márcala como pagada." };
  }
  const cuando = g.metodoPago === "PPD" && g.pagada ? g.pagada : g.fecha;
  if (/^I0[1-8]$/.test(uso)) {
    return { isr: false, iva: true, cuando, tono: "verde", texto: "Inversión", motivo: "Es una inversión (equipo, cómputo, mobiliario…): su IVA se resta completo, pero su ISR se deduce en partes cada año. Eso lo calcula tu contador." };
  }
  return { isr: true, iva: true, cuando, tono: "verde", texto: "Deducible", motivo: null };
}
