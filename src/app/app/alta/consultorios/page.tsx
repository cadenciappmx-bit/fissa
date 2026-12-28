import type { Metadata } from "next";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import catalogos from "../../../../../data/sat/catalogos.json";
import { Consultorios } from "./consultorios";

export const metadata: Metadata = { title: "Consultorios" };

const ESTADOS = catalogos.estados as Record<string, string>;
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export default async function PasoConsultorios() {
  const { profesional } = await requerirProfesional("configuracion");
  const consultorios = await db.consultorio.findMany({
    where: { profesionalId: profesional.id, activo: true },
    orderBy: { nombre: "asc" },
  });
  const series = new Set(consultorios.map((c) => c.serie));
  const sugerenciaSerie = [...LETRAS].find((l) => !series.has(l)) ?? "";

  return (
    <Consultorios
      sugerenciaSerie={sugerenciaSerie}
      consultorios={consultorios.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        codigoPostal: c.codigoPostal,
        municipio: c.municipio,
        estadoNombre: c.estado ? (ESTADOS[c.estado] ?? c.estado) : null,
        zona: c.zona,
        avisoFronterizo: c.avisoFronterizo,
        acuseEstimulo: c.acuseEstimulo,
        serie: c.serie,
        folioSiguiente: c.folioSiguiente,
      }))}
    />
  );
}
