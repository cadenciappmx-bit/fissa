import { Encabezado } from "@/components/encabezado";
import { Navegacion } from "@/components/navegacion";
import { requerirUsuario } from "@/lib/auth";

export default async function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  const usuario = await requerirUsuario("administracion");
  return (
    <div className="flex flex-1 flex-col">
      <Encabezado usuario={usuario} inicio="/admin" />
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
        <aside className="md:w-52 md:shrink-0">
          <Navegacion
            items={[
              { href: "/admin", texto: "Clientes", listo: true },
              { href: "/admin/mensajes", texto: "Mensajes", listo: true },
              { href: "/admin/catalogo", texto: "Catálogo fiscal", listo: true },
              { href: "/admin/revisiones", texto: "Revisiones", listo: true },
              { href: "/admin/reglas", texto: "Reglas al facturar", listo: true },
            ]}
          />
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
