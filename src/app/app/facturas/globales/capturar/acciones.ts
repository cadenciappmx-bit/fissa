"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requerirProfesional } from "@/lib/auth";
import { db } from "@/lib/db";
import { SinCatalogo } from "@/lib/catalogo/servidor";
import { calcular, renglonesDeCaptura, renglonesParaGuardar, totalesParaGuardar } from "@/lib/facturacion/emitir";
import { diasParaRegistrar, instanteDeVenta } from "@/lib/fiscal/periodos";
import type { FormaDePago, ResultadoMotor } from "@/lib/fiscal/motor";
import { permisoParaFacturar } from "@/lib/plan-datos";
import { MAXIMO_VENTAS } from "./limites";

export type EstadoCaptura = { error?: string; fila?: number };

const esquema = z.object({
  consultorioId: z.string().min(1),
  ventas: z
    .array(
      z.object({
        dia: z.string().max(10),
        conceptoId: z.string().min(1),
        cantidad: z.number().positive().max(9999),
        precio: z.number().positive().max(9_999_999),
        forma: z.enum(["01", "02", "03", "04", "28", "29"]),
      }),
    )
    .min(1)
    .max(MAXIMO_VENTAS),
});

/**
 * Captura rápida: varias ventas al público de una vez. Cada una se revisa con el mismo motor que Facturar y se
 * guarda como su propia venta (su ticket en la global). Si una no pasa, no se guarda ninguna.
 */
export async function registrarVentas(_: EstadoCaptura, form: FormData): Promise<EstadoCaptura> {
  const { usuario, profesional } = await requerirProfesional("facturar");
  if (profesional.pasoAlta < 4) return { error: "Termina tu alta para poder registrar ventas." };

  let datos: z.infer<typeof esquema>;
  try {
    datos = esquema.parse(JSON.parse(String(form.get("datos") ?? "")));
  } catch {
    return { error: "Revisa que cada venta tenga concepto, cantidad, precio y forma de pago." };
  }
  const permiso = await permisoParaFacturar(db, profesional.id);
  if (!permiso.ok) return { error: permiso.mensaje };

  const emisor = await db.profesional.findUniqueOrThrow({ where: { id: profesional.id } });
  const consultorio = await db.consultorio.findFirst({ where: { id: datos.consultorioId, profesionalId: profesional.id, activo: true } });
  if (!consultorio) return { error: "Elige uno de tus consultorios." };

  const ahora = new Date();
  const { periodo } = diasParaRegistrar(emisor.periodicidadGlobal, ahora);
  // El servidor vuelve a decidir cada concepto con el catálogo vigente: lo que mande la pantalla no se confía.
  let renglones;
  try {
    renglones = await renglonesDeCaptura(
      emisor,
      datos.ventas.map((v) => ({ conceptoId: v.conceptoId, cantidad: v.cantidad, precio: v.precio })),
    );
  } catch (e) {
    if (e instanceof SinCatalogo) return { error: e.message };
    throw e;
  }

  const listas: { creado: Date; r: ResultadoMotor }[] = [];
  for (const [i, v] of datos.ventas.entries()) {
    const creado = instanteDeVenta(v.dia, emisor.periodicidadGlobal, ahora);
    if (!creado) return { error: `Venta ${i + 1}: la fecha tiene que ser de ${periodo.nombre} y no después de hoy.`, fila: i };
    const r = calcular({
      profesional: emisor,
      consultorio,
      paciente: null,
      renglones: [renglones[i]],
      pago: { forma: v.forma as FormaDePago, pendiente: false },
      usoCfdi: null,
      ahora: creado,
    });
    const bloqueo = r.avisos.find((a) => a.nivel === "bloqueo");
    if (bloqueo) return { error: `Venta ${i + 1}: ${bloqueo.texto}`, fila: i };
    listas.push({ creado, r });
  }

  await db.$transaction(
    listas.map(({ creado, r }) =>
      db.factura.create({
        data: {
          profesionalId: profesional.id,
          consultorioId: consultorio.id,
          creadoPorId: usuario.id,
          creado,
          estado: "VENTA_PUBLICO",
          formaPago: r.formaPago,
          metodoPago: r.metodoPago,
          lugarExpedicion: consultorio.codigoPostal,
          usoCfdi: "S01",
          receptorRfc: r.receptor.rfc,
          receptorNombre: r.receptor.nombre,
          receptorRegimen: r.receptor.regimen,
          receptorCp: r.receptor.codigoPostal,
          avisos: r.avisos,
          ...totalesParaGuardar(r),
          renglones: { create: renglonesParaGuardar(r) },
        },
      }),
    ),
  );
  redirect(`/app/facturas/globales?capturadas=${listas.length}`);
}
