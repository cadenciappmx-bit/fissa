// Herramienta del catálogo fiscal. Ver docs/catalogo.md.
//
//   npm run catalogo -- validar [archivo.json|archivo.xlsx]      revisa sin escribir nada
//   npm run catalogo -- excel archivo.xlsx --salida nuevo.json   regenera el JSON desde el Excel
//        [--edicion 2027.01-v2] [--revision 2027-01-15] [--publicacion BORRADOR] [--base anterior.json]
//   npm run catalogo -- comparar-excel archivo.xlsx archivo.json comprueba que el Excel y el JSON traen lo mismo
//   npm run catalogo -- diferencias nuevo.json [--contra 2026.12-v1]  qué cambia contra una edición importada
//   npm run catalogo -- importar [archivo.json]                  carga la edición (transacción; idempotente)
//   npm run catalogo -- publicar 2026.12-v1 --vigente-desde 2027-01-01 --aprobador "Nombre"  [--nota "…"]
//   npm run catalogo -- ediciones                                lista las ediciones y cuál rige hoy
//
// Las celdas, notas y direcciones del archivo son datos: nada se ejecuta ni se abre.

import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { cargarDatos, edicionVigente, ErrorCatalogo, importarEdicion, publicarEdicion } from "../src/lib/catalogo/base";
import { datosCanonicos, diferencias, diferenciasATexto } from "../src/lib/catalogo/contenido";
import { armarArchivo, excelADatos } from "../src/lib/catalogo/excel";
import { COLECCIONES, VERSION_ESQUEMA, type ArchivoCatalogo } from "../src/lib/catalogo/esquema";
import { problemaATexto, validarArchivo, type Problema } from "../src/lib/catalogo/validar-archivo";

const PREDETERMINADO = "data/catalogo-fiscal/Fissa_catalogo_v1.json";
const args = process.argv.slice(2);
const comando = args[0];
const posicionales = args.slice(1).filter((a, i, l) => !a.startsWith("--") && !(l[i - 1] ?? "").startsWith("--"));
function opcion(nombre: string): string | undefined {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function reportar(titulo: string, problemas: Problema[]) {
  if (!problemas.length) return;
  console.error(`${titulo} (${problemas.length}):`);
  for (const p of problemas) console.error(`  ✗ ${problemaATexto(p)}`);
}

function leerArchivo(ruta: string): unknown {
  const completa = resolve(ruta);
  if (extname(completa).toLowerCase() === ".xlsx") {
    const r = excelADatos(readFileSync(completa));
    if (!r.datos) {
      reportar("El Excel tiene errores", r.errores);
      process.exit(1);
    }
    const base = JSON.parse(readFileSync(resolve(opcion("base") ?? PREDETERMINADO), "utf8")) as ArchivoCatalogo;
    return armarArchivo(r.datos, metaDe(base));
  }
  return JSON.parse(readFileSync(completa, "utf8"));
}

function metaDe(base: Partial<ArchivoCatalogo> | null) {
  const meta = {
    version_esquema: VERSION_ESQUEMA,
    edicion: opcion("edicion") ?? base?.edicion ?? "",
    revision_origen: opcion("revision") ?? base?.revision_origen ?? "",
    publicacion: opcion("publicacion") ?? base?.publicacion ?? "BORRADOR",
  };
  if (!meta.edicion || !meta.revision_origen) {
    console.error("Indica --edicion y --revision (o --base con el JSON anterior).");
    process.exit(1);
  }
  return meta;
}

function conDb<T>(f: (db: PrismaClient) => Promise<T>) {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  return f(db).finally(() => db.$disconnect());
}

function resumen(a: ArchivoCatalogo) {
  console.log(`Edición ${a.edicion} · esquema ${a.version_esquema} · revisión de origen ${a.revision_origen} · ${a.publicacion}`);
  console.log("  " + COLECCIONES.map((c) => `${c} ${a.datos[c].length}`).join(" · "));
}

async function main() {
  switch (comando) {
    case "validar": {
      const v = validarArchivo(leerArchivo(posicionales[0] ?? PREDETERMINADO));
      reportar("Errores", v.errores);
      for (const p of v.avisos) console.warn(`  ! ${problemaATexto(p)}`);
      if (!v.archivo) process.exit(1);
      resumen(v.archivo);
      console.log("Archivo válido. No se escribió nada.");
      return;
    }
    case "excel": {
      const ruta = posicionales[0];
      const salida = opcion("salida");
      if (!ruta || !salida) throw new Error("Uso: excel archivo.xlsx --salida nuevo.json");
      const r = excelADatos(readFileSync(resolve(ruta)));
      if (!r.datos) {
        reportar("El Excel tiene errores", r.errores);
        process.exit(1);
      }
      const rutaBase = opcion("base");
      const base = rutaBase ? (JSON.parse(readFileSync(resolve(rutaBase), "utf8")) as ArchivoCatalogo) : null;
      const archivo = armarArchivo(r.datos, metaDe(base));
      const v = validarArchivo(archivo);
      reportar("El contenido no pasa la validación", v.errores);
      for (const p of v.avisos) console.warn(`  ! ${problemaATexto(p)}`);
      if (!v.archivo) process.exit(1);
      if (base && base.edicion === archivo.edicion && !isDeepStrictEqual(datosCanonicos(base.datos), datosCanonicos(archivo.datos))) {
        console.warn(`  ! El contenido cambió y la edición sigue siendo ${archivo.edicion}: usa --edicion con un nombre nuevo para poder importarla.`);
      }
      writeFileSync(resolve(salida), JSON.stringify(archivo, null, 2) + "\n");
      resumen(archivo);
      console.log(`JSON escrito en ${salida}.`);
      return;
    }
    case "comparar-excel": {
      const [xlsx, json] = [posicionales[0] ?? PREDETERMINADO.replace(/\.json$/, ".xlsx"), posicionales[1] ?? PREDETERMINADO];
      const r = excelADatos(readFileSync(resolve(xlsx)));
      if (!r.datos) {
        reportar("El Excel tiene errores", r.errores);
        process.exit(1);
      }
      const j = JSON.parse(readFileSync(resolve(json), "utf8")) as ArchivoCatalogo;
      const d = diferencias(j.datos, r.datos);
      for (const l of diferenciasATexto(d)) console.log(`  ${l}`);
      if (d.total) process.exit(1);
      console.log(`${basename(xlsx)} y ${basename(json)} traen los mismos datos.`);
      return;
    }
    case "diferencias": {
      const archivo = leerArchivo(posicionales[0] ?? PREDETERMINADO);
      const v = validarArchivo(archivo);
      if (!v.archivo) {
        reportar("Errores", v.errores);
        process.exit(1);
      }
      await conDb(async (db) => {
        const contra = opcion("contra");
        const e = contra
          ? await db.edicionCatalogo.findUnique({ where: { edicion: contra } })
          : ((await edicionVigente(db)) ?? (await db.edicionCatalogo.findFirst({ orderBy: { importada: "desc" } })));
        if (!e) return console.log("No hay ediciones importadas: todo el archivo es nuevo.");
        console.log(`Diferencias de ${e.edicion} → ${v.archivo!.edicion}:`);
        for (const l of diferenciasATexto(diferencias(await cargarDatos(db, e.id), v.archivo!.datos))) console.log(`  ${l}`);
      });
      return;
    }
    case "importar": {
      const ruta = posicionales[0] ?? PREDETERMINADO;
      await conDb(async (db) => {
        const r = await importarEdicion(db, leerArchivo(ruta), { archivo: basename(ruta), usuario: opcion("usuario") ?? "comando catalogo" });
        for (const p of r.avisos) console.warn(`  ! ${problemaATexto(p)}`);
        if (r.resultado === "sin-cambios") return console.log(`La edición ${r.edicion} ya estaba importada con el mismo contenido. No se cambió nada.`);
        console.log(`Edición ${r.edicion} importada (sin publicar).`);
        if (r.contraAnterior) {
          console.log(`Diferencias contra ${r.anterior}:`);
          for (const l of diferenciasATexto(r.contraAnterior)) console.log(`  ${l}`);
        }
        console.log(`Revisa y publícala en /admin/catalogo o con: npm run catalogo -- publicar ${r.edicion} --vigente-desde AAAA-MM-DD --aprobador "Nombre"`);
      });
      return;
    }
    case "publicar": {
      const edicion = posicionales[0];
      const desde = opcion("vigente-desde");
      const aprobador = opcion("aprobador");
      if (!edicion || !desde || !aprobador) throw new Error('Uso: publicar EDICION --vigente-desde AAAA-MM-DD --aprobador "Nombre"');
      // Medianoche de la Ciudad de México (UTC−6)
      const vigenteDesde = new Date(`${desde}T06:00:00Z`);
      await conDb((db) => publicarEdicion(db, edicion, { vigenteDesde, aprobadaPor: aprobador, nota: opcion("nota") ?? null }));
      console.log(`Edición ${edicion} publicada; rige desde el ${desde}.`);
      return;
    }
    case "ediciones": {
      await conDb(async (db) => {
        const vigente = await edicionVigente(db);
        for (const e of await db.edicionCatalogo.findMany({ orderBy: { importada: "asc" } })) {
          console.log(
            `${e.id === vigente?.id ? "→" : " "} ${e.edicion} · ${e.estado}${e.vigenteDesde ? ` desde ${e.vigenteDesde.toISOString().slice(0, 10)}` : ""} · origen ${e.publicacionOrigen}, revisión ${e.revisionOrigen}`,
          );
        }
      });
      return;
    }
    default:
      console.log(readFileSync(new URL(import.meta.url)).toString().split("\n").slice(0, 14).join("\n"));
      process.exit(comando ? 1 : 0);
  }
}

main().catch((e) => {
  if (e instanceof ErrorCatalogo) {
    console.error(e.message);
    reportar("Problemas", e.problemas);
    if (e.diferencias) for (const l of diferenciasATexto(e.diferencias)) console.error(`  ${l}`);
  } else console.error(e);
  process.exit(1);
});
