import { requerirUsuario } from "@/lib/auth";
import { db } from "@/lib/db";

// La foto del usuario con sesión, para su avatar. Nadie más la puede abrir: no recibe ningún identificador.
export async function GET() {
  const usuario = await requerirUsuario();
  const foto = await db.fotoUsuario.findUnique({ where: { usuarioId: usuario.id }, select: { datos: true, tipo: true } });
  if (!foto) return new Response("Sin foto", { status: 404 });
  return new Response(Buffer.from(foto.datos), {
    headers: { "Content-Type": foto.tipo, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
