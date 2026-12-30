// Escribe un libro de Excel (.xlsx) sencillo: una hoja con encabezados en negritas, fila congelada, filtros,
// anchos de columna y formato de pesos y de fecha. Sin dependencias nuevas: el .xlsx es un ZIP de XML (fflate).
// Los textos van como cadenas en línea; nada se escribe como fórmula (un texto que empieza con «=» queda como texto).
import { strToU8, zipSync } from "fflate";

export type Columna = { titulo: string; ancho: number; tipo?: "texto" | "pesos" | "fecha" | "numero" };
export type Valor = string | number | Date | null | undefined;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const escapar = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** A, B, … Z, AA, AB… */
function letra(n: number): string {
  let s = "";
  for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

/** Días desde el 30/12/1899 (la fecha serial de Excel), con la hora local que ya trae la fecha recibida. */
function serial(d: Date): number {
  return d.getTime() / 86_400_000 + 25569;
}

// Estilos: 0 normal, 1 encabezado, 2 pesos, 3 fecha y hora, 4 número entero.
const ESTILO = { texto: 0, pesos: 2, fecha: 3, numero: 4 } as const;
const ESTILOS = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B6E5B"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function celda(ref: string, v: Valor, tipo: Columna["tipo"] = "texto"): string {
  if (v === null || v === undefined || v === "") return "";
  if (v instanceof Date) return `<c r="${ref}" s="${ESTILO.fecha}"><v>${serial(v)}</v></c>`;
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}" s="${ESTILO[tipo === "texto" ? "numero" : tipo]}"><v>${v}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapar(String(v))}</t></is></c>`;
}

export function libroExcel({ hoja, columnas, filas }: { hoja: string; columnas: Columna[]; filas: Valor[][] }): Uint8Array {
  const ultima = letra(columnas.length - 1);
  const encabezado = `<row r="1">${columnas.map((c, i) => `<c r="${letra(i)}1" s="1" t="inlineStr"><is><t>${escapar(c.titulo)}</t></is></c>`).join("")}</row>`;
  const cuerpo = filas
    .map((fila, f) => `<row r="${f + 2}">${fila.map((v, i) => celda(`${letra(i)}${f + 2}`, v, columnas[i]?.tipo)).join("")}</row>`)
    .join("");
  const hojaXml = `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`).join("")}</cols>
<sheetData>${encabezado}${cuerpo}</sheetData>
<autoFilter ref="A1:${ultima}${filas.length + 1}"/>
</worksheet>`;
  const nombre = escapar(hoja.replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  return zipSync(
    {
      "[Content_Types].xml": strToU8(`${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
      "_rels/.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
      "xl/workbook.xml": strToU8(`${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nombre}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${nombre.replace(/'/g, "''")}'!$A$1:$${ultima}$${filas.length + 1}</definedName></definedNames></workbook>`),
      "xl/_rels/workbook.xml.rels": strToU8(`${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
      "xl/worksheets/sheet1.xml": strToU8(hojaXml),
      "xl/styles.xml": strToU8(ESTILOS),
    },
    { level: 6 },
  );
}
