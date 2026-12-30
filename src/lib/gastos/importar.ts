// Mis gastos: sube XML sueltos o el ZIP que se descarga del portal del SAT («facturas recibidas»).
// Cada factura se lee con el mismo lector seguro de las compras y se guarda solo lo necesario (no el archivo).
// Una factura ya subida (aquí o en Mis productos) no se cuenta dos veces.
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import type { PrismaClient } from "@/generated/prisma/client";
import { ErrorCompra, leerCompra, type Verificador } from "@/lib/compras/cfdi-compra";
import { LIMITE_BYTES } from "@/lib/compras/xml-seguro";
import { CATEGORIAS, categoriaDeConceptos } from "./reglas";

export const MAX_FACTURAS = 300;
export const MAX_SUBIDA = 9 * 1024 * 1024;

export type ArchivoGasto = { nombre: string; contenido: string };
export type ResultadoGasto =
  | { archivo: string; resultado: "sumada"; proveedor: string; total: number; categoria: string }
  | { archivo: string; resultado: "repetida" }
  | { archivo: string; resultado: "rechazada"; error: string };

/** Saca los XML de lo que se subió: archivos .xml y ZIP (sin carpetas raras ni archivos enormes). */
export async function xmlDeLaSubida(archivos: File[]): Promise<{ leidos: ArchivoGasto[]; rechazados: ResultadoGasto[] }> {
  const leidos: ArchivoGasto[] = [];
  const rechazados: ResultadoGasto[] = [];
  const nombre = (n: string) => n.split("/").pop()!.slice(0, 120);
  for (const f of archivos) {
    if (/\.xml$/i.test(f.name)) {
      if (f.size > LIMITE_BYTES) rechazados.push({ archivo: nombre(f.name), resultado: "rechazada", error: "Pasa de 4 MB." });
      else leidos.push({ nombre: nombre(f.name), contenido: await f.text() });
    } else if (/\.zip$/i.test(f.name)) {
      let dentro: Record<string, Uint8Array>;
      let grandes = 0;
      try {
        // El filtro decide antes de descomprimir: solo XML de tamaño razonable y no más de los permitidos.
        let cuantos = 0;
        dentro = unzipSync(new Uint8Array(await f.arrayBuffer()), {
          filter: (a) => {
            if (!/\.xml$/i.test(a.name) || a.name.includes("__MACOSX")) return false;
            if (a.originalSize > LIMITE_BYTES) return (grandes++, false);
            return ++cuantos <= MAX_FACTURAS;
          },
        });
      } catch {
        rechazados.push({ archivo: nombre(f.name), resultado: "rechazada", error: "No pudimos abrir el ZIP. Descárgalo otra vez del SAT." });
        continue;
      }
      const xmls = Object.entries(dentro);
      if (!xmls.length) rechazados.push({ archivo: nombre(f.name), resultado: "rechazada", error: "El ZIP no trae archivos XML." });
      if (grandes) rechazados.push({ archivo: nombre(f.name), resultado: "rechazada", error: `${grandes} archivo(s) del ZIP pasan de 4 MB y no se leyeron.` });
      for (const [n, bytes] of xmls) leidos.push({ nombre: nombre(n), contenido: new TextDecoder().decode(bytes) });
    } else {
      rechazados.push({ archivo: nombre(f.name), resultado: "rechazada", error: "Sube archivos .xml o un .zip con tus XML." });
    }
  }
  return { leidos, rechazados };
}

export async function importarGastos(
  db: PrismaClient,
  args: { profesionalId: string; rfc: string; verificador: Verificador; archivos: ArchivoGasto[] },
): Promise<ResultadoGasto[]> {
  const resultados: ResultadoGasto[] = [];
  for (const archivo of args.archivos.slice(0, MAX_FACTURAS)) {
    let compra;
    try {
      compra = leerCompra(archivo.contenido, args.rfc);
    } catch (e) {
      const error =
        e instanceof ErrorCompra && e.codigo === "tipo"
          ? "No es una factura de ingreso (es una nota de crédito, un pago o una nómina): no se suma como gasto."
          : e instanceof ErrorCompra && e.codigo === "receptor-ajeno"
            ? "Está a nombre de otro RFC: solo cuentan tus gastos a tu nombre."
            : e instanceof ErrorCompra
              ? e.message
              : "No se pudo leer el archivo.";
      resultados.push({ archivo: archivo.nombre, resultado: "rechazada", error });
      continue;
    }
    const existe = await db.compraXml.findUnique({ where: { profesionalId_uuid: { profesionalId: args.profesionalId, uuid: compra.uuid } }, select: { id: true } });
    if (existe) {
      resultados.push({ archivo: archivo.nombre, resultado: "repetida" });
      continue;
    }
    const verificacion = await args.verificador.verificar(compra);
    if (verificacion === "RECHAZADA") {
      resultados.push({ archivo: archivo.nombre, resultado: "rechazada", error: "El SAT no la reporta vigente (puede estar cancelada): no se suma." });
      continue;
    }
    const categoria = categoriaDeConceptos(compra.conceptos);
    try {
      await db.compraXml.create({
        data: {
          profesionalId: args.profesionalId,
          origen: "GASTO",
          uuid: compra.uuid,
          emisorRfc: compra.emisor.rfc,
          emisorNombre: compra.emisor.nombre,
          receptorRfc: compra.receptor.rfc,
          fecha: compra.fecha,
          total: compra.total,
          subtotal: compra.subtotal,
          iva: compra.iva,
          formaPago: compra.formaPago,
          metodoPago: compra.metodoPago,
          usoCfdi: compra.usoCfdi,
          categoria,
          huella: createHash("sha256").update(archivo.contenido).digest("hex"),
          verificacion,
          verificadaEn: verificacion === "VERIFICADA" ? new Date() : null,
        },
      });
    } catch (e) {
      // Dos subidas al mismo tiempo con la misma factura: gana una y la otra cuenta como repetida.
      if ((e as { code?: string }).code === "P2002") {
        resultados.push({ archivo: archivo.nombre, resultado: "repetida" });
        continue;
      }
      throw e;
    }
    resultados.push({ archivo: archivo.nombre, resultado: "sumada", proveedor: compra.emisor.nombre ?? compra.emisor.rfc, total: compra.total, categoria: CATEGORIAS[categoria] });
  }
  return resultados;
}
