import "server-only";
import { randomUUID } from "node:crypto";

// Capa de facturación: la app solo habla con esta interfaz. Mientras se construye, la atiende
// el simulador local (gratis); en el bloque 11 se agrega la versión FacturAPI sin tocar el resto.
// Se irá ampliando por bloque (timbrar, cancelar, complementos…).

export type DatosFiscalesEmisor = {
  rfc: string;
  razonSocial: string;
  regimenFiscal: string;
  cpFiscal: string;
};

export interface ProveedorFacturacion {
  readonly nombre: "simulador" | "facturapi";
  /** Una organización por profesional: separa sus timbres, sus sellos y sus datos. */
  crearOrganizacion(entrada: { profesionalId: string; nombre: string }): Promise<{ organizacionId: string }>;
  actualizarDatosFiscales(organizacionId: string, datos: DatosFiscalesEmisor): Promise<void>;
  /** Los sellos van directo al proveedor; Fissa no los guarda. */
  subirSellos(organizacionId: string, sellos: { cer: Buffer; key: Buffer; contrasena: string }): Promise<void>;
}

const simulador: ProveedorFacturacion = {
  nombre: "simulador",
  async crearOrganizacion() {
    return { organizacionId: `sim_org_${randomUUID()}` };
  },
  async actualizarDatosFiscales() {},
  async subirSellos() {
    // El simulador no guarda nada: la revisión real del .cer, .key y contraseña ya la hizo revisarSellos().
  },
};

export function proveedorFacturacion(): ProveedorFacturacion {
  const elegido = process.env.FACTURACION_PROVEEDOR ?? "simulador";
  if (elegido === "simulador") return simulador;
  throw new Error(`Proveedor de facturación «${elegido}» aún no disponible: FacturAPI se conecta en el bloque 11.`);
}
