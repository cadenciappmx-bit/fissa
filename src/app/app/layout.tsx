import { Encabezado } from "@/components/encabezado";
import { Navegacion, type ItemNav } from "@/components/navegacion";
import { requerirProfesional } from "@/lib/auth";
import { puede, type Permiso } from "@/lib/permisos";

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
  { href: "/app/configuracion", texto: "Configuración", listo: false, permiso: "configuracion" },
  { href: "/app/ayuda", texto: "Ayuda", listo: false },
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
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
