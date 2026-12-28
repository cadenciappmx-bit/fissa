// Catálogo en la base de datos: importar (transaccional e idempotente), cargar, publicar y elegir la
// edición vigente. Recibe el cliente de Prisma para usarse igual desde la app, los comandos y las pruebas.
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { calcularHuella, diferencias, type Diferencias } from "./contenido";
import type { ArchivoCatalogo, DatosCatalogo } from "./esquema";
import { problemaATexto, validarArchivo, type Problema } from "./validar-archivo";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export class ErrorCatalogo extends Error {
  constructor(
    mensaje: string,
    readonly problemas: Problema[] = [],
    readonly diferencias: Diferencias | null = null,
  ) {
    super(mensaje);
  }
}

export type ResultadoImportacion =
  | { resultado: "importada"; edicionId: string; edicion: string; huella: string; avisos: Problema[]; contraAnterior: Diferencias | null; anterior: string | null }
  | { resultado: "sin-cambios"; edicionId: string; edicion: string; huella: string; avisos: Problema[] };

/**
 * Importa una edición. Si ya existe con el mismo contenido no escribe nada; si existe con contenido
 * distinto se detiene (hace falta una edición nueva). Todo va en una transacción: un error no deja nada.
 * Nunca borra ediciones ni registros existentes.
 */
export async function importarEdicion(
  db: Db,
  entrada: unknown,
  opciones: { archivo?: string; usuario: string; despuesDeCrear?: (tx: Tx) => Promise<void> },
): Promise<ResultadoImportacion> {
  const v = validarArchivo(entrada);
  if (!v.archivo) throw new ErrorCatalogo(`El archivo tiene ${v.errores.length} errores; no se importó nada.`, v.errores);
  const a = v.archivo;
  const huella = calcularHuella(a);

  const existente = await db.edicionCatalogo.findUnique({ where: { edicion: a.edicion } });
  if (existente) {
    if (existente.huella === huella) {
      return { resultado: "sin-cambios", edicionId: existente.id, edicion: a.edicion, huella, avisos: v.avisos };
    }
    const d = diferencias(await cargarDatos(db, existente.id), a.datos);
    throw new ErrorCatalogo(
      `La edición ${a.edicion} ya existe con otro contenido. Para cambiar el catálogo crea una edición nueva (cambia «edicion» en el archivo).`,
      [],
      d,
    );
  }

  const anterior = await db.edicionCatalogo.findFirst({ orderBy: { importada: "desc" } });
  const contraAnterior = anterior ? diferencias(await cargarDatos(db, anterior.id), a.datos) : null;

  const edicionId = await db.$transaction(
    async (tx) => {
      const e = await tx.edicionCatalogo.create({
        data: {
          edicion: a.edicion,
          versionEsquema: a.version_esquema,
          revisionOrigen: a.revision_origen,
          publicacionOrigen: a.publicacion,
          huella,
          conteos: a.conteos,
          archivo: opciones.archivo ?? null,
        },
      });
      await escribirDatos(tx, e.id, a.datos);
      await tx.bitacoraCatalogo.create({
        data: {
          usuario: opciones.usuario,
          accion: "IMPORTAR",
          edicion: a.edicion,
          entidad: "EdicionCatalogo",
          entidadId: e.id,
          detalle: { huella, conteos: a.conteos, archivo: opciones.archivo ?? null, avisos: v.avisos.map(problemaATexto) },
        },
      });
      if (opciones.despuesDeCrear) await opciones.despuesDeCrear(tx);
      return e.id;
    },
    { timeout: 60_000 },
  );
  return { resultado: "importada", edicionId, edicion: a.edicion, huella, avisos: v.avisos, contraAnterior, anterior: anterior?.edicion ?? null };
}

async function escribirDatos(tx: Tx, edicionId: string, d: DatosCatalogo) {
  const e = { edicionId };
  await tx.catFuente.createMany({ data: d.Fuentes.map((r, posicion) => ({ ...e, posicion, fuenteId: r.fuente_id, referencia: r.referencia, url: r.url })) });
  await tx.catProfesion.createMany({ data: d.Profesiones.map((r, posicion) => ({ ...e, posicion, profesionId: r.profesion_id, nombre: r.nombre })) });
  await tx.catPerfil.createMany({
    data: d.Perfiles.map((r, posicion) => ({
      ...e,
      posicion,
      perfilId: r.perfil_id,
      descripcion: r.descripcion,
      claveSat: r.clave_sat,
      unidadBase: r.unidad_base,
      factorBase: r.factor_base,
      tasaBase: r.tasa_base === null ? null : String(r.tasa_base),
      control: r.control,
      descripcionSat: r.descripcion_sat,
    })),
  });
  await tx.catConcepto.createMany({
    data: d.Maestro.map((r, posicion) => ({
      ...e,
      posicion,
      conceptoId: r.concepto_id,
      nombre: r.nombre,
      tipo: r.tipo,
      perfilId: r.perfil_id,
      estado: r.estado,
      revision: r.revision,
      accion: r.accion,
      grupoOrigen: r.grupo_origen,
      filaOrigen: r.fila_origen,
      confianzaOrigen: r.confianza_origen,
      fundamento: r.fundamento,
      fuenteId: r.fuente_id,
      baseId: r.base_id,
      notaId: r.nota_id,
      satId: r.sat_id,
      nota: r.nota,
    })),
  });
  await tx.catProducto.createMany({
    data: d.Productos.map((r, posicion) => ({ ...e, posicion, conceptoId: r.concepto_id, pregunta: r.pregunta, datosRequeridos: r.datos_requeridos, criterio: r.criterio })),
  });
  await tx.catOpcion.createMany({
    data: d.Opciones.map((r, posicion) => ({ ...e, posicion, conceptoId: r.concepto_id, claveSat: r.clave_sat, descripcionSat: r.descripcion_sat, uso: r.uso })),
  });
  await tx.catPlantilla.createMany({
    data: d.Plantillas.map((r, posicion) => ({ ...e, posicion, profesionId: r.profesion_id, conceptoId: r.concepto_id, orden: r.orden, origen: r.origen })),
  });
  await tx.catInsumo.createMany({
    data: d.Insumos.map((r, posicion) => ({
      ...e,
      posicion,
      insumoId: r.insumo_id,
      nombre: r.nombre,
      ambito: r.ambito,
      accion: r.accion,
      condicion: r.condicion,
      filaOrigen: r.fila_origen,
      confianzaOrigen: r.confianza_origen,
      fundamento: r.fundamento,
      fuenteId: r.fuente_id,
      baseId: r.base_id,
      notaId: r.nota_id,
      satId: r.sat_id,
      nota: r.nota,
      ivaOrigen: r.iva_origen,
    })),
  });
  await tx.catRegla.createMany({
    data: d.Reglas.map((r, posicion) => ({
      ...e,
      posicion,
      reglaId: r.regla_id,
      tema: r.tema,
      situacion: r.situacion,
      accion: r.accion,
      fundamento: r.fundamento,
      confianzaOrigen: r.confianza_origen,
      filaOrigen: r.fila_origen,
      fuenteId: r.fuente_id,
      baseId: r.base_id,
      detalleId: r.detalle_id,
    })),
  });
}

/** Los datos de una edición con la misma forma del archivo. */
export async function cargarDatos(db: Db | Tx, edicionId: string): Promise<DatosCatalogo> {
  const w = { where: { edicionId } };
  const [fuentes, profesiones, perfiles, conceptos, productos, opciones, plantillas, insumos, reglas] = await Promise.all([
    db.catFuente.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catProfesion.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catPerfil.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catConcepto.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catProducto.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catOpcion.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catPlantilla.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catInsumo.findMany({ ...w, orderBy: { posicion: "asc" } }),
    db.catRegla.findMany({ ...w, orderBy: { posicion: "asc" } }),
  ]);
  return {
    Fuentes: fuentes.map((r) => ({ fuente_id: r.fuenteId, referencia: r.referencia, url: r.url })),
    Profesiones: profesiones.map((r) => ({ profesion_id: r.profesionId, nombre: r.nombre })),
    Perfiles: perfiles.map((r) => ({
      perfil_id: r.perfilId,
      descripcion: r.descripcion,
      clave_sat: r.claveSat,
      unidad_base: r.unidadBase ?? "",
      factor_base: r.factorBase ?? "",
      tasa_base: r.tasaBase === null ? null : Number(r.tasaBase),
      control: r.control,
      descripcion_sat: r.descripcionSat,
    })),
    Maestro: conceptos.map((r) => ({
      concepto_id: r.conceptoId,
      nombre: r.nombre,
      tipo: r.tipo as "SERVICIO" | "PRODUCTO",
      perfil_id: r.perfilId,
      estado: r.estado,
      revision: r.revision,
      accion: r.accion,
      grupo_origen: r.grupoOrigen,
      fila_origen: r.filaOrigen,
      confianza_origen: r.confianzaOrigen,
      fundamento: r.fundamento,
      fuente_id: r.fuenteId,
      base_id: r.baseId,
      nota_id: r.notaId,
      sat_id: r.satId,
      nota: r.nota,
    })),
    Productos: productos.map((r) => ({ concepto_id: r.conceptoId, pregunta: r.pregunta, datos_requeridos: r.datosRequeridos, criterio: r.criterio })),
    Plantillas: plantillas.map((r) => ({
      profesion_id: r.profesionId,
      concepto_id: r.conceptoId,
      orden: r.orden,
      origen: r.origen as "ORIGEN" | "COMUN" | "SUGERIDA",
    })),
    Opciones: opciones.map((r) => ({
      concepto_id: r.conceptoId,
      clave_sat: r.claveSat,
      descripcion_sat: r.descripcionSat,
      uso: r.uso as "CANDIDATA" | "CLASE" | "RECLASIFICAR",
    })),
    Insumos: insumos.map((r) => ({
      insumo_id: r.insumoId,
      nombre: r.nombre,
      ambito: r.ambito,
      accion: r.accion,
      condicion: r.condicion,
      fila_origen: r.filaOrigen,
      confianza_origen: r.confianzaOrigen,
      fundamento: r.fundamento,
      fuente_id: r.fuenteId,
      base_id: r.baseId,
      nota_id: r.notaId,
      sat_id: r.satId,
      nota: r.nota,
      iva_origen: r.ivaOrigen,
    })),
    Reglas: reglas.map((r) => ({
      regla_id: r.reglaId,
      tema: r.tema,
      situacion: r.situacion,
      accion: r.accion,
      fundamento: r.fundamento,
      confianza_origen: r.confianzaOrigen,
      fila_origen: r.filaOrigen,
      fuente_id: r.fuenteId,
      base_id: r.baseId,
      detalle_id: r.detalleId,
    })),
  };
}

export type EdicionResumen = { id: string; edicion: string; vigenteDesde: Date | null; publicacionOrigen: string; revisionOrigen: string };

/**
 * Edición que rige en una fecha: la publicada más reciente cuya vigencia ya empezó. La fecha de
 * revisión de origen nunca cuenta como vigencia: la vigencia la fija quien la publica.
 */
export async function edicionVigente(db: Db, fecha = new Date()): Promise<EdicionResumen | null> {
  return db.edicionCatalogo.findFirst({
    where: { estado: "PUBLICADA", vigenteDesde: { lte: fecha } },
    orderBy: [{ vigenteDesde: "desc" }, { publicadaEn: "desc" }],
    select: { id: true, edicion: true, vigenteDesde: true, publicacionOrigen: true, revisionOrigen: true },
  });
}

/** Publica una edición importada. Solo administración (lo revisa quien la llama). */
export async function publicarEdicion(
  db: Db,
  edicion: string,
  o: { vigenteDesde: Date; aprobadaPor: string; nota?: string | null },
): Promise<void> {
  const e = await db.edicionCatalogo.findUnique({ where: { edicion } });
  if (!e) throw new ErrorCatalogo(`No existe la edición ${edicion}.`);
  if (e.estado === "PUBLICADA") throw new ErrorCatalogo(`La edición ${edicion} ya está publicada.`);
  if (isNaN(o.vigenteDesde.getTime())) throw new ErrorCatalogo("La fecha de vigencia no es válida.");
  if (!o.aprobadaPor.trim()) throw new ErrorCatalogo("Falta quién aprueba.");
  await db.$transaction([
    db.edicionCatalogo.update({
      where: { id: e.id },
      data: { estado: "PUBLICADA", vigenteDesde: o.vigenteDesde, aprobadaPor: o.aprobadaPor, publicadaEn: new Date(), notaPublicacion: o.nota ?? null },
    }),
    db.bitacoraCatalogo.create({
      data: {
        usuario: o.aprobadaPor,
        accion: "PUBLICAR",
        edicion,
        entidad: "EdicionCatalogo",
        entidadId: e.id,
        detalle: { vigenteDesde: o.vigenteDesde.toISOString(), publicacionOrigen: e.publicacionOrigen, nota: o.nota ?? null },
      },
    }),
  ]);
}

export async function retirarEdicion(db: Db, edicion: string, usuario: string): Promise<void> {
  const e = await db.edicionCatalogo.findUnique({ where: { edicion } });
  if (!e || e.estado !== "PUBLICADA") throw new ErrorCatalogo(`La edición ${edicion} no está publicada.`);
  await db.$transaction([
    db.edicionCatalogo.update({ where: { id: e.id }, data: { estado: "RETIRADA" } }),
    db.bitacoraCatalogo.create({ data: { usuario, accion: "RETIRAR", edicion, entidad: "EdicionCatalogo", entidadId: e.id } }),
  ]);
}

export type { ArchivoCatalogo };
