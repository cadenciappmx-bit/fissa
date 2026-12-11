import Link from "next/link";
import { salir } from "@/app/(cuenta)/acciones";
import { Logotipo } from "@/components/marca";
import { NOMBRE_ROL } from "@/lib/permisos";
import type { UsuarioActual } from "@/lib/auth";

export function Encabezado({ usuario, inicio }: { usuario: UsuarioActual; inicio: string }) {
  return (
    <header className="sticky top-0 z-10 border-b border-linea bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href={inicio}>
          <Logotipo className="text-xl" />
        </Link>
        <div className="flex items-center gap-3">
          <div className="hidden text-right text-sm sm:block">
            <p className="font-medium">{usuario.nombre}</p>
            <p className="text-gris">{NOMBRE_ROL[usuario.rol]}</p>
          </div>
          <form action={salir}>
            <button className="rounded-xl px-3 py-2 text-sm font-medium text-gris hover:bg-hueso hover:text-tinta">Salir</button>
          </form>
        </div>
      </div>
    </header>
  );
}
