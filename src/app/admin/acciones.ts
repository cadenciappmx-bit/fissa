"use server";

import { refresh } from "next/cache";
import { requerirUsuario } from "@/lib/auth";
import { edicionVigente, ErrorCatalogo, importarEdicion, publicarEdicion, retirarEdicion } from "@/lib/catalogo/base";
import { diferenciasATexto } from "@/lib/catalogo/contenido";
import { armarArchivo, excelADatos } from "@/lib/catalogo/excel";
import { VERSION_ESQUEMA } from "@/lib/catalogo/esquema";
import { cerrarSolicitudServicio } from "@/lib/catalogo/revision";
import { indiceVigente } from "@/lib/catalogo/servidor";
import { problemaATexto } from "@/lib/catalogo/validar-archivo";
import { resolverExpediente } from "@/lib/compras/servicio";
import { db } from "@/lib/db";

export type EstadoAdmin = { error?: string; ok?: string; detalle?: string[] };

function fallo(e: unknown): EstadoAdmin {
  if (e instanceof ErrorCatalogo) {
    return { error: e.message, detalle: [...e.problemas.slice(0, 40).map(problemaATexto), ...(e.diferencias ? diferenciasATexto(e.diferencias).slice(0, 40) : [])] };
  }
  if (e instanceof Error) return { error: e.message };
  return { error: "No se pudo completar." };
}

/** Sube una edición (JSON del catálogo o el Excel maestro). Valida todo antes de escribir; queda IMPORTADA. */
export async function subirEdicion(_: EstadoAdmin, form: FormData): Promise<EstadoAdmin> {
  const usuario = await requerirUsuario("administracion");
  const archivo = form.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Elige el archivo del catálogo (.json o .xlsx)." };
  if (archivo.size > 20 * 1024 * 1024) return { error: "El archivo pesa más de 20 MB." };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  let entrada: unknown;
  if (archivo.name.toLowerCase().endsWith(".xlsx")) {
    const edicion = String(form.get("edicion") ?? "").trim();
    if (!/^[\w.-]{3,40}$/.test(edicion)) return { error: "Para un Excel, escribe el nombre de la edición nueva, por ejemplo 2027.01-v2." };
    const r = excelADatos(bytes);
    if (!r.datos) return { error: `El Excel tiene ${r.errores.length} errores; no se importó nada.`, detalle: r.errores.slice(0, 40).map(problemaATexto) };
    const anterior = await db.edicionCatalogo.findFirst({ orderBy: { importada: "desc" } });
    entrada = armarArchivo(r.datos, {
      version_esquema: VERSION_ESQUEMA,
      edicion,
      revision_origen: String(form.get("revision") ?? "").trim() || anterior?.revisionOrigen || "",
      publicacion: "BORRADOR",
    });
  } else {
    try {
      entrada = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return { error: "El archivo no es un JSON válido." };
    }
  }
  try {
    const r = await importarEdicion(db, entrada, { archivo: archivo.name, usuario: usuario.email });
    refresh();
    if (r.resultado === "sin-cambios") return { ok: `La edición ${r.edicion} ya estaba importada con el mismo contenido: no se escribió nada.` };
    return { ok: `Edición ${r.edicion} importada. Revisa las diferencias y publícala cuando esté aprobada.`, detalle: r.contraAnterior ? diferenciasATexto(r.contraAnterior).slice(0, 60) : [] };
  } catch (e) {
    return fallo(e);
  }
}

export async function publicar(_: EstadoAdmin, form: FormData): Promise<EstadoAdmin> {
  const usuario = await requerirUsuario("administracion");
  const edicion = String(form.get("edicion") ?? "");
  const desde = String(form.get("vigenteDesde") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) return { error: "Indica desde qué día rige." };
  const aprobador = String(form.get("aprobador") ?? "").trim();
  if (aprobador.length < 3) return { error: "Indica quién aprueba la publicación (responsable fiscal)." };
  try {
    await publicarEdicion(db, edicion, { vigenteDesde: new Date(`${desde}T00:00:00-06:00`), aprobadaPor: `${aprobador} · ${usuario.email}`, nota: String(form.get("nota") ?? "").trim() || null });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: `Edición ${edicion} publicada.` };
}

export async function retirar(_: EstadoAdmin, form: FormData): Promise<EstadoAdmin> {
  const usuario = await requerirUsuario("administracion");
  const edicion = String(form.get("edicion") ?? "");
  const vigente = await edicionVigente(db);
  const publicadas = await db.edicionCatalogo.count({ where: { estado: "PUBLICADA" } });
  if (vigente?.edicion === edicion && publicadas === 1) return { error: "Es la única edición publicada: publica otra antes de retirarla, o nadie podría facturar." };
  try {
    await retirarEdicion(db, edicion, usuario.email);
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: `Edición ${edicion} retirada. Las facturas ya emitidas conservan su copia.` };
}

/** Expediente de un artículo: producto del catálogo, clave y unidad de venta. */
export async function resolverArticulo(_: EstadoAdmin, form: FormData): Promise<EstadoAdmin> {
  const usuario = await requerirUsuario("administracion");
  try {
    await resolverExpediente(db, {
      solicitudId: String(form.get("id") ?? ""),
      responsable: usuario.email,
      conceptoId: String(form.get("conceptoId") ?? ""),
      claveSat: String(form.get("claveSat") ?? "").trim(),
      unidadVenta: String(form.get("unidadVenta") ?? ""),
      respuesta: String(form.get("respuesta") ?? "").trim() || "Clasificado por revisión fiscal.",
      indice: await indiceVigente(),
    });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: "Expediente resuelto: el artículo ya se puede facturar y se reutiliza en las siguientes compras." };
}

/** Expediente de un servicio: resolución documentada o respuesta de que no procede. */
export async function resolverServicio(_: EstadoAdmin, form: FormData): Promise<EstadoAdmin> {
  const usuario = await requerirUsuario("administracion");
  const modo = form.get("modo") === "RESOLUCION" ? "RESOLUCION" : "RESPUESTA";
  const respuesta = String(form.get("respuesta") ?? "");
  const factor = form.get("factor") === "Exento" ? "Exento" : "Tasa";
  const tasaTexto = String(form.get("tasa") ?? "").trim();
  try {
    await cerrarSolicitudServicio(db, {
      solicitudId: String(form.get("id") ?? ""),
      responsable: usuario.email,
      indice: await indiceVigente(),
      cierre:
        modo === "RESOLUCION"
          ? {
              modo,
              respuesta,
              claveSat: String(form.get("claveSat") ?? "").trim(),
              unidad: "E48",
              factor,
              tasa: factor === "Exento" ? null : tasaTexto === "" ? NaN : Number(tasaTexto),
              fundamento: String(form.get("fundamento") ?? ""),
              documento: String(form.get("documento") ?? ""),
              paraTodas: form.get("paraTodas") === "on",
            }
          : { modo, respuesta },
    });
  } catch (e) {
    return fallo(e);
  }
  refresh();
  return { ok: "Expediente cerrado. El profesional lo ve en su catálogo." };
}
