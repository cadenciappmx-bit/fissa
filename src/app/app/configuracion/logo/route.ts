import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";

// El logo del profesional, para verlo en Configuración. Solo su cuenta lo puede abrir.
export async function GET() {
  const { profesional } = await requerirProfesional();
  const logo = await db.logoProfesional.findUnique({ where: { profesionalId: profesional.id }, select: { datos: true, tipo: true } });
  if (!logo) return new Response("Sin logo", { status: 404 });
  return new Response(Buffer.from(logo.datos), {
    headers: { "Content-Type": logo.tipo, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
  });
}
