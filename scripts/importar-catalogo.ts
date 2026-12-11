// Bloque 2: importa la hoja del catálogo fiscal a ConceptoMaestro y ReglaFiscal.
//
// Uso:
//   npm run catalogo:importar                      (usa data/catalogo-fiscal/*.json)
//   npm run catalogo:importar -- --catalogo hoja-catalogo.csv --reglas hoja-reglas.csv
//   npm run catalogo:importar -- --revisar         (solo valida, no escribe)
//
// Para actualizar: edita la hoja, descarga cada pestaña como CSV y córrelo con esos archivos.
// Las filas que desaparecen de la hoja se desactivan (no se borran: los profesionales pueden usarlas).

import "dotenv/config";
import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { leerCsv, parseCatalogo, parseReglas, type ErrorFila } from "../src/lib/fiscal/catalogo-parser";

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function leerFilas(ruta: string) {
  const contenido = readFileSync(resolve(ruta), "utf8");
  if (extname(ruta).toLowerCase() === ".csv") return leerCsv(contenido);
  const json = JSON.parse(contenido);
  return Array.isArray(json) ? json : json.filas;
}

function reportar(nombre: string, errores: ErrorFila[]) {
  for (const e of errores) console.error(`  ✗ ${nombre}, fila ${e.fila}: ${e.mensaje}`);
}

async function main() {
  const rutaCatalogo = argumento("catalogo") ?? "data/catalogo-fiscal/catalogo.json";
  const rutaReglas = argumento("reglas") ?? "data/catalogo-fiscal/reglas.json";
  const soloRevisar = process.argv.includes("--revisar");

  const catalogo = parseCatalogo(leerFilas(rutaCatalogo));
  const reglas = parseReglas(leerFilas(rutaReglas));

  if (catalogo.errores.length || reglas.errores.length) {
    console.error("La hoja tiene errores; no se importó nada:");
    reportar("Catálogo", catalogo.errores);
    reportar("Reglas al facturar", reglas.errores);
    process.exit(1);
  }

  const porVerificar = catalogo.registros.filter((c) => c.confianza === "POR_VERIFICAR").length;
  console.log(
    `Catálogo: ${catalogo.registros.length} conceptos (${porVerificar} por verificar). ` +
      `Reglas: ${reglas.registros.length}.`,
  );
  if (soloRevisar) {
    console.log("Revisión correcta. No se escribió nada (--revisar).");
    return;
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const resumen = await db.$transaction(async (tx) => {
      let nuevos = 0;
      for (const c of catalogo.registros) {
        const existe = await tx.conceptoMaestro.findUnique({
          where: { profesion_concepto: { profesion: c.profesion, concepto: c.concepto } },
          select: { id: true },
        });
        if (!existe) nuevos++;
        await tx.conceptoMaestro.upsert({
          where: { profesion_concepto: { profesion: c.profesion, concepto: c.concepto } },
          create: { ...c, activo: true },
          update: { ...c, activo: true },
        });
      }
      const desactivados = await tx.conceptoMaestro.updateMany({
        where: {
          activo: true,
          NOT: { OR: catalogo.registros.map((c) => ({ profesion: c.profesion, concepto: c.concepto })) },
        },
        data: { activo: false },
      });

      for (const r of reglas.registros) {
        await tx.reglaFiscal.upsert({
          where: { clave: r.clave },
          create: { ...r, activa: true },
          update: { ...r, activa: true },
        });
      }
      const reglasDesactivadas = await tx.reglaFiscal.updateMany({
        where: { activa: true, clave: { notIn: reglas.registros.map((r) => r.clave) } },
        data: { activa: false },
      });
      return { nuevos, desactivados: desactivados.count, reglasDesactivadas: reglasDesactivadas.count };
    });
    console.log(
      `Importado. Conceptos nuevos: ${resumen.nuevos}; desactivados: ${resumen.desactivados}; ` +
        `reglas desactivadas: ${resumen.reglasDesactivadas}.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
