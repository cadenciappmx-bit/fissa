import { cookies } from "next/headers";
import { salir } from "@/app/(cuenta)/acciones";
import { Bienvenida } from "@/components/sistema/bienvenida";
import { Panel } from "@/components/sistema/panel";
import { COOKIE_BIENVENIDA, requerirUsuario } from "@/lib/auth";
import { NOMBRE_ROL } from "@/lib/permisos";

export default async function LayoutAdmin({ children }: LayoutProps<"/admin">) {
  const usuario = await requerirUsuario("administracion");
  const galletas = await cookies();
  const grupos = [
    {
      titulo: "Administración",
      items: [
        { href: "/admin", texto: "Clientes", icono: "Users" as const, exacto: true },
        { href: "/admin/mensajes", texto: "Mensajes", icono: "Send" as const },
      ],
    },
    {
      titulo: "Catálogo fiscal",
      items: [
        { href: "/admin/catalogo", texto: "Catálogo fiscal", corto: "Catálogo", icono: "Package" as const },
        { href: "/admin/revisiones", texto: "Revisiones", icono: "BadgeCheck" as const },
        { href: "/admin/reglas", texto: "Reglas al facturar", corto: "Reglas", icono: "FileCode2" as const },
      ],
    },
  ];
  return (
    <>
      {galletas.get(COOKIE_BIENVENIDA) && <Bienvenida />}
      <Panel
        inicio="/admin"
        grupos={grupos}
        pie={[]}
        barraMovil={[grupos[0].items[0], grupos[0].items[1], grupos[1].items[0]]}
        espacio={{ titulo: "Administración", detalle: "Equipo de fissa", icono: "Shield" }}
        cuenta={{
          nombre: usuario.nombre,
          detalle: NOMBRE_ROL[usuario.rol],
          rol: "",
          foto: usuario.foto ? `/cuenta/foto?v=${usuario.foto.actualizado.getTime()}` : null,
          enlaces: [{ href: "/admin/cuenta", texto: "Cambiar contraseña", icono: "CircleUserRound" }],
          salir,
        }}
        compacto={galletas.get("fissa_barra")?.value === "compacta"}
      >
        {children}
      </Panel>
    </>
  );
}
