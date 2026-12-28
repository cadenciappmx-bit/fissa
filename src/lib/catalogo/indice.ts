// Índice en memoria de una edición: búsquedas por ID, plantillas ordenadas y de qué familia es cada clave.
import type { Concepto, DatosCatalogo, Insumo, Opcion, Perfil, Plantilla, Producto, Regla } from "./esquema";

export type UsoClave = "PERFIL" | "CANDIDATA" | "CLASE" | "RECLASIFICAR";
export type FamiliaDeClave = { conceptoId: string; uso: UsoClave };

export type IndiceCatalogo = {
  edicion: string;
  datos: DatosCatalogo;
  concepto(id: string | null | undefined): Concepto | undefined;
  perfil(id: string | null | undefined): Perfil | undefined;
  perfilDe(conceptoId: string | null | undefined): Perfil | undefined;
  producto(conceptoId: string): Producto | undefined;
  opciones(conceptoId: string): Opcion[];
  insumo(id: string): Insumo | undefined;
  regla(id: string): Regla | undefined;
  plantilla(profesionId: string): (Plantilla & { concepto: Concepto })[];
  /** Familias de producto a las que pertenece una clave del SAT según el catálogo (perfil u opciones). */
  familiasDeClave(clave: string): FamiliaDeClave[];
  /** Familias de producto que tienen alguna clave en la misma clase del SAT (seis primeros dígitos). */
  familiasDeClase(clave: string): string[];
};

export function crearIndice(edicion: string, datos: DatosCatalogo): IndiceCatalogo {
  const conceptos = new Map(datos.Maestro.map((c) => [c.concepto_id, c]));
  const perfiles = new Map(datos.Perfiles.map((p) => [p.perfil_id, p]));
  const productos = new Map(datos.Productos.map((p) => [p.concepto_id, p]));
  const insumos = new Map(datos.Insumos.map((i) => [i.insumo_id, i]));
  const reglas = new Map(datos.Reglas.map((r) => [r.regla_id, r]));
  const opciones = new Map<string, Opcion[]>();
  for (const o of datos.Opciones) opciones.set(o.concepto_id, [...(opciones.get(o.concepto_id) ?? []), o]);

  const porClave = new Map<string, FamiliaDeClave[]>();
  const porClase = new Map<string, Set<string>>();
  const agregar = (clave: string, f: FamiliaDeClave) => {
    porClave.set(clave, [...(porClave.get(clave) ?? []).filter((x) => x.conceptoId !== f.conceptoId), f]);
    if (f.uso !== "RECLASIFICAR") porClase.set(clave.slice(0, 6), (porClase.get(clave.slice(0, 6)) ?? new Set()).add(f.conceptoId));
  };
  for (const c of datos.Maestro) {
    if (c.tipo !== "PRODUCTO") continue;
    const p = perfiles.get(c.perfil_id);
    if (p?.clave_sat) agregar(p.clave_sat, { conceptoId: c.concepto_id, uso: "PERFIL" });
    for (const o of opciones.get(c.concepto_id) ?? []) {
      const ya = porClave.get(o.clave_sat)?.find((x) => x.conceptoId === c.concepto_id);
      if (!ya) agregar(o.clave_sat, { conceptoId: c.concepto_id, uso: o.uso });
    }
  }

  return {
    edicion,
    datos,
    concepto: (id) => (id ? conceptos.get(id) : undefined),
    perfil: (id) => (id ? perfiles.get(id) : undefined),
    perfilDe: (id) => (id ? perfiles.get(conceptos.get(id)?.perfil_id ?? "") : undefined),
    producto: (id) => productos.get(id),
    opciones: (id) => opciones.get(id) ?? [],
    insumo: (id) => insumos.get(id),
    regla: (id) => reglas.get(id),
    plantilla: (profesionId) =>
      datos.Plantillas.filter((t) => t.profesion_id === profesionId)
        .sort((a, b) => a.orden - b.orden)
        .map((t) => ({ ...t, concepto: conceptos.get(t.concepto_id)! })),
    familiasDeClave: (clave) => porClave.get(clave) ?? [],
    familiasDeClase: (clave) => [...(porClase.get(clave.slice(0, 6)) ?? [])],
  };
}
