// Filtros de Mis facturas (pestaña, búsqueda y mes), compartidos por la lista y por su Excel para que ambos
// muestren exactamente las mismas facturas.
import type { Prisma } from "@/generated/prisma/client";

export const FILTROS = [
  { clave: "todas", texto: "Todas" },
  { clave: "timbradas", texto: "Timbradas" },
  { clave: "pendientes", texto: "Por timbrar" },
  { clave: "cobrar", texto: "Por cobrar" },
  { clave: "publico", texto: "Ventas al público" },
  { clave: "canceladas", texto: "Canceladas" },
] as const;
export type Filtro = (typeof FILTROS)[number]["clave"];

export const ZONA_MS = 6 * 3_600_000; // la Ciudad de México está en UTC−6 todo el año desde 2022

/** Los últimos 12 meses, del más reciente al más viejo: [«2026-12», «diciembre de 2026»]. */
export function mesesRecientes(): [string, string][] {
  const hoy = new Date(Date.now() - ZONA_MS);
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() - i, 1, 12));
    const clave = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const nombre = d.toLocaleDateString("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
    return [clave, nombre.charAt(0).toUpperCase() + nombre.slice(1)];
  });
}

export const ESTADOS: Record<Filtro, Prisma.FacturaWhereInput> = {
  todas: {},
  timbradas: { estado: "TIMBRADA" },
  pendientes: { estado: "BORRADOR" },
  cobrar: { estado: "TIMBRADA", metodoPago: "PPD" },
  publico: { estado: "VENTA_PUBLICO" },
  canceladas: { estado: "CANCELADA" },
};

/** Busca por nombre, RFC o folio («A-12» o «12»). */
function busqueda(q: string): Prisma.FacturaWhereInput {
  const folio = q.match(/^(?:([a-z]{1,10})\s*-\s*)?(\d{1,9})$/i);
  return {
    OR: [
      { receptorNombre: { contains: q, mode: "insensitive" } },
      { receptorRfc: { contains: q, mode: "insensitive" } },
      { paciente: { nombre: { contains: q, mode: "insensitive" } } },
      { paciente: { rfc: { contains: q, mode: "insensitive" } } },
      ...(folio ? [{ folio: Number(folio[2]), ...(folio[1] ? { serie: { equals: folio[1], mode: "insensitive" as const } } : {}) }] : []),
    ],
  };
}

function delMes(clave: string): Prisma.FacturaWhereInput | null {
  const m = clave.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  if (!m) return null;
  const desde = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1) + ZONA_MS);
  const hasta = new Date(Date.UTC(Number(m[1]), Number(m[2]), 1) + ZONA_MS);
  return { OR: [{ timbrada: { gte: desde, lt: hasta } }, { timbrada: null, creado: { gte: desde, lt: hasta } }] };
}

export type ParametrosLista = { [clave: string]: string | string[] | undefined };

/** Lee ?ver, ?q y ?mes y arma la consulta base (sin la pestaña) y la de la pestaña elegida. */
export function filtrosDeLista(profesionalId: string, parametros: ParametrosLista) {
  const filtro: Filtro = FILTROS.find((f) => f.clave === parametros.ver)?.clave ?? "todas";
  const q = typeof parametros.q === "string" ? parametros.q.trim().slice(0, 80) : "";
  const mes = typeof parametros.mes === "string" ? parametros.mes : "";
  const base: Prisma.FacturaWhereInput = { profesionalId, AND: [q ? busqueda(q) : {}, delMes(mes) ?? {}] };
  return { filtro, q, mes, base, where: { ...base, ...ESTADOS[filtro] } satisfies Prisma.FacturaWhereInput };
}
