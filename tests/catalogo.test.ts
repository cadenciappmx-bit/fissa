import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cargarDatos, edicionVigente, ErrorCatalogo, importarEdicion, publicarEdicion } from "@/lib/catalogo/base";
import { diferencias } from "@/lib/catalogo/contenido";
import { decidir } from "@/lib/catalogo/decision";
import { excelADatos } from "@/lib/catalogo/excel";
import { crearIndice } from "@/lib/catalogo/indice";
import { validarArchivo } from "@/lib/catalogo/validar-archivo";
import { archivo, indice } from "./ayuda/catalogo";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const copia = () => structuredClone(archivo);

describe("validación del archivo del catálogo", () => {
  it("la edición 2026.12-v3 es válida y sus conteos cuadran", () => {
    const v = validarArchivo(archivo);
    expect(v.errores).toEqual([]);
    expect(archivo.conteos).toEqual({ Fuentes: 31, Profesiones: 18, Perfiles: 50, Maestro: 53, Productos: 22, Plantillas: 103, Opciones: 147, Insumos: 2, Reglas: 19 });
  });
  it("una referencia rota se reporta con hoja, ID y campo", () => {
    const a = copia();
    a.datos.Maestro[0].perfil_id = "F999";
    const v = validarArchivo(a);
    expect(v.archivo).toBeNull();
    expect(v.errores).toContainEqual(expect.objectContaining({ hoja: "Maestro", id: a.datos.Maestro[0].concepto_id, campo: "perfil_id" }));
  });
  it("orden repetido en una plantilla detiene la carga", () => {
    const a = copia();
    const pod = a.datos.Plantillas.filter((t) => t.profesion_id === "POD");
    pod[1].orden = pod[0].orden;
    expect(validarArchivo(a).errores.some((e) => e.hoja === "Plantillas" && e.campo === "orden")).toBe(true);
  });
  it("conteos que no cuadran, duplicados y combinaciones inválidas detienen la carga", () => {
    const a = copia();
    a.conteos.Maestro = 40;
    expect(validarArchivo(a).archivo).toBeNull();
    const b = copia();
    b.datos.Opciones.push({ ...b.datos.Opciones[0] });
    b.conteos.Opciones++;
    expect(validarArchivo(b).errores.some((e) => e.hoja === "Opciones")).toBe(true);
    const c = copia();
    c.datos.Perfiles.find((p) => p.factor_base === "Tasa")!.tasa_base = null;
    expect(validarArchivo(c).errores.some((e) => e.hoja === "Perfiles" && e.campo === "tasa_base")).toBe(true);
  });
  it("el Excel da exactamente los mismos datos que el JSON", () => {
    const r = excelADatos(new Uint8Array(readFileSync("data/catalogo-fiscal/Fissa_catalogo_v1.xlsx")));
    expect(r.errores).toEqual([]);
    expect(diferencias(archivo.datos, r.datos!).total).toBe(0);
    expect(r.datos).toEqual(archivo.datos);
  });
});

describe("plantillas por profesión", () => {
  it("podología: 4 servicios primero y sus productos opcionales", () => {
    const pod = indice.plantilla("POD");
    expect(pod.filter((t) => t.concepto.tipo === "SERVICIO").map((t) => t.concepto_id)).toEqual(["C002", "C003", "C004", "C005"]);
    expect(pod.filter((t) => t.concepto.tipo === "PRODUCTO").map((t) => t.concepto_id).sort()).toEqual(["C007", "C008", "C009", "C010", "C045", "C047", "C052"]);
    expect(pod.findIndex((t) => t.concepto.tipo === "PRODUCTO")).toBe(4);
  });
  it("C010 es un solo registro compartido por podología, medicina general y enfermería", () => {
    expect(archivo.datos.Maestro.filter((c) => c.concepto_id === "C010")).toHaveLength(1);
    for (const p of ["POD", "MGE", "ENF"]) expect(indice.plantilla(p).some((t) => t.concepto_id === "C010"), p).toBe(true);
    expect(indice.plantilla("POD").find((t) => t.concepto_id === "C010")!.concepto).toBe(indice.plantilla("ENF").find((t) => t.concepto_id === "C010")!.concepto);
  });
});

const db = clientePruebas();
afterAll(() => db.$disconnect());

describe.skipIf(!hayDb)("importación y ediciones en PostgreSQL", () => {
  beforeEach(() => vaciar(db));

  it("importa con los conteos del archivo y la segunda vez no cambia nada", async () => {
    const r1 = await importarEdicion(db, archivo, { usuario: "prueba" });
    expect(r1.resultado).toBe("importada");
    expect(await db.catConcepto.count()).toBe(53);
    expect(await db.catPlantilla.count()).toBe(103);
    expect(await db.catRegla.count()).toBe(19);
    const r2 = await importarEdicion(db, archivo, { usuario: "prueba" });
    expect(r2.resultado).toBe("sin-cambios");
    expect(await db.catConcepto.count()).toBe(53);
    expect(await db.bitacoraCatalogo.count({ where: { accion: "IMPORTAR" } })).toBe(1);
    const cargados = await cargarDatos(db, r1.edicionId);
    for (const k of Object.keys(archivo.datos) as (keyof typeof cargados)[]) expect(cargados[k], k).toEqual(archivo.datos[k]);
  });

  it("la misma edición con otro contenido se rechaza con sus diferencias", async () => {
    await importarEdicion(db, archivo, { usuario: "prueba" });
    const a = copia();
    a.datos.Maestro[0].nota = "cambio";
    await expect(importarEdicion(db, a, { usuario: "prueba" })).rejects.toBeInstanceOf(ErrorCatalogo);
  });

  it("si algo falla a la mitad no queda nada (transacción)", async () => {
    await expect(importarEdicion(db, archivo, { usuario: "prueba", despuesDeCrear: async () => { throw new Error("falla simulada"); } })).rejects.toThrow("falla simulada");
    expect(await db.edicionCatalogo.count()).toBe(0);
    expect(await db.catConcepto.count()).toBe(0);
  });

  it("un archivo inválido no escribe nada", async () => {
    const a = copia();
    a.datos.Plantillas[0].concepto_id = "C999";
    await expect(importarEdicion(db, a, { usuario: "prueba" })).rejects.toBeInstanceOf(ErrorCatalogo);
    expect(await db.edicionCatalogo.count()).toBe(0);
  });

  it("cambiar de edición conserva precios, favoritos, variantes e historial", async () => {
    await importarEdicion(db, archivo, { usuario: "prueba" });
    await publicarEdicion(db, archivo.edicion, { vigenteDesde: new Date("2026-12-01T06:00:00Z"), aprobadaPor: "admin@fissa.local" });
    const pro = await crearProfesional(db);
    const otro = await crearProfesional(db, "MISC491214B86");
    // Variantes del mismo concepto con precios distintos; precio faltante distinto de cero
    await db.conceptoPersonal.createMany({
      data: [
        { profesionalId: pro.id, conceptoId: "C002", nombre: "Consulta podológica", precio: 600, favorito: true, confirmacion: { ordinario: "si" } },
        { profesionalId: pro.id, conceptoId: "C002", nombre: "Consulta podológica a domicilio", precio: 900, confirmacion: { ordinario: "si" } },
        { profesionalId: pro.id, conceptoId: "C003", nombre: "Quiropodia", precio: null },
        { profesionalId: otro.id, conceptoId: "C002", nombre: "Consulta", precio: 450 },
      ],
    });
    const consultorio = await db.consultorio.create({ data: { profesionalId: pro.id, nombre: "Centro", codigoPostal: "06700" } });
    const usuario = await db.usuario.create({ data: { email: "prueba-catalogo@fissa.local", passwordHash: "x", nombre: "Prueba", rol: "DUENO", profesionalId: pro.id } });
    const conceptoFactura = await db.factura.create({
      data: {
        profesionalId: pro.id, consultorioId: consultorio.id, creadoPorId: usuario.id, formaPago: "28", metodoPago: "PUE", usoCfdi: "D01", subtotal: 517.24, ivaTrasladado: 82.76, total: 600, estado: "TIMBRADA",
        renglones: { create: [{ descripcion: "Consulta podológica", tipo: "SERVICIO", iva: "TASA_16", claveSat: "85121703", unidad: "E48", cantidad: 1, precioCapturado: 600, precioConIva: true, valorUnitario: 517.241379, importe: 517.241379, tratamientoIva: "TASA_16", objetoImp: "02", ivaImporte: 82.758621, conceptoRef: "C002", edicion: archivo.edicion, perfilId: "F002", control: "ACTO_ORDINARIO", reglas: ["R009"] }] },
      },
      include: { renglones: true },
    });

    const nueva = copia();
    nueva.edicion = "2026.12-v4";
    nueva.datos.Maestro.find((c) => c.concepto_id === "C002")!.nota = "Nota revisada en la v3";
    const r = await importarEdicion(db, nueva, { usuario: "prueba" });
    expect(r.resultado === "importada" && r.contraAnterior?.total).toBe(1);
    await publicarEdicion(db, nueva.edicion, { vigenteDesde: new Date("2026-12-20T06:00:00Z"), aprobadaPor: "admin@fissa.local" });
    expect((await edicionVigente(db, new Date("2026-12-28")))?.edicion).toBe("2026.12-v4");
    expect((await edicionVigente(db, new Date("2026-12-10")))?.edicion).toBe(archivo.edicion);

    const mios = await db.conceptoPersonal.findMany({ where: { profesionalId: pro.id }, orderBy: { nombre: "asc" } });
    expect(mios.map((c) => [c.nombre, c.precio === null ? null : Number(c.precio), c.favorito])).toEqual([
      ["Consulta podológica", 600, true],
      ["Consulta podológica a domicilio", 900, false],
      ["Quiropodia", null, false],
    ]);
    const v2 = crearIndice("2026.12-v4", await cargarDatos(db, (await db.edicionCatalogo.findUniqueOrThrow({ where: { edicion: "2026.12-v4" } })).id));
    for (const c of mios.filter((x) => x.conceptoId === "C002")) {
      expect(decidir({ indice: v2, profesionalId: pro.id, emisor: { titulo: "OTRO", cedula: null }, concepto: { id: c.id, nombre: c.nombre, conceptoId: c.conceptoId, confirmacion: c.confirmacion as never, articulo: null }, resoluciones: [], fecha: new Date() })).toMatchObject({ ok: true, iva: "TASA_16" });
    }
    const historial = await db.conceptoFactura.findUniqueOrThrow({ where: { id: conceptoFactura.renglones[0].id } });
    expect(historial).toMatchObject({ edicion: archivo.edicion, claveSat: "85121703", conceptoRef: "C002" });
    expect(await db.catConcepto.count()).toBe(106); // nunca se borra la edición anterior
    expect(await db.conceptoPersonal.count({ where: { profesionalId: otro.id } })).toBe(1);
  });
});
