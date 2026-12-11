// Lo que el paciente entiende en lugar del uso de CFDI. Sin catálogos: se puede usar en el navegador.
// D02 no se ofrece aquí: requiere certificado de incapacidad o discapacidad y lo decide el profesional al facturar.
export const USOS_SENCILLOS = [
  { clave: "D01", texto: "Deducirla en mi declaración anual", ayuda: "Como gasto médico. Paga con tarjeta o transferencia: en efectivo no es deducible." },
  { clave: "G03", texto: "Gastos de mi negocio o empresa", ayuda: "Si la consulta es un gasto de tu actividad." },
  { clave: "S01", texto: "No la voy a deducir", ayuda: "Solo necesitas el comprobante." },
] as const;

export type UsoCatalogo = { clave: string; descripcion: string; fisica: boolean; moral: boolean; regimenes: string[] };
export type RegimenCatalogo = { clave: string; descripcion: string; fisica: boolean; moral: boolean };
export type Persona = "FISICA" | "MORAL";

/** El uso que conviene proponer: deducible si se puede, si no gastos en general, si no sin efectos fiscales. */
export function sugerirUso(usos: UsoCatalogo[], regimen: string | null, persona: Persona | null): string {
  for (const clave of persona === "MORAL" ? ["G03", "S01"] : ["D01", "G03", "S01"]) {
    const uso = usos.find((u) => u.clave === clave);
    if (uso && (!regimen || uso.regimenes.includes(regimen))) return clave;
  }
  return "S01";
}

/** Persona física (13 caracteres) o moral (12), solo por la forma del RFC; la validación completa es del servidor. */
export function personaPorForma(rfc: string): Persona | null {
  const r = rfc.toUpperCase().replace(/[\s-]/g, "");
  if (/^[A-ZÑ&]{4}\d{6}[A-Z\d]{3}$/.test(r) && !r.startsWith("XAXX") && !r.startsWith("XEXX")) return "FISICA";
  if (/^[A-ZÑ&]{3}\d{6}[A-Z\d]{3}$/.test(r)) return "MORAL";
  return null;
}
