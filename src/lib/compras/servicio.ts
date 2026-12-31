// Persistencia de la identificación de artículos: compras XML, lotes, respuestas, códigos de barras,
// expedientes y métricas. Recibe el cliente de Prisma (app, comandos y pruebas lo usan igual).
// Cada cuenta ve y cambia solo lo suyo: todas las consultas filtran por profesionalId.
import { categoriaDeConceptos } from "../gastos/reglas";
import { createHash } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { IndiceCatalogo } from "../catalogo/indice";
import { buscarClave, CATALOGO_SAT, claveVigente, sugerirClaves } from "../sat/claves";
import { ErrorCompra, leerCompra, type Compra, type Verificador } from "./cfdi-compra";
import { validarGtin } from "./gtin";
import {
  confirmarReventa,
  identificar,
  llaveProveedor,
  preguntaBuscar,
  preguntaTipoProducto,
  responder,
  siguientePaso,
  unidadDirecta,
  type Avance,
  type Conocido,
  type Contexto,
  type EstadoArticulo,
  type FuenteClave,
  type Pregunta,
  type Propuesta,
} from "./identificar";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
type Evidencia = { tipo: string; fecha: string; detalle: string; fuente?: string };

export const RESPONSABLE_REVISION = "Revisión fiscal de Fissa";

/** Pregunta del lote «¿Lo vendes tal como lo compras?» (se guarda en el artículo mientras no se contesta). */
export const PREGUNTA_REVENTA = {
  tipo: "REVENTA",
  texto: "¿Lo vendes tal como lo compras?",
  opciones: [
    { etiqueta: "Sí, igual", valor: "VENTA" },
    { etiqueta: "En otra presentación", valor: "CAMBIO_PRESENTACION" },
    { etiqueta: "Lo transformo", valor: "TRANSFORMACION" },
    { etiqueta: "Solo lo uso en consulta", valor: "USO_INTERNO" },
    { etiqueta: "Ignorarlo: no es para vender", valor: "DESCARTADO" },
  ],
} as const;
export type DecisionLote = (typeof PREGUNTA_REVENTA.opciones)[number]["valor"];

// ───────── Contexto de identificación de una cuenta ─────────

export async function contextoDeCuenta(db: Db | Tx, profesionalId: string, indice: IndiceCatalogo): Promise<Contexto & { recordar(llave: string, c: Conocido): void }> {
  const [articulos, proveedores] = await Promise.all([
    db.articulo.findMany({ where: { profesionalId } }),
    db.articuloProveedor.findMany({ where: { profesionalId } }),
  ]);
  const porId = new Map(articulos.map((a) => [a.id, a]));
  const conocido = (a: (typeof articulos)[number], p?: (typeof proveedores)[number]): Conocido => ({
    articuloId: a.id,
    nombre: a.nombre,
    conceptoId: a.conceptoId,
    claveSat: a.claveSat,
    unidadVenta: a.unidadVenta,
    presentacion: a.presentacion,
    estado: a.estado,
    gtin: a.gtin,
    claveProveedor: p?.claveProveedor ?? null,
    unidadCompra: p?.unidadCompra ?? null,
  });
  const porProveedor = new Map<string, Conocido>();
  for (const p of proveedores) {
    const a = porId.get(p.articuloId);
    if (a) porProveedor.set(p.llave, conocido(a, p));
  }
  const porGtin = new Map(articulos.filter((a) => a.gtin).map((a) => [a.gtin!, conocido(a)]));
  return {
    indice,
    claveVigente,
    descripcionClave: (c) => buscarClave(c)?.descripcion ?? null,
    sugerirClaves: (texto, ambito) => sugerirClaves(texto, { ambito, limite: 8 }),
    porProveedor: (l) => porProveedor.get(l),
    porGtin: (g) => porGtin.get(g),
    recordar: (l, c) => void porProveedor.set(l, c),
  };
}

function evidenciaDeCompra(c: Compra, linea: Compra["conceptos"][number], verificacion: string): Evidencia {
  return {
    tipo: "XML_COMPRA",
    fecha: c.fecha.toISOString(),
    fuente: `CFDI ${c.uuid} · ${c.emisor.rfc}`,
    detalle: `«${linea.descripcion}» · clave ${linea.claveProdServ} · unidad ${linea.claveUnidad}${linea.noIdentificacion ? ` · código del proveedor ${linea.noIdentificacion}` : ""} · ${verificacion === "VERIFICADA" ? "comprobante verificado" : "comprobante sin verificar"}`,
  };
}

/** Abre (o reutiliza) el expediente interno de un artículo. No se delega la investigación al profesional. */
async function abrirExpediente(
  tx: Db | Tx,
  profesionalId: string,
  articuloId: string,
  r: { tipo: "ARTICULO" | "RECLASIFICAR" | "CONCEPTO_NUEVO"; motivo: string },
  descripcion: string,
  conceptoId: string | null,
  indice: IndiceCatalogo,
  evidencia: Evidencia[],
) {
  const abierto = await tx.solicitudRevision.findFirst({ where: { profesionalId, articuloId, estado: "ABIERTA" } });
  if (abierto) return abierto;
  const fuente = conceptoId ? indice.concepto(conceptoId)?.fuente_id : null;
  return tx.solicitudRevision.create({
    data: {
      profesionalId,
      articuloId,
      conceptoId,
      tipo: r.tipo,
      descripcion,
      motivo: r.motivo,
      evidencia: evidencia as Prisma.InputJsonValue,
      fuentes: [fuente, CATALOGO_SAT.origen].filter(Boolean) as Prisma.InputJsonValue,
      responsable: RESPONSABLE_REVISION,
    },
  });
}

function estadoDePropuesta(p: Propuesta): { estado: EstadoArticulo; pregunta: Pregunta | typeof PREGUNTA_REVENTA | null } {
  switch (p.ruta) {
    case "CONFIRMAR_REVENTA":
      return { estado: "PREGUNTA", pregunta: PREGUNTA_REVENTA };
    case "PREGUNTA":
      return { estado: "PREGUNTA", pregunta: p.pregunta ?? null };
    case "REVISION":
      return { estado: "REVISION", pregunta: null };
    case "USO_INTERNO":
      return { estado: "USO_INTERNO", pregunta: null };
    case "DESCARTADO":
      return { estado: "DESCARTADO", pregunta: null };
    default:
      return { estado: "IDENTIFICADO", pregunta: null };
  }
}

// ───────── Importar facturas de compra ─────────

export type ResultadoArchivo =
  | { archivo: string; resultado: "importada"; compraId: string; uuid: string; proveedor: string; conceptos: number; verificacion: string }
  | { archivo: string; resultado: "repetida"; uuid: string }
  | { archivo: string; resultado: "rechazada"; error: string };

export type Resumen = {
  conceptos: number;
  articulos: number; // artículos distintos que tocó la importación
  reutilizados: number; // ya resueltos en la cuenta: ninguna pregunta
  porLote: number; // clave del proveedor coherente: solo falta «¿lo vendes igual?»
  conPregunta: number; // falta un dato del empaque
  aRevision: number; // expediente interno
  serviciosGasto: number; // fletes, servicios: no son mercancía
};

export async function importarCompras(
  db: Db,
  args: { profesionalId: string; rfc: string; indice: IndiceCatalogo; verificador: Verificador; archivos: { nombre: string; contenido: string }[] },
): Promise<{ archivos: ResultadoArchivo[]; resumen: Resumen }> {
  const total: Resumen = { conceptos: 0, articulos: 0, reutilizados: 0, porLote: 0, conPregunta: 0, aRevision: 0, serviciosGasto: 0 };
  const resultados: ResultadoArchivo[] = [];
  const ctx = await contextoDeCuenta(db, args.profesionalId, args.indice);
  const tocados = new Set<string>();

  for (const archivo of args.archivos) {
    let compra: Compra;
    try {
      compra = leerCompra(archivo.contenido, args.rfc);
    } catch (e) {
      resultados.push({ archivo: archivo.nombre, resultado: "rechazada", error: e instanceof ErrorCompra ? e.message : "No se pudo leer el archivo." });
      continue;
    }
    // Cuenta + UUID: una factura repetida nunca se cuenta dos veces
    // Si ya se había subido en Mis gastos (solo suma), aquí se identifican sus artículos sobre la misma compra.
    const existente = await db.compraXml.findUnique({ where: { profesionalId_uuid: { profesionalId: args.profesionalId, uuid: compra.uuid } }, select: { id: true, origen: true } });
    if (existente && existente.origen !== "GASTO") {
      resultados.push({ archivo: archivo.nombre, resultado: "repetida", uuid: compra.uuid });
      continue;
    }
    const verificacion = await args.verificador.verificar(compra);
    if (verificacion === "RECHAZADA") {
      resultados.push({ archivo: archivo.nombre, resultado: "rechazada", error: "El SAT no la reporta vigente: no se usa como evidencia." });
      continue;
    }
    const resumen: Resumen = { conceptos: compra.conceptos.length, articulos: 0, reutilizados: 0, porLote: 0, conPregunta: 0, aRevision: 0, serviciosGasto: 0 };

    const compraId = await db.$transaction(
      async (tx) => {
        const datos = {
          profesionalId: args.profesionalId,
          origen: "PRODUCTOS" as const,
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
          categoria: categoriaDeConceptos(compra.conceptos),
          huella: createHash("sha256").update(archivo.contenido).digest("hex"),
          verificacion,
          verificadaEn: verificacion === "VERIFICADA" ? new Date() : null,
        };
        const c = existente ? await tx.compraXml.update({ where: { id: existente.id }, data: datos }) : await tx.compraXml.create({ data: datos });
        const deEstaCompra = new Set<string>();
        for (const linea of compra.conceptos) {
          const entrada = { descripcion: linea.descripcion, claveProveedor: linea.claveProdServ, unidadCompra: linea.claveUnidad, rfcProveedor: compra.emisor.rfc, sku: linea.noIdentificacion };
          const llave = llaveProveedor(entrada);
          const p = identificar(ctx, entrada);
          const ev = evidenciaDeCompra(compra, linea, verificacion);
          let articuloId = p.articuloId ?? null;

          if (p.ruta === "SERVICIO_GASTO") {
            resumen.serviciosGasto++;
          } else {
            const { estado, pregunta } = estadoDePropuesta(p);
            if (!articuloId) {
              const a = await tx.articulo.create({
                data: {
                  profesionalId: args.profesionalId,
                  conceptoId: p.conceptoId,
                  nombre: linea.descripcion,
                  unidadVenta: p.unidadVenta,
                  claveSat: p.claveSat,
                  estado,
                  motivo: p.motivo,
                  pregunta: pregunta ? (pregunta as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
                  evidencia: [ev] as Prisma.InputJsonValue,
                  edicion: args.indice.edicion,
                },
              });
              articuloId = a.id;
              if (p.ruta === "REVISION" && p.revision) await abrirExpediente(tx, args.profesionalId, a.id, p.revision, linea.descripcion, p.conceptoId, args.indice, [ev]);
            } else {
              const a = await tx.articulo.findFirstOrThrow({ where: { id: articuloId, profesionalId: args.profesionalId } });
              const evidencia = [...((a.evidencia as Evidencia[]) ?? []), ev].slice(-20);
              // El proveedor cambió la clave: se vuelve a resolver (y se guarda por qué)
              const reabrir = p.porque.some((x) => x.includes("cambió la clave"));
              await tx.articulo.update({
                where: { id: a.id },
                data: reabrir
                  ? { evidencia, estado, pregunta: pregunta ? (pregunta as unknown as Prisma.InputJsonValue) : Prisma.DbNull, conceptoId: p.conceptoId, claveSat: p.claveSat, fuenteClave: null, motivo: p.porque[0], version: { increment: 1 } }
                  : { evidencia },
              });
            }
            await tx.articuloProveedor.upsert({
              where: { profesionalId_llave: { profesionalId: args.profesionalId, llave } },
              create: {
                profesionalId: args.profesionalId,
                articuloId,
                llave,
                rfcProveedor: compra.emisor.rfc,
                nombreProveedor: compra.emisor.nombre,
                sku: linea.noIdentificacion,
                descripcion: linea.descripcion,
                claveProveedor: linea.claveProdServ,
                unidadCompra: linea.claveUnidad,
                primeraCompra: compra.fecha,
                ultimaCompra: compra.fecha,
              },
              update: { articuloId, claveProveedor: linea.claveProdServ, descripcion: linea.descripcion, ultimaCompra: compra.fecha },
            });
            ctx.recordar(llave, {
              articuloId,
              nombre: linea.descripcion,
              conceptoId: p.conceptoId,
              claveSat: p.claveSat,
              unidadVenta: p.unidadVenta,
              presentacion: null,
              estado: estado,
              gtin: null,
              claveProveedor: linea.claveProdServ,
              unidadCompra: linea.claveUnidad,
            });
            // Un artículo cuenta una vez por compra en las métricas, aunque venga en varios renglones
            if (!deEstaCompra.has(articuloId)) {
              deEstaCompra.add(articuloId);
              resumen.articulos++;
              if (p.ruta === "LISTO" || p.ruta === "USO_INTERNO" || p.ruta === "DESCARTADO") resumen.reutilizados++;
              else if (p.ruta === "CONFIRMAR_REVENTA") resumen.porLote++;
              else if (p.ruta === "REVISION") resumen.aRevision++;
              else resumen.conPregunta++;
            }
            tocados.add(articuloId);
          }
          await tx.renglonCompra.create({
            data: {
              compraId: c.id,
              profesionalId: args.profesionalId,
              indice: linea.indice,
              descripcion: linea.descripcion,
              claveProdServ: linea.claveProdServ,
              claveUnidad: linea.claveUnidad,
              unidad: linea.unidad,
              noIdentificacion: linea.noIdentificacion,
              cantidad: linea.cantidad,
              costoUnitario: linea.valorUnitario,
              lote: p.ruta === "SERVICIO_GASTO" ? "SERVICIO_GASTO" : (p.conceptoId ?? "SIN_FAMILIA"),
              decision: p.ruta === "SERVICIO_GASTO" ? "SERVICIO_GASTO" : p.ruta === "LISTO" ? "VENTA" : p.ruta === "USO_INTERNO" ? "USO_INTERNO" : p.ruta === "DESCARTADO" ? "DESCARTADO" : "PENDIENTE",
              articuloId,
            },
          });
        }
        await tx.compraXml.update({ where: { id: c.id }, data: { resumen: resumen as unknown as Prisma.InputJsonValue } });
        return c.id;
      },
      { timeout: 60_000 },
    );
    for (const k of Object.keys(total) as (keyof Resumen)[]) if (k !== "articulos") total[k] += resumen[k];
    resultados.push({ archivo: archivo.nombre, resultado: "importada", compraId, uuid: compra.uuid, proveedor: compra.emisor.nombre ?? compra.emisor.rfc, conceptos: compra.conceptos.length, verificacion });
  }
  total.articulos = tocados.size;
  return { archivos: resultados, resumen: total };
}

// ───────── Avance de un artículo ─────────

type ArticuloDb = Awaited<ReturnType<Db["articulo"]["findFirstOrThrow"]>>;

async function proveedorDe(tx: Db | Tx, a: ArticuloDb) {
  return tx.articuloProveedor.findFirst({ where: { articuloId: a.id, profesionalId: a.profesionalId }, orderBy: { ultimaCompra: "desc" } });
}

/** ¿El artículo solo tiene como evidencia una compra sin verificar? Entonces solo sirve para borradores. */
async function soloSinVerificar(tx: Db | Tx, a: ArticuloDb): Promise<boolean> {
  const compras = await tx.renglonCompra.findMany({ where: { articuloId: a.id, profesionalId: a.profesionalId }, select: { compra: { select: { verificacion: true } } } });
  return compras.length > 0 && compras.every((c) => c.compra.verificacion !== "VERIFICADA");
}

/** Guarda el avance, abre expediente si hace falta y, al quedar identificado, lo deja listo para vender. */
async function guardarAvance(tx: Db | Tx, a: ArticuloDb, av: Avance, indice: IndiceCatalogo, quien: string, extra: { precio?: number | null; decisionLote?: DecisionLote } = {}) {
  let estado = av.estado;
  let motivo = av.motivo;
  if (estado === "IDENTIFICADO" && av.fuenteClave === "XML_PROVEEDOR" && (await soloSinVerificar(tx, a))) {
    estado = "BORRADOR";
    motivo = "La compra no se pudo verificar con el SAT: sirve para borradores. Confírmalo con el empaque para poder timbrar.";
  }
  // Si el profesional escribió qué es, ese es su nombre (la descripción del proveedor queda en ArticuloProveedor)
  const nombreDado = typeof (av.respuestas as Record<string, unknown>)?.nombre === "string" ? String((av.respuestas as Record<string, unknown>).nombre).trim().slice(0, 120) : "";
  const cambiaDecision = estado === "IDENTIFICADO" && (a.estado !== "IDENTIFICADO" || a.claveSat !== av.claveSat || a.unidadVenta !== av.unidadVenta);
  const nuevo = await tx.articulo.update({
    where: { id: a.id },
    data: {
      estado,
      motivo,
      ...(nombreDado.length >= 2 ? { nombre: nombreDado.charAt(0).toUpperCase() + nombreDado.slice(1) } : {}),
      conceptoId: av.conceptoId,
      claveSat: av.claveSat,
      fuenteClave: av.fuenteClave,
      unidadVenta: av.unidadVenta,
      pregunta: av.pregunta ? (av.pregunta as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
      respuestas: av.respuestas as Prisma.InputJsonValue,
      alcance: extra.decisionLote === "CAMBIO_PRESENTACION" ? "CAMBIO_PRESENTACION" : av.fuenteClave === "XML_PROVEEDOR" ? "REVENTA_SIN_TRANSFORMAR" : a.alcance,
      edicion: indice.edicion,
      ...(cambiaDecision ? { version: { increment: 1 }, decididoEn: new Date(), decididoPor: quien } : {}),
    },
  });
  if (av.estado === "REVISION" && av.revision) {
    await abrirExpediente(tx, a.profesionalId, a.id, av.revision, a.nombre, av.conceptoId, indice, (a.evidencia as Evidencia[]) ?? []);
  }
  if (estado === "IDENTIFICADO" || estado === "BORRADOR") await asegurarConcepto(tx, nuevo, extra.precio);
  if (estado === "USO_INTERNO" || estado === "DESCARTADO") await tx.conceptoPersonal.updateMany({ where: { articuloId: a.id, profesionalId: a.profesionalId }, data: { activo: false } });
  return nuevo;
}

/**
 * Concepto de venta del artículo. Si ya existe se conserva su precio (el precio de venta anterior);
 * el costo de compra nunca se usa como precio.
 */
async function asegurarConcepto(tx: Db | Tx, a: ArticuloDb, precio?: number | null) {
  const existente = await tx.conceptoPersonal.findFirst({ where: { articuloId: a.id, profesionalId: a.profesionalId } });
  if (existente) {
    await tx.conceptoPersonal.update({
      where: { id: existente.id },
      data: { conceptoId: a.conceptoId, unidad: a.unidadVenta, activo: true, ...(precio !== undefined && precio !== null ? { precio } : {}) },
    });
    return existente.id;
  }
  const orden = await tx.conceptoPersonal.count({ where: { profesionalId: a.profesionalId } });
  const c = await tx.conceptoPersonal.create({
    data: { profesionalId: a.profesionalId, conceptoId: a.conceptoId, articuloId: a.id, nombre: a.nombre, unidad: a.unidadVenta, precio: precio ?? null, orden },
  });
  return c.id;
}

function estadoActual(a: ArticuloDb, prov: { unidadCompra: string | null; claveProveedor: string | null } | null) {
  const p = a.pregunta as Pregunta | null;
  return {
    nombre: a.nombre,
    conceptoId: a.conceptoId,
    claveSat: a.claveSat,
    fuenteClave: a.fuenteClave as FuenteClave | null,
    unidadVenta: a.unidadVenta,
    unidadCompra: prov?.unidadCompra ?? null,
    claveProveedor: prov?.claveProveedor ?? null,
    pregunta: p && "tipo" in p && p.tipo !== ("REVENTA" as string) ? p : null,
    respuestas: (a.respuestas as Record<string, string>) ?? {},
  };
}

export async function responderArticulo(db: Db, args: { profesionalId: string; articuloId: string; valor: string; indice: IndiceCatalogo; quien: string; precio?: number | null }) {
  const a = await db.articulo.findFirstOrThrow({ where: { id: args.articuloId, profesionalId: args.profesionalId } });
  const ctx = await contextoDeCuenta(db, args.profesionalId, args.indice);
  const prov = await proveedorDe(db, a);
  const actual = estadoActual(a, prov);
  if (!actual.pregunta) throw new Error("Este artículo no tiene una pregunta pendiente.");
  const av = responder(ctx, actual, args.valor.trim().slice(0, 200));
  return db.$transaction((tx) => guardarAvance(tx, a, av, args.indice, args.quien, { precio: args.precio }));
}

export const RESPUESTA_RETOMADA = "Ya está en el catálogo: contesta su pregunta en «Por contestar» y queda listo.";

/**
 * Artículos que quedaron «en revisión» con una edición anterior del catálogo: ahora el catálogo cubre todos los
 * productos, así que vuelven a tener su pregunta (casi siempre elegir la clave en el catálogo del SAT) y su
 * expediente se cierra. Es idempotente: sin artículos en revisión no hace nada.
 */
export async function retomarRevisiones(db: Db, profesionalId: string, indice: IndiceCatalogo) {
  const articulos = await db.articulo.findMany({ where: { profesionalId, estado: "REVISION" } });
  if (!articulos.length) return 0;
  const ctx = await contextoDeCuenta(db, profesionalId, indice);
  for (const a of articulos) {
    const prov = await proveedorDe(db, a);
    const previas = (a.respuestas as Record<string, string>) ?? {};
    const yaDijoQueNo = previas.familia === "otro" || Object.values(previas).some((v) => v === "ninguna" || v.startsWith("otra:"));
    const av: Avance = yaDijoQueNo
      ? { estado: "PREGUNTA", conceptoId: null, claveSat: null, fuenteClave: null, unidadVenta: a.unidadVenta, respuestas: { nombre: a.nombre }, pregunta: preguntaBuscar(ctx, a.nombre), motivo: "Falta la clave del SAT." }
      : siguientePaso(ctx, { ...estadoActual(a, prov), conceptoId: null, claveSat: null, fuenteClave: null, respuestas: { nombre: a.nombre } });
    await db.$transaction(async (tx) => {
      await tx.articulo.update({
        where: { id: a.id },
        data: {
          estado: "PREGUNTA",
          conceptoId: av.conceptoId,
          claveSat: av.claveSat,
          fuenteClave: av.fuenteClave,
          pregunta: av.pregunta ? (av.pregunta as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
          respuestas: av.respuestas as Prisma.InputJsonValue,
          motivo: av.motivo,
          edicion: indice.edicion,
        },
      });
      await tx.solicitudRevision.updateMany({
        where: { profesionalId, articuloId: a.id, estado: "ABIERTA" },
        data: { estado: "RESUELTA", respuesta: RESPUESTA_RETOMADA, resueltaPor: RESPONSABLE_REVISION, resueltaEn: new Date() },
      });
    });
  }
  return articulos.length;
}

/** Confirmar el artículo con el empaque: para un borrador sin compra verificada, se hace la pregunta de su familia. */
export async function confirmarConEmpaque(db: Db, args: { profesionalId: string; articuloId: string; indice: IndiceCatalogo }) {
  const a = await db.articulo.findFirstOrThrow({ where: { id: args.articuloId, profesionalId: args.profesionalId, estado: "BORRADOR" } });
  const ctx = await contextoDeCuenta(db, args.profesionalId, args.indice);
  const av = siguientePaso(ctx, { ...estadoActual(a, null), claveSat: null, fuenteClave: null });
  return db.articulo.update({ where: { id: a.id }, data: { estado: "PREGUNTA", pregunta: av.pregunta as unknown as Prisma.InputJsonValue, motivo: "Confirma con el empaque." } });
}

/**
 * «¿Los vendes tal como los compras?» una vez por lote. `excepciones` cambia la respuesta de algunos
 * artículos del lote (uso interno, transformación, cambio de presentación o descartar).
 */
export async function decidirLote(
  db: Db,
  args: { profesionalId: string; articuloIds: string[]; decision: DecisionLote; excepciones?: Record<string, DecisionLote>; precios?: Record<string, number | null>; indice: IndiceCatalogo; quien: string },
) {
  const articulos = await db.articulo.findMany({ where: { id: { in: args.articuloIds }, profesionalId: args.profesionalId, estado: "PREGUNTA" } });
  const ctx = await contextoDeCuenta(db, args.profesionalId, args.indice);
  const conteo: Record<string, number> = {};
  await db.$transaction(
    async (tx) => {
      for (const a of articulos) {
        if ((a.pregunta as { tipo?: string } | null)?.tipo !== "REVENTA") continue;
        const decision = args.excepciones?.[a.id] ?? args.decision;
        conteo[decision] = (conteo[decision] ?? 0) + 1;
        const prov = await proveedorDe(tx, a);
        const actual = estadoActual(a, prov);
        let av: Avance;
        switch (decision) {
          case "VENTA":
            av = confirmarReventa(ctx, { ...actual, unidadVenta: actual.unidadVenta ?? unidadDirecta(prov?.unidadCompra) });
            break;
          case "CAMBIO_PRESENTACION":
            // Mismo producto, otra presentación (compra caja, vende pieza): la clave sigue, la unidad se pregunta
            av = confirmarReventa(ctx, { ...actual, unidadVenta: null });
            break;
          case "TRANSFORMACION":
            // Lo que vende ya no es lo que compró: la clave del proveedor no aplica
            av = siguientePaso(ctx, { ...actual, claveSat: null, fuenteClave: null, conceptoId: null, claveProveedor: null, respuestas: { ...actual.respuestas, reventa: "transformado" } });
            break;
          case "USO_INTERNO":
            av = { ...actual, estado: "USO_INTERNO", pregunta: null, motivo: "Se usa en la consulta: va dentro del precio del servicio." };
            break;
          default:
            av = { ...actual, estado: "DESCARTADO", pregunta: null, motivo: "No lo vendes." };
        }
        await guardarAvance(tx, a, av, args.indice, args.quien, { precio: args.precios?.[a.id], decisionLote: decision });
        await tx.renglonCompra.updateMany({ where: { articuloId: a.id, profesionalId: args.profesionalId, decision: "PENDIENTE" }, data: { decision } });
      }
    },
    { timeout: 60_000 },
  );
  return conteo;
}

// ───────── Códigos de barras y búsqueda por nombre ─────────

export type ResultadoGtin = { ok: true } | { ok: false; error: string };

/** Vincula un código de barras a la presentación que se vende, una sola vez y con evidencia. */
export async function vincularGtin(db: Db, args: { profesionalId: string; articuloId: string; gtin: string; quien: string }): Promise<ResultadoGtin> {
  const v = validarGtin(args.gtin);
  if (!v.valido) return { ok: false, error: v.error };
  const a = await db.articulo.findFirst({ where: { id: args.articuloId, profesionalId: args.profesionalId } });
  if (!a) return { ok: false, error: "Ese artículo no es de tu cuenta." };
  const otro = await db.articulo.findFirst({ where: { profesionalId: args.profesionalId, gtin: v.gtin, NOT: { id: a.id } } });
  if (otro) return { ok: false, error: `Ese código ya está vinculado a «${otro.nombre}». Un código identifica una sola presentación.` };
  if (a.gtin && a.gtin !== v.gtin) return { ok: false, error: `Este artículo ya tiene el código ${a.gtin}. Si es otra presentación, agrégala como artículo aparte.` };
  const evidencia = [...((a.evidencia as Evidencia[]) ?? []), { tipo: "GTIN", fecha: new Date().toISOString(), detalle: `Código ${v.gtin} vinculado por ${args.quien}` }];
  await db.articulo.update({ where: { id: a.id }, data: { gtin: v.gtin, evidencia } });
  return { ok: true };
}

/** Un artículo nuevo por nombre o por código de barras (sin compra): empieza con su pregunta. */
export async function nuevoArticulo(db: Db, args: { profesionalId: string; nombre: string; gtin?: string | null; indice: IndiceCatalogo }) {
  const ctx = await contextoDeCuenta(db, args.profesionalId, args.indice);
  const gtin = args.gtin ? validarGtin(args.gtin) : null;
  if (gtin && !gtin.valido) throw new Error(gtin.error);
  const p = identificar(ctx, { descripcion: args.nombre, gtin: gtin?.valido ? gtin.gtin : null });
  if (p.articuloId) return { articuloId: p.articuloId, propuesta: p, nuevo: false };
  // Lo escribió el profesional: si el catálogo no lo reconoce, no se le vuelve a pedir el nombre (salvo un
  // código de barras desconocido, que no dice qué es) y se le pregunta qué tipo de producto es.
  const respuestas: Record<string, string> = {};
  if (!gtin?.valido && p.ruta === "PREGUNTA" && p.pregunta?.tipo === "NOMBRE") {
    respuestas.nombre = args.nombre.trim().slice(0, 200);
    p.pregunta = preguntaTipoProducto(ctx, respuestas.nombre);
    p.motivo = "Falta saber qué tipo de producto es.";
  }
  const { estado, pregunta } = estadoDePropuesta(p);
  const a = await db.articulo.create({
    data: {
      profesionalId: args.profesionalId,
      conceptoId: p.conceptoId,
      nombre: args.nombre.trim().slice(0, 200),
      estado,
      motivo: p.motivo,
      pregunta: pregunta ? (pregunta as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
      respuestas,
      evidencia: [{ tipo: "NOMBRE", fecha: new Date().toISOString(), detalle: `Escrito por el profesional: «${args.nombre.trim()}»` }],
      edicion: args.indice.edicion,
      gtin: gtin?.valido ? gtin.gtin : null,
    },
  });
  if (p.ruta === "REVISION" && p.revision) await abrirExpediente(db, args.profesionalId, a.id, p.revision, a.nombre, p.conceptoId, args.indice, []);
  return { articuloId: a.id, propuesta: p, nuevo: true };
}

// ───────── Expedientes ─────────

/**
 * Fissa resuelve un expediente: deja el artículo identificado con la clave decidida, guarda la
 * decisión para reutilizarla mientras los hechos sigan iguales y lo notifica al profesional.
 */
export async function resolverExpediente(
  db: Db,
  args: { solicitudId: string; responsable: string; conceptoId: string; claveSat: string; unidadVenta: string; respuesta: string; indice: IndiceCatalogo },
) {
  const s = await db.solicitudRevision.findUniqueOrThrow({ where: { id: args.solicitudId } });
  if (s.estado !== "ABIERTA") throw new Error("El expediente ya está cerrado.");
  const cat = args.indice.concepto(args.conceptoId);
  if (!cat || cat.tipo !== "PRODUCTO") throw new Error("Elige un producto del catálogo.");
  if (args.claveSat === "01010101") throw new Error("No se usa la clave genérica para cerrar un expediente.");
  if (!claveVigente(args.claveSat)) throw new Error("La clave no existe en el catálogo del SAT vigente.");
  return db.$transaction(async (tx) => {
    if (s.articuloId) {
      const a = await tx.articulo.findUniqueOrThrow({ where: { id: s.articuloId } });
      const evidencia = [...((a.evidencia as Evidencia[]) ?? []), { tipo: "EXPEDIENTE", fecha: new Date().toISOString(), detalle: args.respuesta, fuente: args.responsable }];
      const nuevo = await tx.articulo.update({
        where: { id: a.id },
        data: {
          estado: "IDENTIFICADO",
          conceptoId: args.conceptoId,
          claveSat: args.claveSat,
          unidadVenta: args.unidadVenta,
          fuenteClave: "REVISION",
          motivo: `Resuelto por Fissa: ${args.respuesta}`,
          pregunta: Prisma.DbNull,
          evidencia,
          edicion: args.indice.edicion,
          version: { increment: 1 },
          decididoEn: new Date(),
          decididoPor: args.responsable,
        },
      });
      await asegurarConcepto(tx, nuevo);
    }
    return tx.solicitudRevision.update({
      where: { id: s.id },
      data: {
        estado: "RESUELTA",
        respuesta: args.respuesta,
        resueltaPor: args.responsable,
        resueltaEn: new Date(),
        decision: { conceptoId: args.conceptoId, claveSat: args.claveSat, unidadVenta: args.unidadVenta, edicion: args.indice.edicion },
      },
    });
  });
}

// ───────── Métricas ─────────

export async function metricas(db: Db, profesionalId?: string) {
  const compras = await db.compraXml.findMany({ where: profesionalId ? { profesionalId } : {}, select: { resumen: true, verificacion: true } });
  const suma: Resumen & { compras: number; sinVerificar: number } = { compras: compras.length, sinVerificar: 0, conceptos: 0, articulos: 0, reutilizados: 0, porLote: 0, conPregunta: 0, aRevision: 0, serviciosGasto: 0 };
  for (const c of compras) {
    const r = c.resumen as Partial<Resumen>;
    if (c.verificacion !== "VERIFICADA") suma.sinVerificar++;
    for (const k of ["conceptos", "articulos", "reutilizados", "porLote", "conPregunta", "aRevision", "serviciosGasto"] as const) suma[k] += r[k] ?? 0;
  }
  const estados = await db.articulo.groupBy({ by: ["estado"], where: profesionalId ? { profesionalId } : {}, _count: true });
  return { ...suma, estados: Object.fromEntries(estados.map((e) => [e.estado, e._count])) as Partial<Record<EstadoArticulo, number>> };
}
