"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { agregarServiciosDePlantilla } from "@/lib/catalogo/cuenta";
import { indiceVigenteONulo } from "@/lib/catalogo/servidor";
import { ErrorTimbrado, proveedorFacturacion } from "@/lib/facturacion/proveedor";
import { profesionPorClave } from "@/lib/profesiones";
import { buscarCodigoPostal, type CodigoPostal } from "@/lib/sat/codigos-postales";
import { validarRfc } from "@/lib/sat/rfc";
import { ErrorSellos, revisarSellos } from "@/lib/sat/sellos";

export type Estado = {
  error?: string;
  campos?: Record<string, string>;
  ok?: boolean;
  valores?: Record<string, string>; // lo que escribió, para no perderlo si hay un error
};

/** Devuelve lo escrito (sin archivos ni contraseñas) junto con el error. */
function conValores(form: FormData, r: Estado): Estado {
  if (r.ok) return r;
  const valores: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && k !== "contrasena") valores[k] = v;
  return { ...r, valores };
}

/** Solo avanza: volver a guardar un paso anterior no regresa el alta. */
async function avanzarA(profesionalId: string, paso: number) {
  await db.profesional.updateMany({ where: { id: profesionalId, pasoAlta: { lt: paso } }, data: { pasoAlta: paso } });
}

// ───────────── Paso 1: profesión, título y servicios ─────────────

const TITULOS = ["MEDICO", "CIRUJANO_DENTISTA", "OTRO", "SIN_TITULO"] as const;

/**
 * Profesión, título y cédula. La profesión solo decide qué servicios se proponen primero; cambiarla
 * agrega los de la nueva plantilla y no borra nada (precios, favoritos e historial se conservan).
 */
export async function guardarPerfil(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const profesion = String(form.get("profesion") ?? "");
  if (!profesionPorClave(profesion)) return { error: "Elige una profesión de la lista." };
  const titulo = String(form.get("titulo") ?? "");
  if (!(TITULOS as readonly string[]).includes(titulo)) return { error: "Di qué título profesional tienes.", campos: { titulo: "Elige una opción." } };
  const cedula = String(form.get("cedula") ?? "").trim();
  if (cedula && !/^\d{7,8}$/.test(cedula)) return { error: "La cédula profesional tiene 7 u 8 números.", campos: { cedula: "7 u 8 números" } };
  await db.profesional.update({ where: { id: profesional.id }, data: { profesion, titulo: titulo as (typeof TITULOS)[number], cedula: cedula || null } });
  const indice = await indiceVigenteONulo();
  if (indice) await agregarServiciosDePlantilla(db, profesional.id, profesion, indice);
  refresh();
  return { ok: true };
}

const precio = z
  .string()
  .trim()
  .transform((v) => v.replace(/[$,\s]/g, ""))
  .refine((v) => v === "" || /^\d{1,7}(\.\d{1,2})?$/.test(v), "Precio no válido")
  .transform((v) => (v === "" ? null : Number(v)))
  .refine((v) => v === null || v > 0, "Si aún no tienes precio, déjalo vacío.");

/** Precios, alias, favoritos y qué servicios ofrece; y si vende productos. */
export async function guardarServicios(_: Estado, form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const conceptos = await db.conceptoPersonal.findMany({ where: { profesionalId: profesional.id, articuloId: null } });
  const precioConIva = form.get("precioConIva") === "on";
  const campos: Record<string, string> = {};
  const cambios: { id: string; precio: number | null; activo: boolean; favorito: boolean; nombre: string }[] = [];
  for (const c of conceptos) {
    if (!form.has(`precio-${c.id}`)) continue;
    const p = precio.safeParse(String(form.get(`precio-${c.id}`) ?? ""));
    if (!p.success) {
      campos[`precio-${c.id}`] = p.error.issues[0].message;
      continue;
    }
    const nombre = String(form.get(`nombre-${c.id}`) ?? c.nombre).trim();
    if (nombre.length < 2) campos[`nombre-${c.id}`] = "Ponle nombre.";
    cambios.push({ id: c.id, precio: p.data, activo: form.get(`activo-${c.id}`) === "on", favorito: form.get(`favorito-${c.id}`) === "on", nombre });
  }
  if (Object.keys(campos).length) return { error: "Revisa los campos marcados.", campos };
  const vende = form.get("vendeProductos");
  // Quien solo vende productos (una ortopedia, una óptica) puede seguir sin servicios con precio
  if (!cambios.some((c) => c.activo && c.precio) && vende !== "si") {
    return { error: "Pon el precio de al menos uno de tus servicios para continuar. Si solo vendes productos, marca «Sí» en ¿Vendes productos?" };
  }
  if (vende !== "si" && vende !== "no") return { error: "Dinos si vendes productos.", campos: { vendeProductos: "Elige una opción." } };

  await db.$transaction([
    ...cambios.map((c) =>
      db.conceptoPersonal.update({ where: { id: c.id }, data: { precio: c.precio, activo: c.activo, favorito: c.favorito && c.activo, nombre: c.nombre, precioConIva } }),
    ),
    db.profesional.update({ where: { id: profesional.id }, data: { vendeProductos: vende === "si" } }),
  ]);
  await avanzarA(profesional.id, 2);
  redirect("/app/alta/consultorios");
}

// ───────────── Paso 2: consultorios ─────────────

export async function consultarCodigoPostal(cp: string): Promise<CodigoPostal | null> {
  await requerirProfesional("configuracion");
  return buscarCodigoPostal(cp);
}

const esquemaConsultorio = z.object({
  id: z.string().optional(),
  nombre: z.string().trim().min(2, "Ponle un nombre, por ejemplo «Consultorio Centro».").max(60),
  codigoPostal: z.string().trim().regex(/^\d{5}$/, "El código postal tiene 5 números."),
  municipio: z.string().trim().max(80).optional(),
  aviso: z.enum(["si", "no"]).optional(),
  acuse: z.string().trim().max(60).regex(/^[A-Za-z0-9-]+$/, "Usa solo letras, números y guiones.").optional(),
  serie: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,10}$/, "Usa de 1 a 10 letras o números, sin espacios."),
  folio: z.coerce.number().int("El folio es un número entero.").min(1, "El folio empieza en 1 o más.").max(99_999_999),
});

export async function guardarConsultorio(_: Estado, form: FormData): Promise<Estado> {
  return conValores(form, await guardarConsultorioSinValores(form));
}

async function guardarConsultorioSinValores(form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const datos = Object.fromEntries([...form.entries()].filter(([, v]) => v !== ""));
  const r = esquemaConsultorio.safeParse(datos);
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { error: "Revisa los campos marcados.", campos };
  }
  const d = r.data;
  const cp = buscarCodigoPostal(d.codigoPostal);
  if (!cp) return { campos: { codigoPostal: "Este código postal no está en el catálogo del SAT. Revísalo." } };
  if (cp.franja && !d.aviso) {
    return { campos: { aviso: "Dinos si ya presentaste el aviso del estímulo fronterizo ante el SAT." } };
  }

  const existente = d.id
    ? await db.consultorio.findFirst({ where: { id: d.id, profesionalId: profesional.id } })
    : null;
  if (d.id && !existente) return { error: "Ese consultorio no existe." };

  const otraConSerie = await db.consultorio.findFirst({
    where: { profesionalId: profesional.id, serie: d.serie, activo: true, NOT: d.id ? { id: d.id } : undefined },
    select: { nombre: true },
  });
  if (otraConSerie) return { campos: { serie: `La serie ${d.serie} ya la usa «${otraConSerie.nombre}». Elige otra.` } };

  const datosConsultorio = {
    nombre: d.nombre,
    codigoPostal: cp.cp,
    estado: cp.estado,
    municipio: cp.municipioNombre ?? (d.municipio || null),
    zona: cp.franja === "NORTE" ? ("FRONTERIZA_NORTE" as const) : cp.franja === "SUR" ? ("FRONTERIZA_SUR" as const) : ("GENERAL" as const),
    avisoFronterizo: !!cp.franja && d.aviso === "si",
    acuseEstimulo: cp.franja && d.aviso === "si" ? (d.acuse ?? null) : null,
    serie: d.serie,
  };

  if (existente) {
    const facturas = await db.factura.count({ where: { consultorioId: existente.id, NOT: { folio: null } } });
    await db.consultorio.update({
      where: { id: existente.id },
      // Con facturas emitidas, el folio sigue su curso: no se puede regresar.
      data: { ...datosConsultorio, folioSiguiente: facturas ? Math.max(existente.folioSiguiente, d.folio) : d.folio },
    });
  } else {
    await db.consultorio.create({ data: { ...datosConsultorio, folioSiguiente: d.folio, profesionalId: profesional.id } });
  }
  refresh();
  return { ok: true };
}

export async function quitarConsultorio(id: string): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const c = await db.consultorio.findFirst({ where: { id, profesionalId: profesional.id }, include: { _count: { select: { facturas: true } } } });
  if (!c) return { error: "Ese consultorio no existe." };
  if (c._count.facturas > 0) {
    await db.consultorio.update({ where: { id }, data: { activo: false } }); // se conserva para sus facturas
  } else {
    await db.consultorio.delete({ where: { id } });
  }
  refresh();
  return { ok: true };
}

export async function terminarConsultorios(): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const n = await db.consultorio.count({ where: { profesionalId: profesional.id, activo: true } });
  if (n === 0) return { error: "Agrega al menos un consultorio: su código postal va en cada factura." };
  await avanzarA(profesional.id, 3);
  redirect("/app/alta/datos-fiscales");
}

// ───────────── Paso 3: datos fiscales y sellos ─────────────

const esquemaFiscal = z.object({
  rfc: z.string().trim(),
  razonSocial: z
    .string()
    .trim()
    .min(3, "Escribe tu nombre tal como aparece en tu constancia de situación fiscal.")
    .max(254)
    .transform((v) => v.replace(/\s+/g, " ").toUpperCase()),
  regimenFiscal: z.enum(["612", "626"], { error: "Elige tu régimen fiscal." }),
  cpFiscal: z.string().trim().regex(/^\d{5}$/, "El código postal tiene 5 números."),
  contrasena: z.string().optional(),
});

async function archivo(form: FormData, nombre: string): Promise<Buffer | null> {
  const f = form.get(nombre);
  if (!(f instanceof File) || f.size === 0) return null;
  return Buffer.from(await f.arrayBuffer());
}

export async function guardarDatosFiscales(_: Estado, form: FormData): Promise<Estado> {
  return conValores(form, await guardarDatosFiscalesSinValores(form));
}

async function guardarDatosFiscalesSinValores(form: FormData): Promise<Estado> {
  const { profesional } = await requerirProfesional("configuracion");
  const actual = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id } });
  const r = esquemaFiscal.safeParse(Object.fromEntries(form));
  if (!r.success) {
    const campos: Record<string, string> = {};
    for (const i of r.error.issues) campos[String(i.path[0])] ??= i.message;
    return { error: "Revisa los campos marcados.", campos };
  }
  const d = r.data;
  const rfc = validarRfc(d.rfc);
  if (!rfc.valido) return { campos: { rfc: rfc.error } };
  if (rfc.tipo !== "FISICA") {
    return { campos: { rfc: "Fissa es para profesionales que facturan como persona física: tu RFC tiene 13 caracteres." } };
  }
  if (!buscarCodigoPostal(d.cpFiscal)) {
    return { campos: { cpFiscal: "Este código postal no está en el catálogo del SAT. Usa el de tu constancia." } };
  }

  const cer = await archivo(form, "cer");
  const key = await archivo(form, "key");
  const cambiaRfc = actual.rfc !== rfc.rfc;
  const traeSellos = !!(cer || key);
  if (!traeSellos && (!actual.noCertificado || cambiaRfc)) {
    return { campos: { cer: "Sube tu certificado (.cer) y tu llave (.key) del sello digital." } };
  }

  let sellos: ReturnType<typeof revisarSellos> | null = null;
  if (traeSellos) {
    if (!cer) return { campos: { cer: "Falta el archivo .cer." } };
    if (!key) return { campos: { key: "Falta el archivo .key." } };
    if (!d.contrasena) return { campos: { contrasena: "Escribe la contraseña de tu llave privada." } };
    try {
      sellos = revisarSellos({ cer, key, contrasena: d.contrasena, rfc: rfc.rfc });
    } catch (e) {
      if (e instanceof ErrorSellos) {
        const campo = e.codigo === "contrasena" ? "contrasena" : e.codigo === "key-invalido" || e.codigo === "no-coinciden" ? "key" : "cer";
        return { campos: { [campo]: e.message } };
      }
      throw e;
    }
  }

  const proveedor = proveedorFacturacion();
  let organizacionId = actual.facturapiOrgId;
  const nuevaOrganizacion = !organizacionId || !proveedor.esOrganizacionPropia(organizacionId);
  // Una organización nueva en el servicio de timbrado necesita los sellos: Fissa no los guarda para mandarlos después.
  if (nuevaOrganizacion && !sellos && actual.facturapiOrgId) {
    return { campos: { cer: "Sube de nuevo tu certificado (.cer) y tu llave (.key) para conectar tu cuenta con el servicio de timbrado." } };
  }
  let paso: "organizacion" | "datos" | "sellos" = "organizacion";
  try {
    if (nuevaOrganizacion) {
      organizacionId = (await proveedor.crearOrganizacion({ profesionalId: actual.id, nombre: d.razonSocial })).organizacionId;
    }
    paso = "datos";
    await proveedor.actualizarDatosFiscales(organizacionId!, {
      rfc: rfc.rfc,
      razonSocial: d.razonSocial,
      regimenFiscal: d.regimenFiscal,
      cpFiscal: d.cpFiscal,
    });
    if (sellos && cer && key && d.contrasena) {
      paso = "sellos";
      await proveedor.subirSellos(organizacionId!, { cer, key, contrasena: d.contrasena });
    }
  } catch (e) {
    // El servicio de timbrado revisa los sellos ante el SAT: lo que diga va en el campo del certificado.
    if (e instanceof ErrorTimbrado && paso === "sellos") return { campos: { cer: `El servicio de timbrado no aceptó tus sellos: ${e.message}` } };
    if (e instanceof ErrorTimbrado) return { error: `El servicio de timbrado no aceptó tus datos fiscales: ${e.message}` };
    console.error("Alta: no se pudo conectar con el servicio de timbrado", e instanceof Error ? e.message : e);
    return { error: "No pudimos conectar con el servicio de timbrado. Tus datos no se guardaron; intenta de nuevo en unos minutos." };
  }

  await db.profesional.update({
    where: { id: actual.id },
    data: {
      rfc: rfc.rfc,
      razonSocial: d.razonSocial,
      regimenFiscal: d.regimenFiscal,
      cpFiscal: d.cpFiscal,
      facturapiOrgId: organizacionId!,
      ...(sellos ? { noCertificado: sellos.noCertificado, sellosVencen: sellos.vence } : {}),
    },
  });
  await avanzarA(actual.id, 4);
  redirect("/app?alta=lista");
}
