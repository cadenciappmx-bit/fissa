// Resumen en PDF de las facturas deducibles de un paciente en un año, con el diseño de fissa.
import { PDFDocument, type PDFPage } from "pdf-lib";
import { pesos } from "../dinero";
import { fechaCorta } from "../fechas";
import { AMBAR_CLARO, envolver, GRIS, incrustarFuentes, limpiador, LINEA, MENTA, TINTA, VERDE } from "../facturacion/pdf";
import type { Deducible, TotalesDeducibles } from "./deducibles";

const ANCHO = 612;
const ALTO = 792;
const M = 40;
const DERECHA = ANCHO - M;

export const NOMBRE_FORMA: Record<string, string> = {
  "01": "Efectivo",
  "02": "Cheque",
  "03": "Transferencia",
  "04": "Tarjeta de crédito",
  "28": "Tarjeta de débito",
  "29": "Tarjeta de servicios",
  "99": "Por definir",
};

export const ETIQUETA_DEDUCIBLE = {
  DEDUCIBLE: "Deducible",
  REVISAR: "Revisar",
  NO_DEDUCIBLE: "No deducible",
  OTRO_USO: "Otro uso",
} as const;

export async function pdfDeducibles(d: {
  anio: number;
  profesional: { nombre: string; rfc: string | null };
  paciente: { nombre: string; rfc: string | null };
  lista: Deducible[];
  totales: TotalesDeducibles;
  prueba: boolean;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const f = await incrustarFuentes(doc);
  doc.setTitle(`Facturas deducibles ${d.anio}`);
  doc.setAuthor(d.profesional.nombre);
  doc.setCreator("fissa");
  doc.setProducer("fissa");
  const limpio = limpiador(f.normal);
  let pagina!: PDFPage;
  let y = 0;
  const escribir = (t: string, x: number, yy: number, tam = 9, fuente = f.normal, color = TINTA) => pagina.drawText(limpio(t), { x, y: yy, size: tam, font: fuente, color });
  const derecha = (t: string, x: number, yy: number, tam = 9, fuente = f.normal, color = TINTA) => escribir(t, x - fuente.widthOfTextAtSize(limpio(t), tam), yy, tam, fuente, color);

  const pie = () => {
    const prefijo = "Hecho con ";
    let x = (ANCHO - f.normal.widthOfTextAtSize(prefijo, 8) - f.marca.widthOfTextAtSize("fissa", 10)) / 2;
    pagina.drawText(prefijo, { x, y: 22, size: 8, font: f.normal, color: GRIS });
    x += f.normal.widthOfTextAtSize(prefijo, 8);
    for (const [t, c] of [["fi", TINTA], ["ss", VERDE], ["a", TINTA]] as const) {
      pagina.drawText(t, { x, y: 22, size: 10, font: f.marca, color: c });
      x += f.marca.widthOfTextAtSize(t, 10);
    }
  };
  // Factura, pagada, concepto, forma de pago; el monto se alinea a la derecha antes del estado.
  const columnas = [M, M + 50, M + 130, M + 300, DERECHA - 80, DERECHA];
  const encabezadoTabla = () => {
    pagina.drawRectangle({ x: M, y: y - 6, width: DERECHA - M, height: 20, color: MENTA });
    ["Factura", "Pagada", "Concepto", "Forma de pago"].forEach((t, i) => escribir(t, columnas[i] + 4, y, 8, f.media));
    derecha("Monto", columnas[4], y, 8, f.media);
    derecha("Estado", DERECHA - 4, y, 8, f.media);
    y -= 22;
  };
  const nuevaPagina = () => {
    if (pagina) pie();
    pagina = doc.addPage([ANCHO, ALTO]);
    y = ALTO - M;
  };

  nuevaPagina();
  escribir("fi", M, y - 4, 20, f.marca);
  escribir("ss", M + f.marca.widthOfTextAtSize("fi", 20), y - 4, 20, f.marca, VERDE);
  escribir("a", M + f.marca.widthOfTextAtSize("fiss", 20), y - 4, 20, f.marca);
  derecha(`Facturas deducibles ${d.anio}`, DERECHA, y - 4, 16, f.marca);
  y -= 36;
  escribir("Para", M, y, 8, f.normal, GRIS);
  escribir("De", ANCHO / 2, y, 8, f.normal, GRIS);
  y -= 13;
  escribir(d.paciente.nombre, M, y, 10, f.media);
  escribir(d.profesional.nombre, ANCHO / 2, y, 10, f.media);
  y -= 13;
  escribir(d.paciente.rfc ? `RFC ${d.paciente.rfc}` : "", M, y, 9);
  escribir(d.profesional.rfc ? `RFC ${d.profesional.rfc}` : "", ANCHO / 2, y, 9);
  y -= 24;

  if (d.prueba) {
    pagina.drawRectangle({ x: M, y: y - 8, width: DERECHA - M, height: 22, color: AMBAR_CLARO });
    escribir("Incluye facturas de prueba hechas con el simulador: no tienen validez fiscal.", M + 8, y, 9, f.media);
    y -= 30;
  }

  // Totales
  const cajas: [string, number][] = [
    ["Deducible", d.totales.deducible],
    ["Por revisar", d.totales.revisar],
    ["No deducible", d.totales.noDeducible],
  ];
  const anchoCaja = (DERECHA - M - 16) / 3;
  cajas.forEach(([t, v], i) => {
    const x = M + i * (anchoCaja + 8);
    pagina.drawRectangle({ x, y: y - 30, width: anchoCaja, height: 44, borderColor: LINEA, borderWidth: 1, color: i === 0 ? MENTA : undefined });
    escribir(t, x + 10, y, 8, f.normal, GRIS);
    escribir(pesos(v), x + 10, y - 20, 14, f.marca, i === 0 ? VERDE : TINTA);
  });
  y -= 56;

  encabezadoTabla();
  for (const r of d.lista) {
    const concepto = envolver(limpio(r.descripcion), f.normal, 8, columnas[3] - columnas[2] - 8).slice(0, 2);
    const motivos = r.motivos.flatMap((m) => envolver(limpio(m), f.normal, 7.5, DERECHA - columnas[2] - 8));
    const alto = Math.max(concepto.length, 1) * 11 + motivos.length * 10 + 8;
    if (y - alto < 60) {
      nuevaPagina();
      encabezadoTabla();
    }
    escribir(r.folio, columnas[0] + 4, y, 8, f.media);
    escribir(fechaCorta(r.fechaPago), columnas[1] + 4, y, 8);
    concepto.forEach((c, i) => escribir(c, columnas[2] + 4, y - i * 11, 8));
    escribir(r.formas.map((x) => NOMBRE_FORMA[x] ?? x).join(", "), columnas[3] + 4, y, 8);
    derecha(pesos(r.montoDeducible + r.montoNoDeducible), columnas[4], y, 8, f.media);
    derecha(ETIQUETA_DEDUCIBLE[r.estado], DERECHA - 4, y, 8, f.media, r.estado === "DEDUCIBLE" ? VERDE : TINTA);
    let yy = y - Math.max(concepto.length, 1) * 11;
    for (const m of motivos) {
      escribir(m, columnas[2] + 4, yy, 7.5, f.normal, GRIS);
      yy -= 10;
    }
    y = yy - 6;
    pagina.drawLine({ start: { x: M, y: y + 10 }, end: { x: DERECHA, y: y + 10 }, thickness: 0.5, color: LINEA });
  }

  y -= 10;
  if (y < 110) nuevaPagina();
  const notas = [
    "Se cuentan los pagos hechos en el año: con tarjeta, transferencia o cheque. Lo pagado en efectivo no se puede deducir.",
    "En tu declaración anual, el SAT aplica el tope de deducciones personales. Guarda el XML de cada factura: es el que vale.",
    "Esta lista es informativa y no sustituye la revisión de un contador.",
  ];
  for (const n of notas) {
    for (const r of envolver(limpio(n), f.normal, 8, DERECHA - M)) {
      escribir(r, M, y, 8, f.normal, GRIS);
      y -= 11;
    }
    y -= 3;
  }
  pie();
  return doc.save();
}
