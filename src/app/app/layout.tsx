import { cookies } from "next/headers";
import Link from "next/link";
import { salir } from "@/app/(cuenta)/acciones";
import { Bienvenida } from "@/components/sistema/bienvenida";
import type { EnlaceCuenta } from "@/components/sistema/menu-cuenta";
import { Panel, type GrupoMenu, type ItemMenu } from "@/components/sistema/panel";
import { Aviso } from "@/components/ui";
import { COOKIE_BIENVENIDA, requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { fechaCorta } from "@/lib/fechas";
import { NOMBRE_ROL, PERMISOS, puede, type Permiso } from "@/lib/permisos";
import { PLAN, estadoCuenta, ultimoDia } from "@/lib/plan";
import { usoDePrueba } from "@/lib/plan-datos";
import { profesionPorClave } from "@/lib/profesiones";
import { VERSION_LEGAL } from "@/lib/legal";
import { aceptarLegal } from "./acciones-legal";

type Item = ItemMenu & { permiso?: Permiso };

// El menú del panel, por categorías. Cada rol ve solo lo que puede usar (src/lib/permisos.ts).
const GRUPOS: { titulo: string; items: Item[] }[] = [
  {
    titulo: "General",
    items: [
      { href: "/app", texto: "Inicio", icono: "LayoutDashboard", exacto: true },
      { href: "/app/facturar", texto: "Nueva factura", corto: "Facturar", icono: "FilePlus2", permiso: "facturar" },
      { href: "/app/facturas", texto: "Mis facturas", corto: "Facturas", icono: "Files", permiso: "facturar" },
    ],
  },
  {
    titulo: "Mi consultorio",
    items: [
      { href: "/app/pacientes", texto: "Pacientes", icono: "Users", permiso: "pacientes" },
      { href: "/app/catalogo", texto: "Catálogo", icono: "Package", permiso: "catalogo" },
      { href: "/app/productos", texto: "Productos", icono: "ShoppingBag", permiso: "catalogo" },
    ],
  },
  {
    titulo: "Finanzas",
    items: [
      { href: "/app/resumen", texto: "Resumen mensual", icono: "ChartNoAxesCombined", permiso: "resumen" },
      { href: "/app/gastos", texto: "Mis gastos", icono: "ReceiptText", permiso: "resumen" },
      { href: "/app/deducibles", texto: "Deducibles", icono: "BadgeCheck", permiso: "pacientes" },
    ],
  },
];
const PIE: Item[] = [
  { href: "/app/configuracion", texto: "Configuración", icono: "Settings2" },
  { href: "/app/ayuda", texto: "Ayuda", icono: "CircleHelp" },
];

export default async function LayoutApp({ children }: LayoutProps<"/app">) {
  const { usuario, profesional } = await requerirProfesional();
  const permitido = (i: Item) => !i.permiso || puede(usuario.rol, i.permiso);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- se quita el permiso antes de mandar el menú al cliente
  const limpiar = ({ permiso: _permiso, ...i }: Item): ItemMenu => i;
  const grupos: GrupoMenu[] = GRUPOS.map((g) => ({ titulo: g.titulo, items: g.items.filter(permitido).map(limpiar) })).filter((g) => g.items.length);
  const pie = PIE.filter(permitido).map(limpiar);
  const esDueno = puede(usuario.rol, "configuracion");

  const [consultorios, galletas] = await Promise.all([
    db.consultorio.findMany({ where: { profesionalId: profesional.id, activo: true }, select: { nombre: true }, orderBy: { serie: "asc" } }),
    cookies(),
  ]);
  const profesion = profesionPorClave(profesional.profesion)?.nombre ?? "Tu consultorio";
  const unico = consultorios.length === 1 ? consultorios[0].nombre : null;
  const rol = NOMBRE_ROL[usuario.rol];
  const enlaces: EnlaceCuenta[] = [
    { href: "/app/configuracion#perfil", texto: "Mi perfil", icono: "CircleUserRound" },
    ...(esDueno
      ? [
          {
            href: "/app/alta/consultorios",
            texto: consultorios.length > 1 ? "Consultorios" : "Consultorio",
            icono: "Building2" as const,
            insignia: unico ? unico.replace(/^consultorio\s+/i, "") : consultorios.length ? String(consultorios.length) : undefined,
          },
          { href: "/app/configuracion#plan", texto: "Plan y suscripción", icono: "CreditCard" as const },
        ]
      : []),
    { href: "/app/configuracion", texto: "Configuración", icono: "SlidersHorizontal", separarAntes: true },
    { href: "/app/ayuda", texto: "Ayuda", icono: "LifeBuoy" },
  ];

  return (
    <>
      {galletas.get(COOKIE_BIENVENIDA) && <Bienvenida />}
      <Panel
        inicio="/app"
        migas={[
          { prefijo: "/app/alta", grupo: "Cuenta", texto: "Tu configuración" },
          { prefijo: "/app/facturas/globales", grupo: "General", texto: "Facturas globales" },
        ]}
        grupos={grupos}
        pie={pie}
        barraMovil={grupos.flatMap((g) => g.items).slice(0, 3)}
        espacio={{ titulo: unico ?? profesional.nombre, detalle: consultorios.length > 1 ? `${profesion} · ${consultorios.length} consultorios` : profesion, icono: "Hospital" }}
        cuenta={{
          nombre: usuario.nombre,
          detalle: usuario.rol === "RECEPCION" ? rol : profesion,
          rol: usuario.rol === "DUENO" ? "Titular" : rol,
          foto: usuario.foto ? `/cuenta/foto?v=${usuario.foto.actualizado.getTime()}` : null,
          enlaces,
          salir,
        }}
        compacto={galletas.get("fissa_barra")?.value === "compacta"}
        issa={{ cuenta: `${usuario.id}:${profesional.id}`, permisos: (Object.keys(PERMISOS) as Permiso[]).filter((p) => puede(usuario.rol, p)) }}
      >
        <div className="space-y-4">
          <AvisoLegal usuarioId={usuario.id} />
          <AvisoPlan profesionalId={profesional.id} esDueno={esDueno} nombre={profesional.nombre} />
          <div>{children}</div>
        </div>
      </Panel>
    </>
  );
}

/**
 * Aviso del plan arriba de cada pantalla. En la prueba, cuántos días y cuántas de sus 30 facturas le quedan
 * (discreto y, la última semana o con 5 facturas o menos, en ámbar); al llegar a las 30 o al terminar, que ya no
 * puede hacer facturas nuevas pero su cuenta y sus datos se quedan. Si su RFC ya tuvo prueba en otra cuenta, que
 * pague para facturar.
 */
async function AvisoPlan({ profesionalId, esDueno, nombre }: { profesionalId: string; esDueno: boolean; nombre: string }) {
  const p = await db.profesional.findUnique({
    where: { id: profesionalId },
    select: { creado: true, pruebaHasta: true, suscripciones: { where: { pagado: true }, select: { periodo: true, pagado: true } } },
  });
  if (!p) return null;
  const e = estadoCuenta({ creado: p.creado, pruebaHasta: p.pruebaHasta, pagos: p.suscripciones }, new Date());
  const uso = await usoDePrueba(db, profesionalId, e, p.suscripciones.length > 0);
  const pagar = (
    <Link href="/app/configuracion#plan" className="font-semibold text-verde underline">
      Ver cómo pagar
    </Link>
  );
  if (e.estado === "VENCIDA") {
    return (
      <Aviso tipo="error" titulo={e.finDePrueba ? "Tu prueba gratis terminó" : "El plan venció"}>
        {esDueno ? (
          <>
            Ya no puedes hacer facturas nuevas, pero tu cuenta y tus datos se quedan: puedes entrar, descargar y cancelar. Para volver a facturar, paga{" "}
            {e.finDePrueba ? "tu primer mes" : "tu mes"}. {pagar}
          </>
        ) : (
          `Para hacer facturas nuevas, ${nombre} tiene que pagar su plan.`
        )}
      </Aviso>
    );
  }
  if (uso?.rfcConPrueba && e.estado === "PRUEBA") {
    return (
      <Aviso tipo="aviso" titulo="Tu RFC ya usó su prueba gratis">
        {esDueno ? (
          <>
            La prueba gratis es una por persona y tu RFC ya la tuvo en otra cuenta de fissa. Para facturar desde esta, paga tu primer mes de $
            {PLAN.precio} por transferencia; si crees que es un error, escríbenos a ayuda@fissa.mx. {pagar}
          </>
        ) : (
          `Para hacer facturas nuevas, ${nombre} tiene que pagar su plan.`
        )}
      </Aviso>
    );
  }
  if (uso && uso.quedan === 0 && e.estado === "PRUEBA") {
    return (
      <Aviso tipo="aviso" titulo={`Ya usaste las ${uso.limite} facturas de tu prueba gratis`}>
        {esDueno ? (
          <>
            Para seguir facturando, paga tu primer mes de ${PLAN.precio} por transferencia; tus pacientes, tu catálogo y tus facturas se quedan. {pagar}
          </>
        ) : (
          `Para hacer facturas nuevas, ${nombre} tiene que pagar su plan.`
        )}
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
  if (e.estado === "PRUEBA") {
    const quedan = e.dias === 1 ? "Hoy es tu último día de prueba gratis" : `Te quedan ${e.dias} días de prueba gratis`;
    const hasta = `(hasta el ${fechaCorta(ultimoDia(e.hasta))})`;
    const facturas = uso ? `Llevas ${uso.usadas} de ${uso.limite} facturas` : null;
    const pocasFacturas = uso !== null && uso.quedan <= PLAN.avisoPruebaFacturas;
    if (e.dias <= PLAN.avisoPruebaDias || pocasFacturas) {
      const titulo = pocasFacturas && uso ? `Te ${uso.quedan === 1 ? "queda 1 factura" : `quedan ${uso.quedan} facturas`} de tu prueba gratis` : quedan;
      const fin = `${facturas ? `${facturas} y tu prueba` : "Tu prueba"} termina el ${fechaCorta(ultimoDia(e.hasta))}.`;
      const precio = `Para seguir facturando después, paga tu primer mes de $${PLAN.precio} por transferencia.`;
      return (
        <Aviso tipo="aviso" titulo={titulo}>
          {fin} {precio} {pagar}
        </Aviso>
      );
    }
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-menta px-4 py-2.5 text-sm" role="note" aria-label="Tu prueba gratis">
        <span className="font-semibold">{quedan}</span>
        <span className="text-gris">
          {hasta}, sin tarjeta.{facturas && ` ${facturas}.`}
        </span>
        <Link href="/app/configuracion#plan" className="font-medium text-verde underline">
          Ver mi plan
        </Link>
      </p>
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
