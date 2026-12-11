// Validación de los datos fiscales de un paciente (receptor de la factura).
// La usan el formulario del profesional y el link que llena el paciente. Pura: se prueba sin base de datos.
import catalogos from "../../../data/sat/catalogos.json";
import { buscarCodigoPostal } from "../sat/codigos-postales";
import { validarRfc } from "../sat/rfc";
import { sugerirUso, type Persona } from "./usos";

export type EntradaPaciente = {
  nombre?: string;
  rfc?: string;
  regimenFiscal?: string;
  codigoPostal?: string;
  usoCfdi?: string;
  email?: string;
  telefono?: string;
};

export type DatosPaciente = {
  nombre: string;
  rfc: string | null;
  regimenFiscal: string | null;
  codigoPostal: string | null;
  usoCfdi: string | null;
  email: string | null;
  telefono: string | null;
};

export type ResultadoPaciente = { ok: true; datos: DatosPaciente } | { ok: false; campos: Record<string, string> };

export type { Persona };

const REGIMENES = new Map(catalogos.regimenes.map((r) => [r.clave, r]));
const USOS = new Map(catalogos.usosCfdi.map((u) => [u.clave, u]));

/** Regímenes que puede tener un receptor según su RFC (persona física o moral). */
export function regimenesPara(persona: Persona | null) {
  return catalogos.regimenes.filter((r) => r.clave !== "610" && (!persona || (persona === "FISICA" ? r.fisica : r.moral)));
}

/** Usos de CFDI que el SAT acepta para ese régimen, sin los de nómina y pagos (no aplican a una consulta). */
export function usosPara(regimen: string | null, persona: Persona | null) {
  return catalogos.usosCfdi.filter(
    (u) =>
      !["CP01", "CN01"].includes(u.clave) &&
      (!regimen || u.regimenes.includes(regimen)) &&
      (!persona || (persona === "FISICA" ? u.fisica : u.moral)),
  );
}

export function usoCompatible(uso: string, regimen: string): boolean {
  return USOS.get(uso)?.regimenes.includes(regimen) ?? false;
}

export { USOS_SENCILLOS } from "./usos";

/** El uso que conviene proponer: deducible si se puede, si no gastos en general, si no sin efectos fiscales. */
export function usoSugerido(regimen: string | null, persona: Persona | null): string {
  return sugerirUso(catalogos.usosCfdi, regimen, persona);
}

const SUFIJO_CAPITAL =
  /\s*,?\s+(S\.?\s?A\.?\s?P\.?\s?I\.?|S\.?\s?A\.?\s?B\.?|S\.?\s?A\.?|S\.?\s?DE\s?R\.?\s?L\.?|S\.?\s?C\.?|A\.?\s?C\.?|I\.?\s?A\.?\s?P\.?)(\s+DE\s+C\.?\s?V\.?)?\.?$/;

export function normalizarNombre(nombre: string): string {
  return nombre.normalize("NFC").replace(/\s+/g, " ").trim().toUpperCase();
}

/** Teléfono de México a 10 dígitos (quita espacios, guiones y la lada +52). */
export function normalizarTelefono(telefono: string): string | null {
  let d = telefono.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("52")) d = d.slice(2);
  if (d.length === 13 && d.startsWith("521")) d = d.slice(3);
  return d.length === 10 ? d : null;
}

/**
 * Valida los datos. Con `completo`, exige todos los datos fiscales (el link del paciente). Sin él,
 * basta el nombre, pero si se escribe un RFC se piden los demás datos fiscales.
 */
export function validarPaciente(e: EntradaPaciente, { completo }: { completo: boolean }): ResultadoPaciente {
  const campos: Record<string, string> = {};
  const texto = (v?: string) => (v ?? "").trim();

  let persona: Persona | null = null;
  let rfc: string | null = null;
  const rfcEscrito = texto(e.rfc);
  if (rfcEscrito) {
    const r = validarRfc(rfcEscrito);
    if (!r.valido) campos.rfc = r.error;
    else if (r.tipo === "GENERICO") {
      campos.rfc = "Ese es el RFC genérico. Sin RFC, la consulta se factura como venta al público en general.";
    } else {
      rfc = r.rfc;
      persona = r.tipo;
    }
  } else if (completo) campos.rfc = "Escribe el RFC.";
  const fiscal = completo || Boolean(rfcEscrito);

  // Con datos fiscales, el nombre va como en la constancia (mayúsculas); sin ellos, como lo escribió el profesional.
  const nombre = fiscal ? normalizarNombre(texto(e.nombre)) : texto(e.nombre).normalize("NFC").replace(/\s+/g, " ");
  if (nombre.length < 2) campos.nombre = fiscal ? "Escribe el nombre como aparece en la constancia." : "Escribe el nombre.";
  else if (nombre.length > 254) campos.nombre = "El nombre es demasiado largo.";
  else if (persona === "MORAL" && SUFIJO_CAPITAL.test(nombre)) {
    campos.nombre = "Quita el régimen de capital (como «S.A. de C.V.»): el SAT pide la razón social sin él.";
  }

  let regimenFiscal: string | null = texto(e.regimenFiscal) || null;
  let codigoPostal: string | null = texto(e.codigoPostal) || null;
  let usoCfdi: string | null = texto(e.usoCfdi) || null;

  if (fiscal) {
    const regimen = regimenFiscal ? REGIMENES.get(regimenFiscal) : undefined;
    if (!regimen) campos.regimenFiscal = "Elige el régimen fiscal.";
    else if (persona && !(persona === "FISICA" ? regimen.fisica : regimen.moral)) {
      campos.regimenFiscal =
        persona === "FISICA" ? "Ese régimen es de empresas y el RFC es de una persona." : "Ese régimen es de personas y el RFC es de una empresa.";
    }
    if (!codigoPostal) campos.codigoPostal = "Escribe el código postal del domicilio fiscal.";
    else if (!/^\d{5}$/.test(codigoPostal)) campos.codigoPostal = "El código postal tiene 5 números.";
    else if (!buscarCodigoPostal(codigoPostal)) campos.codigoPostal = "Ese código postal no está en el catálogo del SAT.";
    if (!usoCfdi || !USOS.has(usoCfdi)) campos.usoCfdi = "Elige para qué se usará la factura.";
    else if (regimen && !usoCompatible(usoCfdi, regimen.clave)) {
      campos.usoCfdi =
        usoCfdi === "D01" && regimen.clave === "626"
          ? "En RESICO no se aplican deducciones personales: elige otra opción."
          : "Ese uso no es compatible con el régimen fiscal.";
    }
  } else {
    regimenFiscal = codigoPostal = usoCfdi = null;
  }

  const email = texto(e.email).toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) campos.email = "Revisa el correo.";
  let telefono: string | null = null;
  if (texto(e.telefono)) {
    telefono = normalizarTelefono(texto(e.telefono));
    if (!telefono) campos.telefono = "El celular tiene 10 números.";
  }

  if (Object.keys(campos).length) return { ok: false, campos };
  return { ok: true, datos: { nombre, rfc, regimenFiscal, codigoPostal, usoCfdi, email, telefono } };
}

/** Un paciente puede recibir factura con su nombre si tiene todos los datos fiscales. */
export function datosCompletos(p: { rfc: string | null; regimenFiscal: string | null; codigoPostal: string | null; usoCfdi: string | null }) {
  return Boolean(p.rfc && p.regimenFiscal && p.codigoPostal && p.usoCfdi);
}

export function personaDeRfc(rfc: string | null | undefined): Persona | null {
  if (!rfc) return null;
  const r = validarRfc(rfc);
  return r.valido && r.tipo !== "GENERICO" ? r.tipo : null;
}

export function nombreRegimen(clave: string | null): string {
  return (clave && REGIMENES.get(clave)?.descripcion) || "";
}

export function nombreUso(clave: string | null): string {
  return (clave && USOS.get(clave)?.descripcion.replace(/\.$/, "")) || "";
}
