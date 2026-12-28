// Arma docs/matriz-de-pruebas.md con las tablas de casos, para leerla sin abrir el código.
// Se actualiza con: npx tsx tests/casos/reporte.ts  (una prueba avisa si quedó desactualizada).
import { readFileSync, writeFileSync } from "node:fs";
import { COBERTURA, ETIQUETA_COBERTURA } from "../../src/lib/fiscal/cobertura";
import { CASOS_BLOQUEO, CASOS_CONCEPTOS, EMISORES, type CasoConcepto } from "./conceptos";
import { CASOS_REGLAS } from "./reglas";

const IVA = { TASA_16: "16%", TASA_0: "0%", EXENTO: "Exento" } as const;
const celda = (s: string) => s.replace(/\|/g, "\\|");

function resultado(c: CasoConcepto): string {
  if (c.esperado.emite) return `Se factura: clave ${c.esperado.clave}, unidad ${c.esperado.unidad}, IVA ${IVA[c.esperado.iva]}`;
  return "No se deja facturar así";
}

export function matrizEnTexto(): string {
  const catalogo = JSON.parse(readFileSync("data/catalogo-fiscal/Fissa_catalogo_v1.json", "utf8")) as {
    edicion: string;
    datos: { Maestro: { concepto_id: string; nombre: string }[] };
  };
  const nombre = new Map(catalogo.datos.Maestro.map((c) => [c.concepto_id, c.nombre]));
  const l: string[] = [];
  l.push("# Matriz de pruebas (bloque 10)");
  l.push("");
  l.push(
    `Un caso por cada concepto y cada regla del catálogo fiscal (edición ${catalogo.edicion}), más los errores que más pasan. ` +
      "Cada caso de esta página es una prueba automática: si el catálogo o el código cambian y el resultado deja de ser el esperado, la prueba falla. " +
      "Esta página se genera de las mismas tablas que usan las pruebas (`tests/casos/`), así que no puede quedar distinta.",
  );
  l.push("");
  l.push("Cada concepto se prueba de punta a punta: decisión del catálogo → cálculo de la factura → comprobante → revisión del simulador de timbrado → XML del CFDI 4.0, validado contra el esquema oficial del SAT (`cfdv40.xsd`). Se prueba con un paciente persona física y con una empresa (con retenciones).");
  l.push("");
  l.push("Es una herramienta de revisión: no sustituye a un contador.");
  l.push("");
  l.push(`## Conceptos (${CASOS_CONCEPTOS.length})`);
  l.push("");
  l.push("| Concepto | Quién factura | Caso | Resultado esperado |");
  l.push("| --- | --- | --- | --- |");
  for (const c of CASOS_CONCEPTOS) {
    l.push(`| ${c.conceptoId} ${celda(nombre.get(c.conceptoId) ?? "")} | ${EMISORES[c.emisor].texto} | ${celda(c.caso)} | ${resultado(c)} |`);
  }
  l.push("");
  l.push(`## Lo que no se debe poder facturar así (${CASOS_BLOQUEO.length})`);
  l.push("");
  l.push("| Concepto | Quién factura | Caso |");
  l.push("| --- | --- | --- |");
  for (const c of CASOS_BLOQUEO) l.push(`| ${c.conceptoId} ${celda(nombre.get(c.conceptoId) ?? "")} | ${EMISORES[c.emisor].texto} | ${celda(c.caso)} |`);
  l.push("");
  l.push(`## Reglas (${CASOS_REGLAS.length})`);
  l.push("");
  l.push("| Regla | Cómo la aplica Fissa | Caso | Resultado esperado |");
  l.push("| --- | --- | --- | --- |");
  for (const r of CASOS_REGLAS) l.push(`| ${r.regla} | ${ETIQUETA_COBERTURA[COBERTURA[r.regla].estado]} | ${celda(r.caso)} | ${celda(r.esperado)} |`);
  l.push("");
  l.push("## Errores");
  l.push("");
  l.push("| Error | Dónde | Qué ve la persona |");
  l.push("| --- | --- | --- |");
  l.push("| RFC mal escrito (homoclave, fecha que no existe, incompleto) | Alta y paciente nuevo | El error en palabras junto al campo; no se guarda |");
  l.push("| Sello que ya venció | Al subir los sellos | «Este sello digital venció el …. Tramita uno nuevo en el portal del SAT.»; los sellos vigentes no se tocan |");
  l.push("| Sellos que vencieron después del alta | Al facturar | La vista previa lo dice y no deja timbrar |");
  l.push("| Timbre rechazado (el nombre no es el que tiene el SAT para ese RFC) | Al timbrar | La factura queda por timbrar, el folio se devuelve, un link lleva a corregir al paciente y «Timbrar ahora» la timbra con el folio que tocaba |");
  l.push("| Código postal que no existe, uso que no le toca a su régimen | Al timbrar | El rechazo del servicio en palabras |");
  l.push("");
  l.push("El simulador solo revisa el nombre contra el SAT con los RFC de prueba que publica el SAT; con FacturAPI (bloque 11) esa revisión la hace el SAT con cualquier RFC.");
  l.push("");
  return l.join("\n");
}

if (process.argv[1]?.endsWith("reporte.ts")) {
  writeFileSync("docs/matriz-de-pruebas.md", matrizEnTexto());
  console.log("docs/matriz-de-pruebas.md actualizado");
}
