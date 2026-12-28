import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { respuestaArchivo } from "@/lib/facturacion/entregar";
import { pdfDeEnvio, zipDeEnvio } from "@/lib/resumen/envios";

// Resumen en PDF o ZIP (resumen + PDF y XML de cada factura) de los deducibles de un paciente en un año.
// ?paciente=ID&anio=AAAA&tipo=pdf|zip
export async function GET(request: Request) {
  const { profesional } = await requerirProfesional("pacientes");
  const p = new URL(request.url).searchParams;
  const anio = Number(p.get("anio"));
  const tipo = p.get("tipo") === "zip" ? "zip" : "pdf";
  if (!Number.isInteger(anio) || anio < 2022 || anio > 2100) return new Response("Año no válido", { status: 400 });
  const paciente = await db.paciente.findFirst({ where: { id: p.get("paciente") ?? "", profesionalId: profesional.id }, select: { id: true, nombre: true, rfc: true } });
  if (!paciente) return new Response("No existe", { status: 404 });
  const emisor = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id }, select: { id: true, nombre: true, rfc: true, razonSocial: true } });
  const envio = { anio, pacienteId: paciente.id, profesionalId: profesional.id, paciente, profesional: emisor };
  const nombre = `deducibles-${anio}-${(paciente.rfc ?? paciente.nombre).replace(/[^A-Za-z0-9]+/g, "-")}`;
  return tipo === "zip"
    ? respuestaArchivo(await zipDeEnvio(envio), `${nombre}.zip`, "application/zip")
    : respuestaArchivo(await pdfDeEnvio(envio), `${nombre}.pdf`, "application/pdf");
}
