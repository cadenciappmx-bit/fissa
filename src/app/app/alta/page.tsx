import { redirect } from "next/navigation";
import { requerirProfesional } from "@/lib/auth";
import { PASOS } from "./lista-pasos";

export default async function Alta() {
  const { profesional } = await requerirProfesional("configuracion");
  const paso = PASOS.find((p) => p.n === profesional.pasoAlta) ?? PASOS[0];
  redirect(paso.href);
}
