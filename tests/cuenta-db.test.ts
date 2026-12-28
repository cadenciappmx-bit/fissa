import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { agregarServicio, agregarServiciosDePlantilla, confirmarServicio, crearVariante } from "@/lib/catalogo/cuenta";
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
    await agregarServiciosDePlantilla(db, pro.id, "POD", indice);
    const c = await concepto("C002");
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "ordinario", valor: "si", indice, quien: "prueba" });
    const v = await crearVariante(db, { profesionalId: pro.id, conceptoPersonalId: c.id, nombre: "Consulta a domicilio", precio: 900 });
    expect(v).toMatchObject({ conceptoId: "C002", nombre: "Consulta a domicilio" });
    expect(await decide(v.id)).toMatchObject({ ok: true, iva: "TASA_16" });
  });

  it("una respuesta inventada se rechaza", async () => {
    await agregarServiciosDePlantilla(db, pro.id, "POD", indice);
    const c = await concepto("C002");
    await expect(confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "ordinario", valor: "exento", indice, quien: "x" })).rejects.toThrow(/no válida/);
    await expect(confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "titulo", valor: "si", indice, quien: "x" })).rejects.toThrow(/no válida/);
  });

  it("pedir la exención abre un expediente; si no procede, se explica y se vuelve a preguntar", async () => {
    await agregarServiciosDePlantilla(db, pro.id, "POD", indice);
    const c = await concepto("C002");
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "ordinario", valor: "exencion_solicitada", indice, quien: "x" });
    expect((await decide(c.id)).ok).toBe(false);
    const s = await db.solicitudRevision.findFirstOrThrow({ where: { profesionalId: pro.id } });
    expect(s).toMatchObject({ tipo: "EXENCION", estado: "ABIERTA", conceptoId: "C002", responsable: expect.stringMatching(/Fissa/) });
    // No se cierra con una resolución: una exención no se concede por cuestionario
    await expect(
      cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { modo: "RESOLUCION", claveSat: "85121703", unidad: "E48", factor: "Exento", tasa: null, fundamento: "x", documento: "y", paraTodas: false, respuesta: "Exento por cuestionario." } }),
    ).rejects.toThrow(/no se cierra con una resolución/);
    await cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { modo: "RESPUESTA", respuesta: "La atención podológica ordinaria lleva 16%: no procede la exención." } });
    expect(await db.solicitudRevision.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ estado: "RECHAZADA", resueltaPor: "admin" });
    const d = await decide(c.id);
    expect(d.ok).toBe(false);
    if (!d.ok) expect(d.pregunta?.campo).toBe("ordinario");
    expect(await db.bitacoraCatalogo.count({ where: { accion: "RESPUESTA" } })).toBe(1);
  });

  it("medición autónoma: el expediente se cierra con una resolución documentada que el motor reutiliza", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "no", indice, quien: "x" });
    expect((await decide(c.id)).ok).toBe(false);
    const s = await db.solicitudRevision.findFirstOrThrow({ where: { profesionalId: pro.id, tipo: "ALCANCE" } });
    const cierre = { modo: "RESOLUCION" as const, claveSat: "85151600", unidad: "E48", factor: "Tasa" as const, tasa: 0.16, fundamento: "LIVA art. 1", documento: "Dictamen interno 1", paraTodas: false, respuesta: "Se cobra como estudio aparte al 16%." };
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { ...cierre, claveSat: "01010101" } })).rejects.toThrow(/genérica/);
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre: { ...cierre, factor: "Exento", tasa: 0 } })).rejects.toThrow(/tasa 0/);
    // Fechada antes del día con que decide la prueba: la resolución rige desde su fecha
    await cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre, fecha: new Date("2026-12-01T18:00:00Z") });
    expect(await decide(c.id)).toMatchObject({ ok: true, claveSat: "85151600", iva: "TASA_16" });
    await expect(cerrarSolicitudServicio(db, { solicitudId: s.id, responsable: "admin", indice, cierre })).rejects.toThrow(/cerrado/);
  });

  it("el profesional puede cambiar una respuesta que abrió expediente", async () => {
    const c = await agregarServicio(db, { profesionalId: pro.id, conceptoId: "C013", indice });
    await confirmarServicio(db, { profesionalId: pro.id, conceptoPersonalId: c.id, campo: "incluida", valor: "no", indice, quien: "x" });
    await cambiarRespuesta(db, { profesionalId: pro.id, conceptoPersonalId: c.id, quien: "x" });
    expect(await db.solicitudRevision.count({ where: { estado: "ABIERTA" } })).toBe(0);
    const d = await decide(c.id);
    if (!d.ok) expect(d.pregunta?.campo).toBe("incluida");
  });

  it("otra cuenta no puede tocar los conceptos ajenos", async () => {
    await agregarServiciosDePlantilla(db, pro.id, "POD", indice);
    const otra = await crearProfesional(db, "EKU9003173C9");
    const c = await concepto("C002");
    await expect(confirmarServicio(db, { profesionalId: otra.id, conceptoPersonalId: c.id, campo: "ordinario", valor: "si", indice, quien: "x" })).rejects.toThrow();
    await expect(cambiarRespuesta(db, { profesionalId: otra.id, conceptoPersonalId: c.id, quien: "x" })).rejects.toThrow();
  });
});
