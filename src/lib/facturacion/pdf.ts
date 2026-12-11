// Representación impresa de la factura (PDF), con el diseño de fissa. La hace Fissa con o sin FacturAPI:
// los datos fiscales salen de la factura guardada y el timbre, del XML.
import { readFileSync } from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import catalogos from "../../../data/sat/catalogos.json";
import { importeConLetra, pesos } from "../dinero";
import { fechaConHora } from "../fechas";
import { nombreRegimen, nombreUso } from "../pacientes/datos";
import { cadenaOriginalTimbre, resumenImpuestos, urlVerificacion, type DatosComprobante, type Timbre } from "./xml";

const VERDE = rgb(11 / 255, 110 / 255, 91 / 255);
const TINTA = rgb(21 / 255, 32 / 255, 28 / 255);
const GRIS = rgb(91 / 255, 102 / 255, 97 / 255);
const MENTA = rgb(227 / 255, 241 / 255, 236 / 255);
const LINEA = rgb(214 / 255, 224 / 255, 219 / 255);
const AMBAR = rgb(242 / 255, 181 / 255, 68 / 255);
const AMBAR_CLARO = rgb(253 / 255, 243 / 255, 222 / 255);

const ANCHO = 612; // carta
const ALTO = 792;
const M = 40;
const DERECHA = ANCHO - M;

const ETIQUETA_IVA = { TASA_16: "IVA 16%", TASA_8: "IVA 8%", TASA_0: "IVA 0%", EXENTO: "IVA exento" } as const;
const METODO = { PUE: "Pago en una sola exhibición", PPD: "Pago en parcialidades o diferido" } as const;

type Fuentes = { normal: PDFFont; media: PDFFont; negrita: PDFFont; marca: PDFFont };

function leerFuente(nombre: string) {
  return readFileSync(path.join(process.cwd(), "data/fuentes", nombre));
}

/** Quita caracteres que la fuente no tiene (por ejemplo emojis) para que el PDF no falle. */
function limpiador(fuente: PDFFont) {
  const permitidos = new Set(fuente.getCharacterSet());
  return (s: string) =>
    Array.from(s.normalize("NFC"))
      .map((c) => (permitidos.has(c.codePointAt(0)!) ? c : c === "\n" ? " " : "?"))
      .join("");
}

/** Parte un texto en renglones que quepan en el ancho; corta palabras muy largas (sellos). */
function envolver(texto: string, fuente: PDFFont, tamano: number, ancho: number): string[] {
  // Ancho de cada letra medido una sola vez (medir el texto completo en cada intento era muy lento con los sellos).
  const cache = new Map<string, number>();
  const medir = (s: string) => {
    let w = 0;
    for (const c of s) {
      let a = cache.get(c);
      if (a === undefined) cache.set(c, (a = fuente.widthOfTextAtSize(c, tamano)));
      w += a;
    }
    return w;
  };
  const espacio = medir(" ");
  const renglones: string[] = [];
  let actual = "";
  let anchoActual = 0;
  for (const palabra of texto.split(" ")) {
    const anchoPalabra = medir(palabra);
    if (actual && anchoActual + espacio + anchoPalabra <= ancho) {
      actual += ` ${palabra}`;
      anchoActual += espacio + anchoPalabra;
      continue;
    }
    if (!actual && anchoPalabra <= ancho) {
      actual = palabra;
      anchoActual = anchoPalabra;
      continue;
    }
    if (actual) renglones.push(actual);
    actual = "";
    anchoActual = 0;
    for (const c of palabra) {
      const a = medir(c);
      if (anchoActual + a > ancho && actual) {
        renglones.push(actual);
        actual = "";
        anchoActual = 0;
      }
      actual += c;
      anchoActual += a;
    }
  }
  if (actual) renglones.push(actual);
  return renglones.length ? renglones : [""];
}

export type OpcionesPdf = { simulado: boolean };

export async function pdfFactura(d: DatosComprobante, t: Timbre, opciones: OpcionesPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`Factura ${d.serie}-${d.folio}`);
  doc.setAuthor(d.emisor.nombre);
  doc.setCreator("fissa");
  doc.setProducer("fissa");
  const f: Fuentes = {
    normal: await doc.embedFont(leerFuente("inter-latin-400-normal.woff"), { subset: true }),
    media: await doc.embedFont(leerFuente("inter-latin-600-normal.woff"), { subset: true }),
    negrita: await doc.embedFont(leerFuente("inter-latin-700-normal.woff"), { subset: true }),
    marca: await doc.embedFont(leerFuente("sora-latin-700-normal.woff"), { subset: true }),
  };
  const limpio = limpiador(f.normal);

  let pagina!: PDFPage;
  let y = 0;
  const escribir = (texto: string, x: number, yy: number, tamano = 9, fuente = f.normal, color = TINTA) =>
    pagina.drawText(limpio(texto), { x, y: yy, size: tamano, font: fuente, color });
  const aLaDerecha = (texto: string, xDerecha: number, yy: number, tamano = 9, fuente = f.normal, color = TINTA) =>
    escribir(texto, xDerecha - fuente.widthOfTextAtSize(limpio(texto), tamano), yy, tamano, fuente, color);
  /** Escribe un párrafo y devuelve la y debajo de él. */
  const parrafo = (texto: string, x: number, yy: number, ancho: number, tamano = 9, fuente = f.normal, color = TINTA, interlinea = 1.35) => {
    for (const r of envolver(limpio(texto), fuente, tamano, ancho)) {
      escribir(r, x, yy, tamano, fuente, color);
      yy -= tamano * interlinea;
    }
    return yy;
  };

  const pie = (p: PDFPage) => {
    const partes: [string, typeof TINTA][] = [
      ["fi", TINTA],
      ["ss", VERDE],
      ["a", TINTA],
    ];
    const prefijo = "Factura hecha con ";
    const anchoTotal = f.normal.widthOfTextAtSize(prefijo, 8) + partes.reduce((s, [x]) => s + f.marca.widthOfTextAtSize(x, 10), 0);
    let x = (ANCHO - anchoTotal) / 2;
    p.drawText(prefijo, { x, y: 22, size: 8, font: f.normal, color: GRIS });
    x += f.normal.widthOfTextAtSize(prefijo, 8);
    for (const [texto, color] of partes) {
      p.drawText(texto, { x, y: 22, size: 10, font: f.marca, color });
      x += f.marca.widthOfTextAtSize(texto, 10);
    }
  };

  const nuevaPagina = (continuacion: boolean) => {
    pagina = doc.addPage([ANCHO, ALTO]);
    y = ALTO - M;
    if (opciones.simulado) {
      const marca = "PRUEBA · SIN VALIDEZ FISCAL";
      const tam = 46;
      const ancho = f.marca.widthOfTextAtSize(marca, tam);
      const ang = (35 * Math.PI) / 180;
      pagina.drawText(marca, {
        x: ANCHO / 2 - (ancho / 2) * Math.cos(ang),
        y: ALTO / 2 - (ancho / 2) * Math.sin(ang),
        size: tam,
        font: f.marca,
        color: AMBAR,
        opacity: 0.22,
        rotate: degrees(35),
      });
      pagina.drawRectangle({ x: 0, y: ALTO - 22, width: ANCHO, height: 22, color: AMBAR_CLARO });
      const aviso = "Factura de prueba hecha con el simulador de timbrado: no tiene validez fiscal.";
      pagina.drawText(aviso, { x: (ANCHO - f.media.widthOfTextAtSize(aviso, 8)) / 2, y: ALTO - 14, size: 8, font: f.media, color: TINTA });
      y = ALTO - M - 10;
    }
    pie(pagina);
    if (continuacion) {
      escribir(`Factura ${d.serie}-${d.folio} · continuación`, M, y, 9, f.media, GRIS);
      aLaDerecha(`Folio fiscal ${t.uuid}`, DERECHA, y, 7.5, f.normal, GRIS);
      y -= 22;
    }
  };

  nuevaPagina(false);

  // ── Encabezado: emisor a la izquierda, folio a la derecha
  let yIzq = y - 4;
  yIzq = parrafo(d.emisor.nombre, M, yIzq, 290, 14, f.marca, TINTA, 1.25) - 2;
  yIzq = parrafo(`RFC ${d.emisor.rfc}`, M, yIzq, 290, 8.5, f.normal, GRIS);
  yIzq = parrafo(`Régimen ${d.emisor.regimen} · ${nombreRegimen(d.emisor.regimen)}`, M, yIzq, 290, 8.5, f.normal, GRIS);

  let yDer = y;
  aLaDerecha("FACTURA", DERECHA, yDer, 7.5, f.media, GRIS);
  yDer -= 22;
  aLaDerecha(`${d.serie}-${d.folio}`, DERECHA, yDer, 20, f.marca, VERDE);
  yDer -= 14;
  aLaDerecha("Folio fiscal", DERECHA, yDer, 7, f.normal, GRIS);
  yDer -= 10;
  aLaDerecha(t.uuid, DERECHA, yDer, 8, f.media);
  yDer -= 12;
  aLaDerecha(`Emitida el ${fechaConHora(d.fecha)}`, DERECHA, yDer, 8, f.normal, GRIS);
  yDer -= 11;
  aLaDerecha(`Lugar de expedición: CP ${d.lugarExpedicion}`, DERECHA, yDer, 8, f.normal, GRIS);
  y = Math.min(yIzq, yDer) - 12;
  pagina.drawLine({ start: { x: M, y }, end: { x: DERECHA, y }, thickness: 0.8, color: LINEA });
  y -= 18;

  // ── Receptor y pago
  const formaPago = catalogos.formasPago.find((x) => x.clave === d.formaPago)?.descripcion ?? "";
  let yA = y;
  escribir("RECEPTOR", M, yA, 7, f.media, GRIS);
  yA -= 13;
  yA = parrafo(d.receptor.nombre, M, yA, 260, 10, f.media);
  yA = parrafo(`RFC ${d.receptor.rfc} · CP ${d.receptor.codigoPostal}`, M, yA, 260, 8.5);
  yA = parrafo(`Régimen ${d.receptor.regimen} · ${nombreRegimen(d.receptor.regimen)}`, M, yA, 260, 8.5, f.normal, GRIS);
  let yB = y;
  const xB = 322;
  escribir("PAGO Y USO", xB, yB, 7, f.media, GRIS);
  yB -= 13;
  yB = parrafo(`Forma de pago: ${d.formaPago} · ${formaPago}`, xB, yB, DERECHA - xB, 8.5);
  yB = parrafo(`Método de pago: ${d.metodoPago} · ${METODO[d.metodoPago]}`, xB, yB, DERECHA - xB, 8.5);
  yB = parrafo(`Uso: ${d.usoCfdi} · ${nombreUso(d.usoCfdi)}`, xB, yB, DERECHA - xB, 8.5);
  yB = parrafo("Moneda MXN · Comprobante de ingreso · Exportación 01 (no aplica)", xB, yB, DERECHA - xB, 8.5, f.normal, GRIS);
  y = Math.min(yA, yB) - 14;

  // ── Conceptos
  const COL = { cantidad: M + 6, clave: M + 50, descripcion: M + 132, precio: 486, importe: DERECHA - 6 };
  const ANCHO_DESC = 250;
  const encabezadoTabla = () => {
    pagina.drawRectangle({ x: M, y: y - 6, width: DERECHA - M, height: 20, color: MENTA });
    escribir("Cant.", COL.cantidad, y, 7.5, f.media, VERDE);
    escribir("Clave · unidad", COL.clave, y, 7.5, f.media, VERDE);
    escribir("Descripción", COL.descripcion, y, 7.5, f.media, VERDE);
    aLaDerecha("Precio unitario", COL.precio, y, 7.5, f.media, VERDE);
    aLaDerecha("Importe", COL.importe, y, 7.5, f.media, VERDE);
    y -= 22;
  };
  encabezadoTabla();
  for (const r of d.renglones) {
    const descripcion = envolver(limpio(r.descripcion), f.normal, 9, ANCHO_DESC);
    const impuestos = [
      r.tratamiento === "EXENTO" ? "IVA exento" : `${ETIQUETA_IVA[r.tratamiento]}: ${pesos(r.ivaImporte)}`,
      r.isrRetenido > 0 ? `Ret. ISR ${(r.tasaIsrRetenido * 100).toFixed(2).replace(/\.?0+$/, "")}%: ${pesos(r.isrRetenido)}` : "",
      r.ivaRetenido > 0 ? `Ret. IVA ${(r.tasaIvaRetenido * 100).toFixed(4).replace(/\.?0+$/, "")}%: ${pesos(r.ivaRetenido)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const lineasImp = envolver(impuestos, f.normal, 7.5, ANCHO_DESC);
    const alto = descripcion.length * 12 + lineasImp.length * 10 + 8;
    if (y - alto < 60) {
      nuevaPagina(true);
      encabezadoTabla();
    }
    escribir(String(Number(r.cantidad.toFixed(6))), COL.cantidad, y, 9);
    escribir(`${r.claveSat} · ${r.unidad}`, COL.clave, y, 8, f.normal, GRIS);
    aLaDerecha(pesos(r.valorUnitario), COL.precio, y, 9);
    aLaDerecha(pesos(r.importe), COL.importe, y, 9);
    let yy = y;
    for (const linea of descripcion) {
      escribir(linea, COL.descripcion, yy, 9);
      yy -= 12;
    }
    for (const linea of lineasImp) {
      escribir(linea, COL.descripcion, yy + 1, 7.5, f.normal, GRIS);
      yy -= 10;
    }
    y = yy - 4;
    pagina.drawLine({ start: { x: M, y: y + 6 }, end: { x: DERECHA, y: y + 6 }, thickness: 0.5, color: LINEA });
    y -= 6;
  }

  // ── Totales e importe con letra
  const res = resumenImpuestos(d.renglones);
  const filas: [string, string][] = [["Subtotal", pesos(d.subtotal)]];
  for (const g of res.traslados) filas.push([ETIQUETA_IVA[g.tratamiento], g.importe === null ? "—" : pesos(g.importe)]);
  for (const r of res.retenciones) filas.push([r.impuesto === "001" ? "Retención de ISR" : "Retención de IVA", `−${pesos(r.importe)}`]);

  const urlQr = urlVerificacion({ uuid: t.uuid, rfcEmisor: d.emisor.rfc, rfcReceptor: d.receptor.rfc, total: d.total, selloCfd: t.selloCfd });
  const textosFiscales: [string, string][] = [
    ["Sello digital del CFDI", t.selloCfd],
    ["Sello digital del SAT", t.selloSat],
    ["Cadena original del complemento de certificación digital del SAT", cadenaOriginalTimbre(t)],
  ];
  const ANCHO_FISCAL = DERECHA - (M + 112);
  const altoFiscal =
    textosFiscales.reduce((s, [, v]) => s + 11 + envolver(v, f.normal, 6, ANCHO_FISCAL).length * 7.6 + 4, 0) + 60;
  const altoTotales = filas.length * 14 + 40;
  if (y - altoTotales - Math.max(altoFiscal, 120) < 50) nuevaPagina(true);

  y -= 6;
  const xEtiqueta = 380;
  let yT = y;
  for (const [etiqueta, valor] of filas) {
    escribir(etiqueta, xEtiqueta, yT, 9, f.normal, GRIS);
    aLaDerecha(valor, DERECHA, yT, 9);
    yT -= 14;
  }
  yT -= 8;
  pagina.drawRectangle({ x: xEtiqueta - 10, y: yT - 8, width: DERECHA - xEtiqueta + 10, height: 24, color: MENTA });
  escribir("Total", xEtiqueta, yT, 11, f.negrita, VERDE);
  aLaDerecha(pesos(d.total), DERECHA - 4, yT, 12, f.negrita, VERDE);
  yT -= 22;

  escribir("IMPORTE CON LETRA", M, y, 7, f.media, GRIS);
  parrafo(importeConLetra(d.total), M, y - 12, 300, 8.5, f.media);
  y = yT - 18;

  // ── Datos de certificación y QR
  pagina.drawLine({ start: { x: M, y: y + 8 }, end: { x: DERECHA, y: y + 8 }, thickness: 0.8, color: LINEA });
  y -= 8;
  const qr = QRCode.create(urlQr, { errorCorrectionLevel: "M" });
  const tamQr = 96;
  const celda = tamQr / qr.modules.size;
  for (let fila = 0; fila < qr.modules.size; fila++)
    for (let col = 0; col < qr.modules.size; col++)
      if (qr.modules.get(fila, col))
        pagina.drawRectangle({ x: M + col * celda, y: y - tamQr + (qr.modules.size - fila - 1) * celda, width: celda, height: celda, color: TINTA });

  let yF = y;
  const xF = M + 112;
  for (const [etiqueta, valor] of textosFiscales) {
    escribir(etiqueta, xF, yF, 7, f.media, GRIS);
    yF = parrafo(valor, xF, yF - 9, ANCHO_FISCAL, 6, f.normal, TINTA, 1.27) - 4;
  }
  yF = parrafo(
    `No. de certificado del emisor: ${d.noCertificado} · No. de certificado del SAT: ${t.noCertificadoSat} · ` +
      `Certificada el ${t.fechaTimbrado.replace("T", " a las ")} por el proveedor ${t.rfcProvCertif}`,
    xF,
    yF - 2,
    ANCHO_FISCAL,
    7,
    f.normal,
    GRIS,
  );
  y = Math.min(yF, y - tamQr) - 10;
  parrafo("Este documento es una representación impresa de un CFDI versión 4.0.", M, y, DERECHA - M, 7.5, f.normal, GRIS);

  return doc.save();
}
