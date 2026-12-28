// Perfiles de ejemplo de la landing (diseño aprobado: Fissa_para_Claude_Landing/codigo/profesiones.js).
// Son textos comerciales de la demo: NO alimentan el motor fiscal ni el catálogo real. El IVA real de cada
// concepto lo decide el catálogo fiscal (data/catalogo-fiscal) al facturar.

export type Perfil = {
  name: string;
  item: string;
  price: string;
  pt: string;
  label: "Paciente" | "Cliente";
  iva: string;
  /** Tiene foto y objeto 3D propios (los genéricos usan los de Medicina general). */
  recursos?: boolean;
  q?: string;
  ans?: string;
  /** Clave de la profesión en el catálogo de Fissa, para preseleccionarla al crear la cuenta (si existe). */
  clave?: string;
};

export const PERFILES = {
  nutricion: { name: "Nutrición", item: "Consulta nutricional", price: "$750.00", pt: "Andrés M.", label: "Paciente", recursos: true, q: "¿La consulta de nutrición lleva IVA?", ans: "Si trabajas por tu cuenta como nutriólogo, la tasa general es del 16%.", iva: "16%", clave: "NUT" },
  psicologia: { name: "Psicología", item: "Sesión de terapia", price: "$800.00", pt: "Lucía M.", label: "Paciente", recursos: true, q: "¿La consulta psicológica lleva IVA?", ans: "En la práctica psicológica independiente, la tasa general es del 16%.", iva: "16%", clave: "PSI" },
  odontologia: { name: "Odontología", item: "Consulta dental", price: "$950.00", pt: "Daniel R.", label: "Paciente", recursos: true, q: "¿La consulta dental lleva IVA?", ans: "Puede estar exenta según el servicio, el título profesional y quién factura.", iva: "Exento", clave: "ODO" },
  medicina: { name: "Medicina general", item: "Consulta general", price: "$600.00", pt: "Mariana S.", label: "Paciente", recursos: true, q: "¿La consulta médica lleva IVA?", ans: "Está exenta si la presta y factura un médico titulado como persona física.", iva: "Exento", clave: "MGE" },
  fisioterapia: { name: "Fisioterapia", item: "Fisioterapia", price: "$650.00", pt: "Elena G.", label: "Paciente", recursos: true, q: "¿La fisioterapia lleva IVA?", ans: "Si das sesiones por tu cuenta, la tasa general es del 16%.", iva: "16%", clave: "FIS" },
  podologia: { name: "Podología", item: "Consulta podológica", price: "$550.00", pt: "Sofía R.", label: "Paciente", recursos: true, q: "¿La consulta de podología lleva IVA?", ans: "Si el podólogo no es médico, la tasa general de su consulta es del 16%.", iva: "16%", clave: "POD" },
  optometria: { name: "Optometría", item: "Examen de la vista", price: "$350.00", pt: "Carlos V.", label: "Paciente", recursos: true, q: "¿El examen de la vista lleva IVA?", ans: "Si lo cobra un optometrista no médico, la tasa general es del 16%.", iva: "16%", clave: "OPT" },
  // Veterinaria no está en el catálogo de Fissa: la demo la muestra, pero al crear la cuenta no se preselecciona.
  veterinaria: { name: "Veterinaria", item: "Consulta veterinaria", price: "$500.00", pt: "Valeria M.", label: "Cliente", recursos: true, q: "¿La consulta veterinaria lleva IVA?", ans: "Está exenta si la presta y factura un médico veterinario como persona física.", iva: "Exento" },
  psiquiatria: { name: "Psiquiatría", item: "Consulta psiquiátrica", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "PSQ" },
  "terapia-ocupacional": { name: "Terapia ocupacional", item: "Terapia ocupacional", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "TOC" },
  "terapia-de-lenguaje": { name: "Terapia de lenguaje", item: "Sesión de lenguaje", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "TLG" },
  "medico-especialista": { name: "Médico especialista", item: "Consulta de especialidad", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "MES" },
  oftalmologia: { name: "Oftalmología", item: "Consulta oftalmológica", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "OFT" },
  enfermeria: { name: "Enfermería", item: "Servicio de enfermería", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "ENF" },
  "laboratorio-clinico": { name: "Laboratorio clínico", item: "Estudio de laboratorio", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "LAB" },
  imagenologia: { name: "Imagenología", item: "Estudio de imagen", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "IMG" },
  "rehabilitacion-y-ortopedia": { name: "Rehabilitación y ortopedia", item: "Valoración inicial", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "REH" },
  audiologia: { name: "Audiología", item: "Evaluación auditiva", price: "$650.00", pt: "Ana M.", label: "Paciente", iva: "Por revisar", clave: "AUD" },
} satisfies Record<string, Perfil>;

export type Slug = keyof typeof PERFILES;
export const SLUGS = Object.keys(PERFILES) as Slug[];
export const SLUG_INICIAL: Slug = "nutricion";
export const perfil = (slug: Slug): Perfil => PERFILES[slug];

/** Solo las claves previstas: cualquier otro valor del parámetro ?profesion= se ignora. */
export function slugDeParametro(valor: unknown): Slug | null {
  return typeof valor === "string" && Object.hasOwn(PERFILES, valor) ? (valor as Slug) : null;
}

/** Perfil cuyas imágenes usa (los genéricos usan las de Medicina general). */
export const slugDeImagen = (slug: Slug): Slug => (perfil(slug).recursos ? slug : "medicina");

export const nombreEnMinusculas = (slug: Slug) => perfil(slug).name.toLowerCase();

/** Los textos que cambian con la profesión (encabezado, primera pantalla y bloque fiscal). */
export function textos(slug: Slug, personalizado: boolean) {
  const s = perfil(slug);
  const generico = !s.recursos;
  return {
    eyebrow: personalizado ? "Facturación para " + nombreEnMinusculas(slug) : "Facturación para la salud",
    pitch: (slug === "veterinaria" ? "Tu cliente" : "Tu paciente") + " llena sus datos en un enlace. Tú eliges el servicio, revisas el IVA sugerido y envías la factura desde tu celular.",
    question: s.q || "¿Cómo reviso el IVA en mi factura?",
    answer:
      slug === "odontologia"
        ? "La consulta que requiere título de cirujano dentista está exenta cuando la presta y factura directamente el cirujano dentista como persona física."
        : s.ans || "Revisa el servicio, quién lo presta y cómo se factura. En Fissa puedes revisar cada concepto antes de emitir tu factura.",
    condition: generico
      ? "Este ejemplo deja el tratamiento fiscal por confirmar."
      : s.iva === "Exento"
        ? "Ejemplo de consulta profesional que exige el título correspondiente, prestada y facturada directamente por una persona física."
        : "Ejemplo de práctica independiente sin estímulos regionales. El tratamiento puede cambiar según el servicio y el prestador.",
  };
}

/** Las seis pestañas del selector: las primeras seis, y la elegida en el último lugar si no estaba. */
export function pestanas(slug: Slug): Slug[] {
  const show = SLUGS.slice(0, 6);
  if (!show.includes(slug)) show[5] = slug;
  return show;
}

/** Calculadora del ejemplo: $199 al mes más $99 por profesional adicional del mismo consultorio. */
export const PRECIO_BASE = 199;
export const PRECIO_ADICIONAL = 99;
export const totalMensual = (profesionales: number) => "$" + (PRECIO_BASE + PRECIO_ADICIONAL * (Math.max(1, profesionales) - 1)).toLocaleString("es-MX") + " MXN";

/** Dirección del registro real, con la profesión preseleccionada si Fissa la tiene en su catálogo. */
export function urlRegistro(slug: Slug | null): string {
  const clave = slug ? perfil(slug).clave : undefined;
  return clave ? `/registro?profesion=${clave}` : "/registro";
}

export const PASOS_DEMO = ["Nueva factura", "Forma de pago", "Revisa tu factura", "¡Factura enviada!"] as const;
export const FORMAS_DE_PAGO = ["Transferencia", "Tarjeta", "Efectivo"] as const;
export type FormaDePago = (typeof FORMAS_DE_PAGO)[number];
