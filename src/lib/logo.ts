// Logo del profesional para el PDF de sus facturas. Se guarda en la base (LogoProfesional): es chico y así no
// depende de un servicio de archivos. Solo PNG o JPG, que el PDF puede incrustar tal cual.
import { crc32, inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";

export const LOGO_MAX_BYTES = 300 * 1024;
export const LOGO_MIN_PX = 50;
export const LOGO_MAX_PX = 2000;

export type TipoLogo = "image/png" | "image/jpeg";
export type Logo = { datos: Uint8Array; tipo: TipoLogo };
export type LogoRevisado = { ok: true; tipo: TipoLogo; ancho: number; alto: number } | { ok: false; error: string };

function tipoPorFirma(b: Uint8Array): TipoLogo | null {
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return null;
}

const COLOR_CANALES: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const NO_SE_LEE = "No pudimos leer la imagen: parece incompleta o dañada. Ábrela y vuelve a guardarla como PNG o JPG.";

/**
 * Revisa a mano que el PNG esté completo antes de dárselo a pdf-lib: con un PNG cortado, su decodificador se queda
 * en un ciclo sin fin y trabaría el servidor. Pide cada bloque entero con su suma de control, la cabecera primero,
 * el cierre al final y los datos de la imagen completos.
 */
function revisarPng(b: Uint8Array): { ancho: number; alto: number } | string {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 8;
  let ihdr: { ancho: number; alto: number; profundidad: number; color: number; entrelazado: number } | null = null;
  const datos: Uint8Array[] = [];
  let cerrado = false;
  while (i + 12 <= b.length) {
    const largo = v.getUint32(i);
    const tipo = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (i + 12 + largo > b.length) return NO_SE_LEE;
    const cuerpo = b.subarray(i + 8, i + 8 + largo);
    if (crc32(b.subarray(i + 4, i + 8 + largo)) !== v.getUint32(i + 8 + largo)) return NO_SE_LEE;
    if (!ihdr && tipo !== "IHDR") return NO_SE_LEE;
    if (tipo === "IHDR") {
      if (ihdr || largo !== 13) return NO_SE_LEE;
      const c = new DataView(cuerpo.buffer, cuerpo.byteOffset, 13);
      ihdr = { ancho: c.getUint32(0), alto: c.getUint32(4), profundidad: cuerpo[8], color: cuerpo[9], entrelazado: cuerpo[12] };
    } else if (tipo === "IDAT") datos.push(cuerpo);
    else if (tipo === "IEND") {
      cerrado = true;
      break;
    }
    i += 12 + largo;
  }
  if (!ihdr || !cerrado || datos.length === 0) return NO_SE_LEE;
  const canales = COLOR_CANALES[ihdr.color];
  if (!canales || ![1, 2, 4, 8, 16].includes(ihdr.profundidad)) return NO_SE_LEE;
  if (ihdr.entrelazado !== 0) return "La imagen está guardada como PNG entrelazado. Vuelve a guardarla como PNG normal o como JPG.";
  const { ancho, alto } = ihdr;
  if (Math.min(ancho, alto) < LOGO_MIN_PX) return `La imagen es muy chica (${ancho}×${alto} px): usa una de al menos ${LOGO_MIN_PX} px por lado.`;
  if (Math.max(ancho, alto) > LOGO_MAX_PX) return `La imagen es muy grande (${ancho}×${alto} px): usa una de hasta ${LOGO_MAX_PX} px por lado.`;
  // Cada renglón: un byte de filtro más sus píxeles. Se descomprime con tope para no inflar de más.
  const esperado = alto * (1 + Math.ceil((ancho * canales * ihdr.profundidad) / 8));
  try {
    const crudo = inflateSync(Buffer.concat(datos), { maxOutputLength: esperado + 1 });
    if (crudo.length !== esperado) return NO_SE_LEE;
  } catch {
    return NO_SE_LEE;
  }
  return { ancho, alto };
}

/** Revisa que sea una imagen PNG o JPG que el PDF pueda usar, de un tamaño razonable. */
export async function revisarLogo(datos: Uint8Array): Promise<LogoRevisado> {
  if (datos.length === 0) return { ok: false, error: "Elige la imagen de tu logo." };
  if (datos.length > LOGO_MAX_BYTES) {
    return { ok: false, error: `La imagen pesa ${Math.ceil(datos.length / 1024)} KB; el máximo es ${LOGO_MAX_BYTES / 1024} KB. Guárdala más chica e intenta de nuevo.` };
  }
  const tipo = tipoPorFirma(datos);
  if (!tipo) return { ok: false, error: "El logo tiene que ser una imagen PNG o JPG." };
  if (tipo === "image/png") {
    const r = revisarPng(datos);
    if (typeof r === "string") return { ok: false, error: r };
  } else if (datos[datos.length - 2] !== 0xff || datos[datos.length - 1] !== 0xd9) {
    return { ok: false, error: NO_SE_LEE }; // un JPG completo termina con su marca de cierre
  }
  let ancho: number, alto: number;
  try {
    const doc = await PDFDocument.create();
    const img = tipo === "image/png" ? await doc.embedPng(datos) : await doc.embedJpg(datos);
    ({ width: ancho, height: alto } = img);
  } catch {
    return { ok: false, error: NO_SE_LEE };
  }
  if (Math.min(ancho, alto) < LOGO_MIN_PX) return { ok: false, error: `La imagen es muy chica (${ancho}×${alto} px): usa una de al menos ${LOGO_MIN_PX} px por lado.` };
  if (Math.max(ancho, alto) > LOGO_MAX_PX) return { ok: false, error: `La imagen es muy grande (${ancho}×${alto} px): usa una de hasta ${LOGO_MAX_PX} px por lado.` };
  return { ok: true, tipo, ancho, alto };
}

/** El tamaño con que cabe en la caja sin deformarse. */
export function medidaEnCaja(ancho: number, alto: number, cajaAncho: number, cajaAlto: number): { ancho: number; alto: number } {
  const escala = Math.min(cajaAncho / ancho, cajaAlto / alto);
  return { ancho: ancho * escala, alto: alto * escala };
}
