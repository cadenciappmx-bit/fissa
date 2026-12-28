import { Encabezado } from "@/components/encabezado";
import { Navegacion, type ItemNav } from "@/components/navegacion";
import { requerirProfesional } from "@/lib/auth";
import Link from "next/link";
import { Aviso } from "@/components/ui";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { puede, type Permiso } from "@/lib/permisos";
import { estadoCuenta } from "@/lib/plan";
import { VERSION_LEGAL } from "@/lib/legal";
import { aceptarLegal } from "./acciones-legal";

// listo: false mientras el bloque que lo construye no esté terminado (ver docs/plan.md).
const SECCIONES: (ItemNav & { permiso?: Permiso })[] = [
  { href: "/app", texto: "Inicio", listo: true },
  { href: "/app/facturar", texto: "Facturar", listo: true, permiso: "facturar" },
  { href: "/app/facturas", texto: "Facturas", listo: true, permiso: "facturar" },
  { href: "/app/pacientes", texto: "Pacientes", listo: true, permiso: "pacientes" },
  { href: "/app/catalogo", texto: "Catálogo", listo: true, permiso: "catalogo" },
  { href: "/app/productos", texto: "Productos", listo: true, permiso: "catalogo" },
  { href: "/app/resumen", texto: "Resumen del mes", listo: true, permiso: "resumen" },
  { href: "/app/deducibles", texto: "Deducibles", listo: true, permiso: "pacientes" },
  { href: "/app/configuracion", texto: "Configuración", listo: true },
  { href: "/app/ayuda", texto: "Ayuda", listo: true },
];

export default async function LayoutApp({ children }: LayoutProps<"/app">) {
  const { usuario } = await requerirProfesional();
  const items = SECCIONES.filter((s) => !s.permiso || puede(usuario.rol, s.permiso));
  return (
    <div className="flex flex-1 flex-col">
      <Encabezado usuario={usuario} inicio="/app" />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-52 md:shrink-0">
          <Navegacion items={items} />
        </aside>
        <main className="min-w-0 flex-1 space-y-4">
          <AvisoLegal usuarioId={usuario.id} />
          <AvisoPlan profesionalId={usuario.profesionalId!} esDueno={puede(usuario.rol, "configuracion")} nombre={usuario.profesional?.nombre ?? ""} />
          <div>{children}</div>
        </main>
      </div>
    </div>
  );
}

/** Aviso del plan arriba de cada pantalla: al final de la prueba, por pagar o vencido. */
async function AvisoPlan({ profesionalId, esDueno, nombre }: { profesionalId: string; esDueno: boolean; nombre: string }) {
  const p = await db.profesional.findUnique({
    where: { id: profesionalId },
    select: { creado: true, pruebaHasta: true, suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true } } },
  });
  if (!p) return null;
  const e = estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, new Date());
  const pagar = (
    <Link href="/app/configuracion" className="font-semibold text-verde underline">
      Ver cómo pagar
    </Link>
  );
  if (e.estado === "VENCIDA") {
    return (
      <Aviso tipo="error" titulo="El plan venció">
        {esDueno ? <>Para hacer facturas nuevas, paga tu mes. {pagar}</> : `Para hacer facturas nuevas, ${nombre} tiene que pagar su plan.`}
      </Aviso>
    );
  }
  if (!esDueno) return null;
  if (e.estado === "POR_PAGAR") {
    return (
      <Aviso tipo="aviso" titulo="Tu mes está por pagar">
        Puedes seguir facturando hasta el {fechaCorta(e.limite)}. {pagar}
      </Aviso>
    );
  }
  if (e.estado === "PRUEBA" && e.dias <= 5) {
    return (
      <Aviso tipo="info">
        Te {e.dias === 1 ? "queda 1 día" : `quedan ${e.dias} días`} de prueba gratis. {pagar}
      </Aviso>
    );
  }
  return null;
}

/** Si cambió el aviso de privacidad o los términos (o nunca los aceptó), se le pide aceptarlos. */
async function AvisoLegal({ usuarioId }: { usuarioId: string }) {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { versionLegal: true } });
  if (!u || u.versionLegal === VERSION_LEGAL) return null;
  return (
    <Aviso titulo={u.versionLegal ? "Actualizamos el aviso de privacidad y los términos de uso" : "Aviso de privacidad y términos de uso"}>
      <form action={aceptarLegal} className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span>
          Léelos aquí:{" "}
          <Link href="/privacidad" target="_blank" className="font-semibold text-verde underline">
            aviso de privacidad
          </Link>{" "}
          y{" "}
          <Link href="/terminos" target="_blank" className="font-semibold text-verde underline">
            términos de uso
          </Link>
          .
        </span>
        <button type="submit" className="rounded-lg bg-verde px-3 py-1.5 text-sm font-semibold text-white hover:bg-verde-oscuro">
          Los leí y acepto
        </button>
      </form>
    </Aviso>
  );
}
