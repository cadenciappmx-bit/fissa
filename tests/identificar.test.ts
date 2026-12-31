import { describe, expect, it } from "vitest";
import { FLUJOS } from "@/lib/compras/flujos";
import { confirmarReventa, identificar, llaveProveedor, responder, siguientePaso, type Conocido, type EstadoActual } from "@/lib/compras/identificar";
import { contexto, indice } from "./ayuda/catalogo";

const ctx = contexto();
const RFC = "EKU9003173C9";

function estado(nombre: string, extra: Partial<EstadoActual> = {}): EstadoActual {
  return { nombre, conceptoId: null, claveSat: null, fuenteClave: null, unidadVenta: null, pregunta: null, respuestas: {}, ...extra };
}

describe("flujos de preguntas contra el catálogo", () => {
  it("cada familia de Flujos_Fissa.json es un producto del catálogo", () => {
    for (const f of FLUJOS.familias) expect(indice.concepto(f.concepto_id)?.tipo, f.concepto_id).toBe("PRODUCTO");
  });
  it("cada clave candidata existe en el catálogo del SAT y pertenece a alguna familia", () => {
    for (const f of FLUJOS.familias)
      for (const r of f.respuestas) if (r.clave_candidata) expect(indice.familiasDeClave(r.clave_candidata).length, `${f.concepto_id} ${r.nombre}`).toBeGreaterThan(0);
  });
});

describe("compra con tres productos identificables y una clave genérica", () => {
  const lineas = [
    { descripcion: "Crema cosmética para pies 100 ml", claveProveedor: "53131614", unidadCompra: "H87", sku: "CR-100", rfcProveedor: RFC },
    { descripcion: "Vendaje de gasa 10 cm caja con 12", claveProveedor: "42311511", unidadCompra: "XBX", sku: "VG-10", rfcProveedor: RFC },
    { descripcion: "Plantillas para zapatos talla 26", claveProveedor: "46182208", unidadCompra: "PR", sku: "PL-26", rfcProveedor: RFC },
    { descripcion: "Rodillera articulada", claveProveedor: "01010101", unidadCompra: "H87", sku: "RD-01", rfcProveedor: RFC },
  ];
  const p = lineas.map((l) => identificar(ctx, l));

  it("los tres con clave del proveedor quedan para confirmar la reventa, con su familia", () => {
    expect(p.slice(0, 3).map((x) => [x.ruta, x.conceptoId, x.claveSat])).toEqual([
      ["CONFIRMAR_REVENTA", "C008", "53131614"],
      ["CONFIRMAR_REVENTA", "C010", "42311511"],
      ["CONFIRMAR_REVENTA", "C009", "46182208"],
    ]);
  });

  it("la clave genérica no es evidencia: se pregunta por el empaque", () => {
    expect(p[3].ruta).toBe("PREGUNTA");
    expect(p[3].conceptoId).toBe("C041");
    expect(p[3].pregunta?.opciones.map((o) => o.etiqueta)).toContain("Rodillera articulada");
    expect(p[3].porque.join(" ")).toMatch(/genérica/);
  });

  it("caja comprada y vendida por pieza: la unidad de venta se pregunta, no se hereda", () => {
    expect(p[1].unidadVenta).toBeNull();
    expect(p[2].unidadVenta).toBe("PR");
    const caja = confirmarReventa(ctx, { nombre: lineas[1].descripcion, conceptoId: "C010", claveSat: "42311511", fuenteClave: null, unidadVenta: null, unidadCompra: "XBX", respuestas: {} });
    expect(caja.estado).toBe("PREGUNTA");
    expect(caja.pregunta?.tipo).toBe("UNIDAD");
    const pieza = responder(ctx, { ...estado(lineas[1].descripcion), conceptoId: "C010", claveSat: "42311511", fuenteClave: "XML_PROVEEDOR", unidadCompra: "XBX", pregunta: caja.pregunta }, "H87");
    expect(pieza).toMatchObject({ estado: "IDENTIFICADO", unidadVenta: "H87", claveSat: "42311511", fuenteClave: "XML_PROVEEDOR" });
  });

  it("la rodillera se resuelve con una sola respuesta del empaque", () => {
    const r = responder(ctx, { ...estado("Rodillera articulada"), claveProveedor: "01010101", unidadCompra: "H87", unidadVenta: "H87", pregunta: p[3].pregunta! }, "42241703");
    expect(r).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C041", claveSat: "42241703", fuenteClave: "RESPUESTA" });
  });
});

describe("presentación e identidad", () => {
  it("el SKU interno del proveedor no se toma como código de barras", () => {
    const r = identificar(ctx, { descripcion: "Gasa estéril", claveProveedor: "42311512", unidadCompra: "XPK", sku: "7501234567893", rfcProveedor: RFC });
    expect(r.fuente).toBe("XML");
    expect(r.porque.join(" ")).not.toMatch(/código 7501234567893/);
  });

  it("un código de barras desconocido no identifica nada: se sigue con el nombre", () => {
    const r = identificar(ctx, { descripcion: "Plantilla de gel", gtin: "7501234567893" });
    expect(r.ruta).toBe("PREGUNTA");
    expect(r.porque[0]).toMatch(/aún no está vinculado/);
  });

  it("un código de barras vinculado devuelve el artículo sin preguntas", () => {
    const art: Conocido = { articuloId: "a1", nombre: "Plantilla de gel", conceptoId: "C009", claveSat: "46182208", unidadVenta: "PR", presentacion: "Par", estado: "IDENTIFICADO", gtin: "7501234567893" };
    const r = identificar(contexto({ gtin: { "7501234567893": art } }), { descripcion: "", gtin: "7501234567893" });
    expect(r).toMatchObject({ ruta: "LISTO", fuente: "GTIN", articuloId: "a1" });
  });

  it("si el proveedor cambia la clave del mismo artículo, se vuelve a resolver", () => {
    const e = { descripcion: "Vendaje de gasa", claveProveedor: "42311505", unidadCompra: "H87", sku: "VG-10", rfcProveedor: RFC };
    const art: Conocido = { articuloId: "a2", nombre: "Vendaje de gasa", conceptoId: "C010", claveSat: "42311511", unidadVenta: "H87", presentacion: null, estado: "IDENTIFICADO", gtin: null, claveProveedor: "42311511" };
    const r = identificar(contexto({ proveedor: { [llaveProveedor(e)]: art } }), e);
    expect(r.ruta).toBe("CONFIRMAR_REVENTA");
    expect(r.articuloId).toBe("a2");
    expect(r.porque[0]).toMatch(/cambió la clave/);
  });

  it("respuesta distinta a la clave del proveedor: expediente, no se elige sola ninguna", () => {
    const p = identificar(ctx, { descripcion: "Venda" });
    const r = responder(ctx, { ...estado("Venda"), claveProveedor: "42311505", unidadVenta: "H87", pregunta: p.pregunta! }, "42311506");
    expect(r.estado).toBe("REVISION");
    expect(r.revision?.motivo).toMatch(/42311505/);
  });
});

describe("clasificación de productos", () => {
  it("uso interno: no se vende y no se pregunta más", () => {
    const p = identificar(ctx, { descripcion: "Guantes de nitrilo", claveProveedor: "01010101", unidadCompra: "XBX" });
    expect(p.pregunta?.tipo).toBe("NOMBRE");
    expect(responder(ctx, { ...estado("Guantes"), pregunta: p.pregunta! }, "uso-interno").estado).toBe("USO_INTERNO");
  });

  it("servicio o gasto dentro de la compra: no es mercancía", () => {
    expect(identificar(ctx, { descripcion: "Flete", claveProveedor: "78101800", unidadCompra: "E48" }).ruta).toBe("SERVICIO_GASTO");
  });

  it("crema cosmética contra crema con medicamento", () => {
    const cosmetica = identificar(ctx, { descripcion: "Crema hidratante para pies", claveProveedor: "53131614", unidadCompra: "H87" });
    expect(cosmetica).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: "C008" });

    const medicina = identificar(ctx, { descripcion: "Crema clotrimazol 1% 20 g", claveProveedor: "53131614", unidadCompra: "XTU" });
    expect(medicina.ruta).toBe("PREGUNTA");
    expect(medicina.motivo).toMatch(/no dicen lo mismo/);
    const r1 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), claveProveedor: "53131614", pregunta: medicina.pregunta! }, "otra:Es un medicamento");
    expect(r1).toMatchObject({ estado: "PREGUNTA", conceptoId: "C007" });
    expect(r1.pregunta?.sugerida).toBe("51101805");
    const r2 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r1, pregunta: r1.pregunta }, "51101805");
    expect(r2.pregunta?.tipo).toBe("CONFIRMACION");
    const r3 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r2, pregunta: r2.pregunta }, "si");
    expect(r3.pregunta?.tipo).toBe("UNIDAD");
    const r4 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r3, pregunta: r3.pregunta }, "XTU");
    expect(r4).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C007", claveSat: "51101805" });
  });

  it("lentes: solo micas o solo montura cambian de concepto; de contacto pasan a C036", () => {
    const p = identificar(ctx, { descripcion: "Lentes graduados" });
    expect(p.conceptoId).toBe("C035");
    const micas = responder(ctx, { ...estado("Lentes"), pregunta: p.pregunta! }, "42142902");
    expect(micas).toMatchObject({ estado: "REVISION", revision: { tipo: "RECLASIFICAR" } });
    const contacto = responder(ctx, { ...estado("Lentes"), unidadVenta: "XBX", pregunta: p.pregunta! }, "42183065");
    expect(contacto).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C036" });
    expect(identificar(ctx, { descripcion: "Lentes de contacto mensuales" }).conceptoId).toBe("C036");
  });

  it("micas facturadas por el proveedor como micas: expediente para reclasificar", () => {
    expect(identificar(ctx, { descripcion: "Mica CR39", claveProveedor: "42142902", unidadCompra: "PR" })).toMatchObject({ ruta: "REVISION", revision: { tipo: "RECLASIFICAR" } });
  });

  it("órtesis de pie elegida en rehabilitación pasa a la familia de órtesis de pie", () => {
    const p = identificar(ctx, { descripcion: "Andador plegable" });
    const r = responder(ctx, { ...estado("Andador plegable"), unidadVenta: "H87", pregunta: p.pregunta! }, "42241706");
    expect(r.conceptoId).toBe("C009");
  });

  it("procesador para implante auditivo: expediente para reclasificar", () => {
    const p = identificar(ctx, { descripcion: "Auxiliar auditivo" });
    expect(responder(ctx, { ...estado("Auxiliar auditivo"), pregunta: p.pregunta! }, "42144001").revision?.tipo).toBe("RECLASIFICAR");
  });

  it("nombre que el catálogo no conoce: no vuelve a pedir el nombre, pregunta el tipo y «otra cosa» abre expediente", () => {
    const p = identificar(ctx, { descripcion: "Kit X-200" });
    const r = responder(ctx, { ...estado("Kit X-200"), pregunta: p.pregunta! }, "Estuche de manicure");
    expect(r).toMatchObject({ estado: "PREGUNTA", pregunta: { tipo: "FAMILIA" } });
    expect(r.pregunta!.texto).toContain("Estuche de manicure");
    expect(r.pregunta!.opciones.map((o) => o.valor)).toContain("familia:C010");
    const fin = responder(ctx, { ...estado("Kit X-200"), respuestas: r.respuestas, pregunta: r.pregunta }, "otro");
    expect(fin).toMatchObject({ estado: "REVISION", revision: { tipo: "CONCEPTO_NUEVO", motivo: "«Estuche de manicure» no está en el catálogo." } });
  });

  it("elegir el tipo de producto sigue con la pregunta de esa familia", () => {
    const tipo = siguientePaso(ctx, { nombre: "Producto raro", conceptoId: null, claveSat: null, fuenteClave: null, unidadVenta: null, respuestas: { nombre: "Producto raro" } });
    const r = responder(ctx, { ...estado("Producto raro"), respuestas: tipo.respuestas, pregunta: tipo.pregunta }, "familia:C010");
    expect(r).toMatchObject({ estado: "PREGUNTA", conceptoId: "C010", pregunta: { tipo: "RESPUESTA" } });
  });

  it("la cinta coban se reconoce como venda", () => {
    const p = identificar(ctx, { descripcion: "Cinta Coban" });
    expect(p).toMatchObject({ ruta: "PREGUNTA", conceptoId: "C010", pregunta: { tipo: "RESPUESTA" } });
    expect(p.pregunta!.opciones.map((o) => o.etiqueta)).toContain("Venda de uso general");
  });

  it("alimento preparado no se da por alimento sin preparar", () => {
    const p = siguientePaso(ctx, { nombre: "Manzana", conceptoId: "C016", claveSat: "50301500", fuenteClave: "RESPUESTA", unidadVenta: "KGM", respuestas: {} });
    expect(p.pregunta?.tipo).toBe("CONFIRMACION");
    expect(responder(ctx, { ...estado("Manzana"), ...p, pregunta: p.pregunta }, "no").estado).toBe("REVISION");
  });
});

describe("reutilización", () => {
  it("la segunda compra de un artículo resuelto no repite ninguna pregunta", () => {
    const e = { descripcion: "Plantillas para zapatos talla 26", claveProveedor: "46182208", unidadCompra: "PR", sku: "PL-26", rfcProveedor: RFC };
    const art: Conocido = { articuloId: "a3", nombre: "Plantilla talla 26", conceptoId: "C009", claveSat: "46182208", unidadVenta: "PR", presentacion: "Par", estado: "IDENTIFICADO", gtin: null, claveProveedor: "46182208" };
    const r = identificar(contexto({ proveedor: { [llaveProveedor(e)]: art } }), e);
    expect(r).toMatchObject({ ruta: "LISTO", fuente: "CUENTA", articuloId: "a3" });
    expect(r.pregunta).toBeUndefined();
  });
});
