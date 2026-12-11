"use server";

import { refresh } from "next/cache";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { buscarClave, UNIDADES, UNIDADES_PRODUCTO } from "@/lib/sat/claves";
import { claveDentroDe, varianteDe } from "@/lib/sat/sugerencias";

export type EstadoConcepto = { error?: string; campos?: Record<string, string>; ok?: boolean };

export async function guardarConcepto(_: EstadoConcepto, form: FormData): Promise<EstadoConcepto> {
  const { profesional } = await requerirProfesional("catalogo");
  const concepto = await db.concepto.findFirst({
    where: { id: String(form.get("id") ?? ""), profesionalId: profesional.id },
    include: { maestro: { select: { iva: true, concepto: true } } },
  });
  if (!concepto) return { error: "Ese concepto ya no está en tu catálogo." };

  const campos: Record<string, string> = {};
  const nombre = String(form.get("nombre") ?? "").replace(/\s+/g, " ").trim();
  if (nombre.length < 2 || nombre.length > 1000) campos.nombre = "Escribe cómo se llama en tus facturas.";

  const textoPrecio = String(form.get("precio") ?? "").replace(/[$,\s]/g, "");
  if (textoPrecio !== "" && !/^\d{1,7}(\.\d{1,2})?$/.test(textoPrecio)) campos.precio = "Precio no válido.";
  const precio = textoPrecio === "" ? 0 : Number(textoPrecio);

  const claveSat = String(form.get("claveSat") ?? "").trim() || null;
  if (claveSat && !buscarClave(claveSat)) campos.claveSat = "Esa opción no está en el catálogo del SAT.";
  else if (claveSat && !claveDentroDe(claveSat, varianteDe(concepto.maestro?.concepto))) {
    campos.claveSat = "Esa opción no corresponde a este concepto (cambiaría su IVA). Elige otra.";
  }

  const unidad = concepto.tipo === "SERVICIO" ? "E48" : String(form.get("unidad") ?? "H87");
  if (concepto.tipo === "PRODUCTO" && !(UNIDADES_PRODUCTO as readonly string[]).includes(unidad)) campos.unidad = "Elige una unidad.";

  let iva = concepto.iva;
  if (concepto.maestro?.iva === "VARIABLE") {
    const elegido = String(form.get("iva") ?? "");
    if (elegido !== "TASA_16" && elegido !== "EXENTO") campos.iva = "Elige si va al 16% o exento.";
    else iva = elegido;
  }

  if (Object.keys(campos).length) return { campos };
  const activo = form.get("activo") === "on";
  await db.concepto.update({
    where: { id: concepto.id },
    data: {
      nombre,
      precio,
      precioConIva: form.get("precioConIva") === "on",
      claveSat,
      unidad: UNIDADES[unidad] ? unidad : null,
      iva,
      activo,
      frecuente: activo && form.get("frecuente") === "on",
    },
  });
  refresh();
  return { ok: true };
}
