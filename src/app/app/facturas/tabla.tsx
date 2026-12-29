import Link from "next/link";
import { Etiqueta } from "@/components/ui";
import { Iniciales } from "@/components/sistema/iniciales";
import { MenuFila, type AccionFila } from "@/components/sistema/menu-fila";
import { pesos } from "@/lib/dinero";
import type { EstadoFactura } from "@/generated/prisma/enums";
import { ESTADO_FACTURA } from "./etiquetas";

// Facturas en tabla (escritorio y tablet) o en lista (celular). La usan Inicio («Últimas facturas») y Mis
// facturas. Conserva las diferencias entre timbrado, cobro, entrega y cancelación con sus etiquetas.

export type FilaFactura = {
  id: string;
  nombre: string;
  serie: string | null;
  folio: number | null;
  estado: EstadoFactura;
  fecha: Date;
  total: number;
  saldo: number; // por cobrar (solo PPD timbradas)
  cancelacionPendiente: boolean;
  tieneUuid: boolean;
};

const ZONA = "America/Mexico_City";
const dia = (f: Date, anio: boolean) =>
  f.toLocaleDateString("es-MX", { day: "numeric", month: "short", ...(anio ? { year: "numeric" } : {}), timeZone: ZONA }).replace(".", "");

const folioCorto = (f: FilaFactura) => (f.serie && f.folio ? `${f.serie}-${f.folio}` : f.estado === "VENTA_PUBLICO" ? "Global" : "—");

function acciones(f: FilaFactura): AccionFila[] {
  const a: AccionFila[] = [{ texto: "Ver factura", href: `/app/facturas/${f.id}`, icono: "FileText" }];
  if (f.estado === "TIMBRADA" || (f.estado === "CANCELADA" && f.tieneUuid)) {
    a.push({ texto: "Descargar PDF", href: `/app/facturas/${f.id}/pdf`, icono: "Download", descarga: true });
    a.push({ texto: "Descargar XML", href: `/app/facturas/${f.id}/xml`, icono: "FileCode2", descarga: true });
  }
  return a;
}

function Estados({ f }: { f: FilaFactura }) {
  const e = ESTADO_FACTURA[f.estado];
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Etiqueta tono={e.tono}>{e.texto}</Etiqueta>
      {f.saldo > 0 && <Etiqueta tono="ambar">Falta {pesos(f.saldo)}</Etiqueta>}
      {f.cancelacionPendiente && f.estado === "TIMBRADA" && <Etiqueta tono="ambar">Cancelación pendiente</Etiqueta>}
    </span>
  );
}

const Total = ({ f }: { f: FilaFactura }) => (
  <span className={`cifra font-semibold ${f.estado === "CANCELADA" ? "text-gris line-through" : "text-tinta"}`}>{pesos(f.total)}</span>
);

export function TablaFacturas({ facturas, etiqueta }: { facturas: FilaFactura[]; etiqueta: string }) {
  return (
    <>
      {/* Escritorio y tablet */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm" aria-label={etiqueta}>
          <thead className="border-y border-linea-suave bg-hueso/60 text-[13px] text-gris">
            <tr className="[&>th]:px-5 [&>th]:py-2.5 [&>th]:font-medium">
              <th>Paciente</th>
              <th>Folio</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th className="text-right">Total</th>
              <th className="w-14">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea-suave">
            {facturas.map((f) => (
              <tr key={f.id} className="group hover:bg-hueso/50 [&>td]:px-5 [&>td]:py-3">
                <td className="max-w-0 min-w-56">
                  <Link href={`/app/facturas/${f.id}`} className="flex min-w-0 items-center gap-3 rounded-lg font-medium text-tinta hover:text-verde">
                    <Iniciales nombre={f.nombre} apagado={f.estado === "CANCELADA"} />
                    <span className="truncate">{f.nombre}</span>
                  </Link>
                </td>
                <td className="cifra whitespace-nowrap text-gris">{folioCorto(f)}</td>
                <td className="whitespace-nowrap text-gris">{dia(f.fecha, true)}</td>
                <td>
                  <Estados f={f} />
                </td>
                <td className="text-right whitespace-nowrap">
                  <Total f={f} />
                </td>
                <td className="!px-2">
                  <MenuFila etiqueta={`Acciones de la factura de ${f.nombre}`} acciones={acciones(f)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Celular: lista de movimientos */}
      <ul className="divide-y divide-linea-suave md:hidden" aria-label={etiqueta}>
        {facturas.map((f) => (
          <li key={f.id} className="flex items-center gap-2 py-3.5">
            <Link href={`/app/facturas/${f.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <Iniciales nombre={f.nombre} apagado={f.estado === "CANCELADA"} className="size-10 text-xs" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{f.nombre}</span>
                <span className="cifra block text-sm text-gris">
                  {folioCorto(f)} · {dia(f.fecha, false)}
                </span>
              </span>
              <span className="flex flex-col items-end gap-1">
                <Total f={f} />
                <Estados f={f} />
              </span>
            </Link>
            <MenuFila etiqueta={`Acciones de la factura de ${f.nombre}`} acciones={acciones(f)} />
          </li>
        ))}
      </ul>
    </>
  );
}
