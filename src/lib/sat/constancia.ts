// Lectura de la constancia de situación fiscal (CSF) del SAT.
// Se extrae el texto del PDF y se buscan los campos por su etiqueta. No se guarda el archivo:
// el paciente siempre revisa y confirma lo que se leyó, y si algo no se encuentra lo escribe a mano.
import catalogos from "../../../data/sat/catalogos.json";
import { validarRfc, type TipoRfc } from "./rfc";

export const TAMANO_MAXIMO_CONSTANCIA = 3 * 1024 * 1024;

export type DatosConstancia = {
  rfc: string | null;
  tipo: Exclude<TipoRfc, "GENERICO"> | null;
  nombre: string | null;
  codigoPostal: string | null;
  regimenes: string[]; // claves vigentes, en el orden de la constancia
  estatus: string | null; // ACTIVO, SUSPENDIDO, CANCELADO…
};

export type ResultadoConstancia =
  | { ok: true; datos: DatosConstancia; faltantes: ("rfc" | "nombre" | "codigoPostal" | "regimen")[] }
  | { ok: false; error: "no-pdf" | "muy-grande" | "ilegible" | "no-constancia" };

export const MENSAJE_CONSTANCIA: Record<Extract<ResultadoConstancia, { ok: false }>["error"], string> = {
  "no-pdf": "El archivo no es un PDF. Sube la constancia como la descargaste del SAT.",
  "muy-grande": "El archivo pesa más de 3 MB. La constancia del SAT pesa mucho menos: revisa que sea la correcta.",
  ilegible: "No pudimos leer el texto del PDF (puede ser una foto o un escaneo). Escribe tus datos abajo.",
  "no-constancia": "Ese PDF no parece una constancia de situación fiscal del SAT. Escribe tus datos abajo.",
};

/** Sin acentos, en minúsculas y sin signos: para comparar nombres de régimen. */
function plano(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

const REGIMENES_PLANOS = catalogos.regimenes.map((r) => ({
  clave: r.clave,
  // «Régimen de las Personas Físicas…» en la constancia; «Personas Físicas…» en el catálogo.
  texto: plano(r.descripcion).replace(/^regimen (de (las |los )?)?/, ""),
}));

function limpiarNombre(nombre: string): string | null {
  const n = nombre.replace(/\s+/g, " ").trim().toUpperCase();
  return n.length >= 2 ? n : null;
}

/** Encuentra los regímenes vigentes en la sección «Regímenes:» (los que tienen fecha de fin ya no aplican). */
function leerRegimenes(texto: string): string[] {
  const inicio = texto.search(/Reg[ií]menes\s*:/i);
  if (inicio < 0) return [];
  const resto = texto.slice(inicio);
  const fin = resto.search(/Obligaciones\s*:/i);
  const seccion = plano(fin > 0 ? resto.slice(0, fin) : resto);

  const hallados: { clave: string; posicion: number; largo: number }[] = [];
  for (const r of REGIMENES_PLANOS) {
    const posicion = seccion.indexOf(r.texto);
    if (posicion >= 0) hallados.push({ clave: r.clave, posicion, largo: r.texto.length });
  }
  // Si un nombre está dentro de otro más largo en la misma posición, gana el largo.
  const unicos = hallados.filter(
    (h) => !hallados.some((o) => o !== h && o.largo > h.largo && h.posicion >= o.posicion && h.posicion < o.posicion + o.largo),
  );
  unicos.sort((a, b) => a.posicion - b.posicion);

  return unicos
    .filter((h, i) => {
      const hasta = unicos[i + 1]?.posicion ?? seccion.length;
      const fechas = seccion.slice(h.posicion + h.largo, hasta).match(/\b\d{2} \d{2} \d{4}\b/g) ?? [];
      return fechas.length < 2; // fecha de inicio y fecha de fin: régimen dado de baja
    })
    .map((h) => h.clave);
}

/** Interpreta el texto de una constancia. Pura: se prueba sin PDF. */
export function interpretarConstancia(textoOriginal: string): ResultadoConstancia {
  const texto = textoOriginal.normalize("NFC").replace(/\s+/g, " ");
  if (!/C[EÉ]DULA DE IDENTIFICACI[OÓ]N FISCAL|CONSTANCIA DE SITUACI[OÓ]N FISCAL/i.test(texto)) {
    return { ok: false, error: "no-constancia" };
  }

  let rfc: string | null = null;
  let tipo: DatosConstancia["tipo"] = null;
  const candidatos = [
    ...(texto.match(/RFC\s*:\s*([A-ZÑ&]{3,4}\d{6}[A-Z\d]{3})\b/i)?.slice(1) ?? []),
    ...(texto.match(/\b[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}\b/g) ?? []),
  ];
  for (const c of candidatos) {
    const r = validarRfc(c);
    if (r.valido && r.tipo !== "GENERICO") {
      rfc = r.rfc;
      tipo = r.tipo;
      break;
    }
  }

  let nombre: string | null = null;
  const fisica = texto.match(
    /Nombre\s*\(s\)\s*:\s*(.*?)\s*Primer Apellido\s*:\s*(.*?)\s*Segundo Apellido\s*:\s*(.*?)\s*(?:Fecha (?:de )?inicio|Estatus|Nombre Comercial|Datos del domicilio|$)/i,
  );
  const moral = texto.match(
    /Denominaci[oó]n\s*\/?\s*Raz[oó]n Social\s*:\s*(.*?)\s*(?:R[eé]gimen Capital|Nombre Comercial|Fecha (?:de )?inicio|Estatus|$)/i,
  );
  if (tipo !== "MORAL" && fisica) nombre = limpiarNombre(`${fisica[1]} ${fisica[2]} ${fisica[3]}`);
  else if (tipo !== "FISICA" && moral) nombre = limpiarNombre(moral[1]);
  if (!nombre) {
    // Respaldo: el nombre grande del encabezado, arriba de «Nombre, denominación o razón social».
    const encabezado = texto.match(/Registro Federal de Contribuyentes\s+(.*?)\s+Nombre,\s*denominaci/i);
    if (encabezado) nombre = limpiarNombre(encabezado[1]);
  }

  const codigoPostal = texto.match(/C[oó]digo Postal\s*:\s*(\d{5})\b/i)?.[1] ?? null;
  const estatus = texto.match(/Estatus en el padr[oó]n\s*:\s*([A-ZÁÉÍÓÚ]+)/i)?.[1]?.toUpperCase() ?? null;

  const porTipo = new Map(catalogos.regimenes.map((r) => [r.clave, r]));
  const regimenes = leerRegimenes(texto).filter((clave) => {
    const r = porTipo.get(clave);
    return !tipo || !r || (tipo === "FISICA" ? r.fisica : r.moral);
  });

  const datos: DatosConstancia = { rfc, tipo, nombre, codigoPostal, regimenes, estatus };
  const faltantes: Extract<ResultadoConstancia, { ok: true }>["faltantes"] = [];
  if (!rfc) faltantes.push("rfc");
  if (!nombre) faltantes.push("nombre");
  if (!codigoPostal) faltantes.push("codigoPostal");
  if (regimenes.length === 0) faltantes.push("regimen");
  if (!rfc && !nombre && !codigoPostal) return { ok: false, error: "ilegible" };
  return { ok: true, datos, faltantes };
}

/** Lee un PDF y lo interpreta. Solo las primeras páginas: los datos están en la primera. */
export async function leerConstancia(bytes: Uint8Array): Promise<ResultadoConstancia> {
  if (bytes.length > TAMANO_MAXIMO_CONSTANCIA) return { ok: false, error: "muy-grande" };
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return { ok: false, error: "no-pdf" };
  let texto: string;
  try {
    const { extractText } = await import("unpdf");
    // Los datos vienen en la primera página; con tres basta aunque el SAT agregue una portada.
    const { text } = await extractText(bytes, { pages: [1, 2, 3], mergePages: true });
    texto = text;
  } catch {
    return { ok: false, error: "ilegible" };
  }
  if (texto.replace(/\s/g, "").length < 40) return { ok: false, error: "ilegible" };
  return interpretarConstancia(texto);
}
