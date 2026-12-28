// «Por qué se clasificó así»: el detalle técnico de un artículo en palabras. La pantalla normal muestra
// nombre, presentación, precio y favorito; esto va en un apartado que se abre si se quiere ver.
import { buscarClave, CATALOGO_SAT } from "../sat/claves";
import { UNIDADES_VENTA } from "./identificar";

type ArticuloParaExplicar = {
  conceptoId: string | null;
  claveSat: string | null;
  fuenteClave: string | null;
  unidadVenta: string | null;
  alcance: string | null;
  edicion: string | null;
  version: number;
  decididoEn: Date | null;
  decididoPor: string | null;
  respuestas: unknown;
  evidencia: unknown;
};

const FUENTE: Record<string, string> = {
  XML_PROVEEDOR: "La clave es la de tu proveedor: el SAT permite usarla cuando revendes el producto sin transformarlo.",
  RESPUESTA: "La clave sale de lo que describiste del empaque.",
  GTIN: "El código de barras ya estaba vinculado a esta presentación.",
  REVISION: "La resolvió la revisión fiscal de Fissa.",
  PERFIL: "Es la clave del perfil del catálogo para esta familia.",
};

export function explicarArticulo(a: ArticuloParaExplicar, familia: string | null): string[] {
  const lineas: string[] = [];
  if (familia) lineas.push(`Familia del catálogo: ${familia} (${a.conceptoId}).`);
  if (a.claveSat) lineas.push(`Clave del SAT: ${a.claveSat} · ${buscarClave(a.claveSat)?.descripcion ?? "no está en el catálogo vigente"}.`);
  if (a.fuenteClave && FUENTE[a.fuenteClave]) lineas.push(FUENTE[a.fuenteClave]);
  if (a.alcance === "CAMBIO_PRESENTACION") lineas.push("Lo vendes en otra presentación que la de compra: la unidad de venta es la tuya.");
  if (a.unidadVenta) lineas.push(`Unidad de venta: ${UNIDADES_VENTA[a.unidadVenta] ?? a.unidadVenta} (${a.unidadVenta}). La de compra se guarda aparte y no se hereda.`);
  const r = (a.respuestas as Record<string, string>) ?? {};
  for (const [k, v] of Object.entries(r)) {
    if (k.startsWith("respuesta:")) lineas.push(`Respondiste: «${v.replace(/^otra:/, "")}».`);
    if (k.startsWith("confirmacion:")) lineas.push(`Confirmaste la etiqueta: ${v === "si" ? "sí" : "no"}.`);
    if (k === "reventa") lineas.push(v === "transformado" ? "Dijiste que lo transformas: la clave del proveedor no aplica." : "Confirmaste que lo vendes tal como lo compras.");
  }
  lineas.push("El IVA no se toma de la compra: lo decide el catálogo al facturar, con las reglas de la operación.");
  if (a.edicion) lineas.push(`Decidido con la edición ${a.edicion} del catálogo de Fissa · versión ${a.version} de esta decisión${a.decididoEn ? ` · ${a.decididoEn.toLocaleDateString("es-MX")}` : ""}.`);
  lineas.push(`Catálogo del SAT en caché: ${CATALOGO_SAT.origen}, revisión ${CATALOGO_SAT.fecha}.`);
  return lineas;
}

export type Evidencia = { tipo: string; fecha: string; detalle: string; fuente?: string };
export function evidencias(a: { evidencia: unknown }): Evidencia[] {
  return Array.isArray(a.evidencia) ? (a.evidencia as Evidencia[]) : [];
}
