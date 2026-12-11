import { requerirProfesional } from "@/lib/auth";
import { Pasos } from "./pasos";

export default async function LayoutAlta({ children }: LayoutProps<"/app/alta">) {
  const { profesional } = await requerirProfesional("configuracion");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{profesional.pasoAlta > 3 ? "Tu configuración" : "Prepara tu cuenta para facturar"}</h1>
        <p className="text-gris">Tres pasos. Lo que guardes se queda aunque salgas a la mitad.</p>
      </div>
      <Pasos pasoAlta={profesional.pasoAlta} />
      {children}
    </div>
  );
}
