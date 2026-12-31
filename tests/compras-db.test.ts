import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { verificadorNoDisponible, verificadorSimulado } from "@/lib/compras/cfdi-compra";
import { decidirLote, importarCompras, metricas, nuevoArticulo, resolverExpediente, responderArticulo, retomarRevisiones, vincularGtin, confirmarConEmpaque } from "@/lib/compras/servicio";
import { indice } from "./ayuda/catalogo";
import { xmlCompra, type LineaFicticia } from "./ayuda/compra";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());

const RFC = "CACX7605101P8";
const LINEAS = [
  { desc: "Crema cosmética para pies 100 ml", clave: "53131614", unidad: "H87", sku: "CR-100", valor: 45 },
  { desc: "Vendaje de gasa 10 cm caja con 12", clave: "42311511", unidad: "XBX", sku: "VG-10", valor: 80 },
  { desc: "Plantillas para zapatos talla 26", clave: "46182208", unidad: "PR", sku: "PL-26", valor: 120 },
  { desc: "Rodillera articulada", clave: "01010101", unidad: "H87", sku: "RD-01", valor: 300 },
  { desc: "Flete", clave: "78101800", unidad: "E48", valor: 99 },
];
const archivo = (uuid: string, lineas: LineaFicticia[] = LINEAS, receptor = RFC) => ({ nombre: `${uuid}.xml`, contenido: xmlCompra({ uuid, lineas, receptor }) });
const UUID1 = "5A1B2C3D-0000-4000-8000-00000000A001";
const UUID2 = "5A1B2C3D-0000-4000-8000-00000000A002";

describe.skipIf(!hayDb)("importar compras en PostgreSQL", () => {
  let pro: { id: string };
  beforeEach(async () => {
    await vaciar(db);
    pro = await crearProfesional(db, RFC);
  });
  const importar = (archivos: { nombre: string; contenido: string }[], verificador = verificadorSimulado) =>
    importarCompras(db, { profesionalId: pro.id, rfc: RFC, indice, verificador, archivos });

  it("tres por lote, uno con pregunta y el flete como gasto; con métricas", async () => {
    const r = await importar([archivo(UUID1)]);
    expect(r.archivos[0]).toMatchObject({ resultado: "importada", conceptos: 5, verificacion: "VERIFICADA" });
    expect(r.resumen).toMatchObject({ conceptos: 5, articulos: 4, porLote: 3, conPregunta: 1, aRevision: 0, serviciosGasto: 1, reutilizados: 0 });
    expect(await db.articulo.count({ where: { profesionalId: pro.id } })).toBe(4);
    expect(await db.renglonCompra.count()).toBe(5);
    const m = await metricas(db, pro.id);
    expect(m).toMatchObject({ compras: 1, porLote: 3, conPregunta: 1 });
  });

  it("reimportar la misma factura no cuenta nada dos veces", async () => {
    await importar([archivo(UUID1)]);
    const r = await importar([archivo(UUID1)]);
    expect(r.archivos[0].resultado).toBe("repetida");
    expect(await db.renglonCompra.count()).toBe(5);
    expect(await db.compraXml.count()).toBe(1);
  });

  it("una compra a nombre de otro RFC no entra", async () => {
    const r = await importar([archivo(UUID1, LINEAS, "MISC491214B86")]);
    expect(r.archivos[0]).toMatchObject({ resultado: "rechazada" });
    expect(await db.compraXml.count()).toBe(0);
  });

  it("lote confirmado: caja comprada se pregunta por unidad; la segunda compra no pregunta nada", async () => {
    await importar([archivo(UUID1)]);
    const pendientes = await db.articulo.findMany({ where: { profesionalId: pro.id, estado: "PREGUNTA" } });
    const lote = pendientes.filter((a) => (a.pregunta as { tipo?: string })?.tipo === "REVENTA");
    expect(lote).toHaveLength(3);
    const crema = lote.find((a) => a.conceptoId === "C008")!;
    await decidirLote(db, { profesionalId: pro.id, articuloIds: lote.map((a) => a.id), decision: "VENTA", precios: { [crema.id]: 189 }, indice, quien: "prueba" });
    const despues = await db.articulo.findMany({ where: { profesionalId: pro.id }, orderBy: { nombre: "asc" } });
    const por = (c: string) => despues.find((a) => a.conceptoId === c)!;
    expect(por("C008")).toMatchObject({ estado: "IDENTIFICADO", claveSat: "53131614", unidadVenta: "H87", fuenteClave: "XML_PROVEEDOR" });
    expect(por("C009")).toMatchObject({ estado: "IDENTIFICADO", unidadVenta: "PR" });
    expect(por("C010")).toMatchObject({ estado: "PREGUNTA" }); // comprado por caja
    await responderArticulo(db, { profesionalId: pro.id, articuloId: por("C010").id, valor: "H87", indice, quien: "prueba" });
    expect(await db.articulo.findUnique({ where: { id: por("C010").id } })).toMatchObject({ estado: "IDENTIFICADO", unidadVenta: "H87" });

    // El precio de venta es el que dijo el profesional; el costo de compra nunca se copia
    const concepto = await db.conceptoPersonal.findFirstOrThrow({ where: { articuloId: crema.id } });
    expect(Number(concepto.precio)).toBe(189);
    const sinPrecio = await db.conceptoPersonal.findFirstOrThrow({ where: { articuloId: por("C009").id } });
    expect(sinPrecio.precio).toBeNull();

    const r2 = await importar([archivo(UUID2, LINEAS.slice(0, 3))]);
    expect(r2.resumen).toMatchObject({ reutilizados: 3, porLote: 0, conPregunta: 0 });
    expect(await db.articulo.count({ where: { profesionalId: pro.id } })).toBe(4);
    expect(await db.conceptoPersonal.count({ where: { profesionalId: pro.id } })).toBe(3);
  });

  it("excepciones por renglón dentro del lote", async () => {
    await importar([archivo(UUID1)]);
    const lote = (await db.articulo.findMany({ where: { profesionalId: pro.id } })).filter((a) => (a.pregunta as { tipo?: string })?.tipo === "REVENTA");
    const gasa = lote.find((a) => a.conceptoId === "C010")!;
    const crema = lote.find((a) => a.conceptoId === "C008")!;
    await decidirLote(db, { profesionalId: pro.id, articuloIds: lote.map((a) => a.id), decision: "VENTA", excepciones: { [gasa.id]: "USO_INTERNO", [crema.id]: "TRANSFORMACION" }, indice, quien: "prueba" });
    expect((await db.articulo.findUnique({ where: { id: gasa.id } }))?.estado).toBe("USO_INTERNO");
    const c = await db.articulo.findUniqueOrThrow({ where: { id: crema.id } });
    expect(c.estado).toBe("PREGUNTA");
    expect(c.claveSat).toBeNull();
  });

  it("sin verificación del SAT la compra solo sirve para borradores, y se confirma con el empaque", async () => {
    await importar([archivo(UUID1)], verificadorNoDisponible);
    const plantilla = (await db.articulo.findMany({ where: { profesionalId: pro.id, conceptoId: "C009" } }))[0];
    await decidirLote(db, { profesionalId: pro.id, articuloIds: [plantilla.id], decision: "VENTA", indice, quien: "prueba" });
    expect((await db.articulo.findUniqueOrThrow({ where: { id: plantilla.id } })).estado).toBe("BORRADOR");
    await confirmarConEmpaque(db, { profesionalId: pro.id, articuloId: plantilla.id, indice });
    await responderArticulo(db, { profesionalId: pro.id, articuloId: plantilla.id, valor: "46182208", indice, quien: "prueba" });
    expect(await db.articulo.findUniqueOrThrow({ where: { id: plantilla.id } })).toMatchObject({ estado: "IDENTIFICADO", fuenteClave: "RESPUESTA", claveSat: "46182208" });
  });

  it("código de barras: se vincula una vez; un conflicto se avisa", async () => {
    const a = await nuevoArticulo(db, { profesionalId: pro.id, nombre: "Plantilla de gel", indice });
    const b = await nuevoArticulo(db, { profesionalId: pro.id, nombre: "Crema hidratante para pies", indice });
    expect(await vincularGtin(db, { profesionalId: pro.id, articuloId: a.articuloId, gtin: "7501234567893", quien: "prueba" })).toEqual({ ok: true });
    const conflicto = await vincularGtin(db, { profesionalId: pro.id, articuloId: b.articuloId, gtin: "7501234567893", quien: "prueba" });
    expect(conflicto.ok).toBe(false);
    expect((await vincularGtin(db, { profesionalId: pro.id, articuloId: b.articuloId, gtin: "7501234567890", quien: "prueba" })).ok).toBe(false);
    const otra = await nuevoArticulo(db, { profesionalId: pro.id, nombre: "", gtin: "7501234567893", indice });
    expect(otra).toMatchObject({ articuloId: a.articuloId, nuevo: false });
  });

  it("micas solas del proveedor ya no abren expediente: van con su clave a confirmar la reventa", async () => {
    const lineas = [{ desc: "Micas CR39 graduadas", clave: "42142902", unidad: "PR", sku: "MI-1" }];
    const r = await importar([archivo(UUID1, lineas)]);
    expect(r.resumen).toMatchObject({ aRevision: 0, porLote: 1 });
    expect(await db.solicitudRevision.count()).toBe(0);
    expect(await db.articulo.findFirstOrThrow({ where: { profesionalId: pro.id } })).toMatchObject({ estado: "PREGUNTA", conceptoId: "C043", claveSat: "42142902" });
  });

  it("lo que quedó en revisión con la edición anterior vuelve a tener su pregunta y el expediente se cierra", async () => {
    const a = await db.articulo.create({ data: { profesionalId: pro.id, nombre: "Mupirocina", estado: "REVISION", conceptoId: "C007", respuestas: { nombre: "Mupirocina", "respuesta:C007": "ninguna" }, motivo: "Lo revisa Fissa" } });
    await db.solicitudRevision.create({ data: { profesionalId: pro.id, articuloId: a.id, conceptoId: "C007", tipo: "ARTICULO", descripcion: "Mupirocina", motivo: "Ninguna respuesta", responsable: "Fissa" } });
    expect(await retomarRevisiones(db, pro.id, indice)).toBe(1);
    const retomado = await db.articulo.findUniqueOrThrow({ where: { id: a.id } });
    expect(retomado).toMatchObject({ estado: "PREGUNTA", conceptoId: null, pregunta: { tipo: "BUSCAR" } });
    expect((retomado.pregunta as { opciones: { clave?: string }[] }).opciones.map((o) => o.clave)).toContain("51101597");
    expect(await db.solicitudRevision.findFirstOrThrow({ where: { articuloId: a.id } })).toMatchObject({ estado: "RESUELTA" });
    expect(await retomarRevisiones(db, pro.id, indice)).toBe(0);
    const fin = await responderArticulo(db, { profesionalId: pro.id, articuloId: a.id, valor: "clave:51101597", indice, quien: "x" });
    expect(fin).toMatchObject({ estado: "PREGUNTA", conceptoId: "C007", claveSat: "51101597" });
  });

  it("un expediente abierto se resuelve una vez y se reutiliza en la siguiente compra", async () => {
    const lineas = [{ desc: "Micas CR39 graduadas", clave: "42142902", unidad: "PR", sku: "MI-1" }];
    await importar([archivo(UUID1, lineas)]);
    const art = await db.articulo.findFirstOrThrow({ where: { profesionalId: pro.id } });
    await db.articulo.update({ where: { id: art.id }, data: { estado: "REVISION" } });
    const s = await db.solicitudRevision.create({ data: { profesionalId: pro.id, articuloId: art.id, tipo: "RECLASIFICAR", descripcion: art.nombre, motivo: "Micas solas", responsable: "Revisión fiscal de Fissa" } });
    await expect(resolverExpediente(db, { solicitudId: s.id, responsable: "admin", conceptoId: "C035", claveSat: "01010101", unidadVenta: "PR", respuesta: "x", indice })).rejects.toThrow(/genérica/);
    await resolverExpediente(db, { solicitudId: s.id, responsable: "admin@fissa.local", conceptoId: "C035", claveSat: "42142902", unidadVenta: "PR", respuesta: "Micas graduadas: van con su clave de lentes para anteojos.", indice });
    expect(await db.articulo.findFirstOrThrow({ where: { profesionalId: pro.id } })).toMatchObject({ estado: "IDENTIFICADO", fuenteClave: "REVISION" });
    await expect(resolverExpediente(db, { solicitudId: s.id, responsable: "admin", conceptoId: "C035", claveSat: "42142902", unidadVenta: "PR", respuesta: "x", indice })).rejects.toThrow(/cerrado/);
    const r2 = await importar([archivo(UUID2, lineas)]);
    expect(r2.resumen).toMatchObject({ reutilizados: 1, aRevision: 0 });
  });

  it("cada cuenta ve solo lo suyo", async () => {
    const otro = await crearProfesional(db, "MISC491214B86");
    await importar([archivo(UUID1)]);
    const r = await importarCompras(db, { profesionalId: otro.id, rfc: "MISC491214B86", indice, verificador: verificadorSimulado, archivos: [archivo(UUID1, LINEAS, "MISC491214B86")] });
    expect(r.resumen.reutilizados).toBe(0); // no aprovecha lo resuelto en la otra cuenta
    const ajeno = await db.articulo.findFirstOrThrow({ where: { profesionalId: pro.id } });
    await expect(responderArticulo(db, { profesionalId: otro.id, articuloId: ajeno.id, valor: "H87", indice, quien: "x" })).rejects.toThrow();
    expect((await vincularGtin(db, { profesionalId: otro.id, articuloId: ajeno.id, gtin: "7501234567893", quien: "x" })).ok).toBe(false);
  });
});
