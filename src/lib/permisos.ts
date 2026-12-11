// Qué puede hacer cada rol. Recepción factura y atiende pacientes, pero no toca la
// configuración fiscal, los sellos ni el resumen de impuestos del profesional.
import type { Rol } from "./token";

export const PERMISOS = {
  facturar: ["DUENO", "PROFESIONAL_ADICIONAL", "RECEPCION"],
  pacientes: ["DUENO", "PROFESIONAL_ADICIONAL", "RECEPCION"],
  cancelar: ["DUENO", "PROFESIONAL_ADICIONAL"],
  catalogo: ["DUENO", "PROFESIONAL_ADICIONAL"],
  resumen: ["DUENO", "PROFESIONAL_ADICIONAL"],
  configuracion: ["DUENO"],
  usuarios: ["DUENO"],
  administracion: ["ADMIN"],
} as const satisfies Record<string, readonly Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export function puede(rol: Rol, permiso: Permiso): boolean {
  return (PERMISOS[permiso] as readonly Rol[]).includes(rol);
}

export const NOMBRE_ROL: Record<Rol, string> = {
  DUENO: "Dueño de la cuenta",
  PROFESIONAL_ADICIONAL: "Profesional adicional",
  RECEPCION: "Recepción",
  ADMIN: "Administración de fissa",
};
