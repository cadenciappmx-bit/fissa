import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESION, verificarSesion } from "@/lib/token";

// Revisión rápida antes de llegar a la página: sin sesión válida, a /entrar.
// La autorización real (rol, que el usuario siga activo) la hace requerirUsuario en cada página y acción.
export async function proxy(request: NextRequest) {
  const sesion = await verificarSesion(request.cookies.get(COOKIE_SESION)?.value);
  const { pathname } = request.nextUrl;

  if (!sesion) {
    const url = new URL("/entrar", request.url);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith("/admin") && sesion.rol !== "ADMIN") {
    return NextResponse.redirect(new URL("/app", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/admin/:path*"],
};
