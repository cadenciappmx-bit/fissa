import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { libroExcel } from "@/lib/excel/escribir";

const hoja = (libro: Uint8Array) => strFromU8(unzipSync(libro)["xl/worksheets/sheet1.xml"]);

describe("libroExcel", () => {
  const libro = libroExcel({
    hoja: "Facturas",
    columnas: [
      { titulo: "Fecha", ancho: 17, tipo: "fecha" },
      { titulo: "Paciente", ancho: 30 },
      { titulo: "Total", ancho: 12, tipo: "pesos" },
    ],
    filas: [
      [new Date(Date.UTC(2026, 11, 29, 12)), "ESCUELA KEMPER & <URGATE>", 600],
      [null, "=HIPERVINCULO(\"x\")", 517.24],
    ],
  });

  it("es un .xlsx con libro, hoja, estilos y tipos de contenido", () => {
    const partes = Object.keys(unzipSync(libro));
    expect(partes).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/styles.xml"]));
  });

  it("escribe encabezados, fechas seriales de Excel y montos como números con formato de pesos", () => {
    const xml = hoja(libro);
    expect(xml).toContain("<t>Fecha</t>");
    expect(xml).toContain('<c r="A2" s="3"><v>46385.5</v></c>'); // 29/12/2026 12:00
    expect(xml).toContain('<c r="C2" s="2"><v>600</v></c>');
    expect(xml).toContain('<pane ySplit="1"');
    expect(xml).toContain('<autoFilter ref="A1:C3"/>');
  });

  it("escapa el texto y nunca escribe fórmulas", () => {
    const xml = hoja(libro);
    expect(xml).toContain("ESCUELA KEMPER &amp; &lt;URGATE&gt;");
    expect(xml).not.toContain("<f>");
    expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=HIPERVINCULO(&quot;x&quot;)</t>');
    expect(xml).not.toContain('r="A3"'); // la celda vacía no se escribe
  });
});
