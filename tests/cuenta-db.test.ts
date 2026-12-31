import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { agregarServicio, agregarServicioPropio, agregarServiciosDePlantilla, confirmarServicio, crearVariante, SERVICIO_PROPIO } from "@/lib/catalogo/cuenta";
import { decidir, type Confirmacion } from "@/lib/catalogo/decision";
import { cambiarRespuesta, cerrarSolicitudServicio } from "@/lib/catalogo/revision";
import { COBERTURA } from "@/lib/fiscal/cobertura";
import { archivo, indice } from "./ayuda/catalogo";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());

describe("cobertura de las reglas del catálogo", () => {
  it("cada regla del catálogo tiene su fila y las aplicadas aparecen en el código indicado", () => {
    const ids = archivo.datos.Reglas.map((r) => r.regla_id);
    expect(ids).toHaveLength(19);
    expect(Object.keys(COBERTURA).sort()).toEqual([...ids].sort());
    for (const [id, c] of Object.entries(COBERTURA)) {
      if (c.estado === "FUERA_DE_ALCANCE") continue;
      const codigo = readFileSync(c.donde, "utf8");
      if (id !== "R020") expect(codigo, `${id} en ${c.donde}`).toContain(`"${id}"`);
    }
  });
});

describe.skipIf(!hayDb)("catálogo de la cuenta y expedientes de servicios", () => {
  let pro: { id: string };
  beforeEach(async () => {
    await vaciar(db);
    pro = await crearProfesional(db);
  });
  const concepto = (conceptoId: string) => db.conceptoPersonal.findFirstOrThrow({ where: { profesionalId: pro.id, conceptoId }, orderBy: { orden: "asc" } });
  const decide = async (id: string) => {
    const c = await db.conceptoPersonal.findUniqueOrThrow({ where: { id } });
    const rs = (await db.resolucionFiscal.findMany()).map((r) => ({ ...r, tasa: r.tasa === null ? null : Number(r.tasa) }));
    return decidir({
      indice,
      profesionalId: pro.id,
      emisor: { titulo: "OTRO", cedula: "12345678" },
      concepto: { id: c.id, nombre: c.nombre, conceptoId: c.conceptoId, confirmacion: (c.confirmacion as Confirmacion | null) ?? null, articulo: null },
      resoluciones: rs,
      fecha: new Date("2026-12-28T18:00:00Z"),
    });
  };

  it("la plantilla agrega primero los servicios, sin precio y sin productos; repetirla no duplica nada", async () => {
    expect(await agregarServiciosDePlantilla(db, pro.id, "POD", indice)).toBe(4);
    expect(await agregarServiciosDePlantilla(db, pro.id, "POD", indice)).toBe(0);
    const cs = await db.conceptoPersonal.findMany({ where: { profesionalId: pro.id }, orderBy: { orden: "asc" } });
    expect(cs.map((c) => c.conceptoId)).toEqual(["C002", "C003", "C004", "C005"]);
    expect(cs.every((c) => c.precio === null)).toBe(true);
    expect(cs.filter((c) => c.favorito)).toHaveLength(1);
  });

  it("variante: mismo concepto del catálogo, nombre y precio propios, misma confirmación", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "no", indice, quien: "prueba" });
    const v = await crearVariante(db, { profesionalId: pro.id, conceptoPersonalId: c.id, nombre: "Bioimpedancia completa", precio: 400 });
    expect(v).toMatchObject({ conceptoId: "C013", nombre: "Bioimpedancia completa", confirmacion: expect.objectContaining({ incluida: "no" }) });
    expect(await decide(v.id)).toMatchObject({ ok: true, iva: "TASA_16" });
  });

  it("una respuesta inventada se rechaza", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await expect(confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "tal vez", indice, quien: "x" })).rejects.toThrow(/no válida/);
    await expect(confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "titulo", valor: "si", indice, quien: "x" })).rejects.toThrow(/no válida/);
    // La atención ordinaria ya no se pregunta: si está en la lista y la ofrece, va con su clasificación
    await agregarServiciosDePlantilla(db, pro.id, "POD", indice);
    const consulta = await concepto("C002");
    await expect(confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: consulta.id, campo: "ordinario", valor: "si", indice, quien: "x" })).rejects.toThrow(/no válida/);
    expect(await decide(consulta.id)).toMatchObject({ ok: true, iva: "TASA_16" });
  });

  it("ninguna respuesta abre un expediente: «va dentro de la consulta» lo quita de la lista", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    const r = await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "si", indice, quien: "x" });
    expect(r.quitado).toBe(true);
    expect(await db.conceptoPersonal.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ activo: false });
    const limpieza = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C033", indice });
    expect((await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: limpieza.id, campo: "independiente", valor: "no", indice, quien: "x" })).quitado).toBe(true);
    const aparte = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C038", indice });
    expect((await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: aparte.id, campo: "independiente", valor: "si", indice, quien: "x" })).quitado).toBe(false);
    expect(await decide(aparte.id)).toMatchObject({ ok: true, iva: "TASA_16" });
    expect(await db.solicitudRevision.count()).toBe(0);
  });

  it("la medición cobrada aparte queda lista al 16% sin esperar a Fissa", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "no", indice, quien: "x" });
    expect(await decide(c.id)).toMatchObject({ ok: true, claveSat: "85151600", iva: "TASA_16" });
    expect(await db.solicitudRevision.count()).toBe(0);
  });

  it("un expediente anterior todavía se puede cerrar con una resolución documentada", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "no", indice, quien: "x" });
    const s = await db.solicitudRevision.create({
      data: { profesionalId: pro.id, conceptoPersonalId: c.id, conceptoId: "C013", tipo: "ALCANCE", descripcion: c.nombre, motivo: "Expediente de una versión anterior.", responsable: "Revisión fiscal de Fissa", datos: { incluida: "no" } },
    });
    const cierre = { modo: "RESOLUCION" as const, claveSat: "85151601", unidad: "E48", factor: "Tasa" as const, tasa: 0.16, fundamento: "LIVA art. 1", documento: "Dictamen interno 1", paraTodas: false, respuesta: "Se cobra como programa de nutrición al 16%." };
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { ...cierre, claveSat: "01010101" } })).rejects.toThrow(/genérica/);
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { ...cierre, factor: "Exento", tasa: 0 } })).rejects.toThrow(/tasa 0/);
    await cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre, fecha: new Date("2026-12-01T18:00:00Z") });
    expect(await decide(c.id)).toMatchObject({ ok: true, claveSat: "85151601", iva: "TASA_16" });
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre })).rejects.toThrow(/cerrado/);
  });

  it("cambiar una respuesta que lo quitó lo regresa a la lista y vuelve a preguntar", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "si", indice, quien: "x" });
    await cambiarRespuesta(db, { profesionalId: pro.id, conceptoPersonalId: c.id, quien: "x" });
    expect(await db.conceptoPersonal.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ activo: true });
    const d = await decide(c.id);
    expect(d.ok).toBe(false);
    if (!d.ok) expect(d.pregunta?.campo).toBe("incluida");
  });

  it("un servicio propio entra como «Otro servicio de salud» y queda listo al elegir qué lo describe", async () => {
    await expect(agregarServicioPropio(db, { profesionalId: pro.id, nombre: "  ", indice })).rejects.toThrow(/cómo se llama/);
    const c = await agregarServicioPropio(db, { profesionalId: pro.id, nombre: "Sesión de acupuntura", indice });
    expect(c).toMatchObject({ conceptoId: SERVICIO_PROPIO, nombre: "Sesión de acupuntura", activo: true });
    const antes = await decide(c.id);
    expect(antes.ok).toBe(false);
    if (!antes.ok) expect(antes.pregunta?.opciones.map((o) => o.valor)).toContain("85121705");
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "clave", valor: "85121705", indice, quien: "x" });
    expect(await decide(c.id)).toMatchObject({ ok: true, claveSat: "85121705", iva: "TASA_16" });
    expect(await db.solicitudRevision.count()).toBe(0);
  });

  it("otra cuenta no puede tocar los conceptos ajenos", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    const otra = await crearProfesional(db, "EKU9003173C9");
    await expect(confirmarServicio(db, { profesionalId: otra.id, conceptoPersonalId: c.id, campo: "incluida", valor: "si", indice, quien: "x" })).rejects.toThrow();
    await expect(cambiarRespuesta(db, { profesionalId: otra.id, conceptoPersonalId: c.id, quien: "x" })).rejects.toThrow();
  });

});
