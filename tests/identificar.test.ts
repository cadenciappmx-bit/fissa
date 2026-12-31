import { describe, expect, it } from "vitest";
import { FLUJOS } from "@/lib/compras/flujos";
import { CONCEPTO_GENERAL, conceptoDeClave, confirmarReventa, identificar, llaveProveedor, responder, siguientePaso, type Avance, type Conocido, type EstadoActual, type Propuesta } from "@/lib/compras/identificar";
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

  it("respuesta distinta a la clave del proveedor: el profesional elige cuál, no se elige sola ninguna", () => {
    const p = identificar(ctx, { descripcion: "Venda" });
    const base = { ...estado("Venda"), claveProveedor: "42311505", unidadVenta: "H87" };
    const r = responder(ctx, { ...base, pregunta: p.pregunta! }, "42311506");
    expect(r).toMatchObject({ estado: "PREGUNTA", pregunta: { tipo: "BUSCAR" } });
    expect(r.pregunta!.opciones.filter((o) => o.clave).map((o) => o.clave)).toEqual(["42311506", "42311505"]);
    const deProveedor = responder(ctx, { ...base, ...r, pregunta: r.pregunta }, "clave:42311505");
    expect(deProveedor).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C010", claveSat: "42311505" });
    const suya = responder(ctx, { ...base, ...r, pregunta: r.pregunta }, "clave:42311506");
    expect(suya).toMatchObject({ estado: "IDENTIFICADO", claveSat: "42311506" });
  });
});

describe("clasificación de productos", () => {
  it("uso interno: no se vende y no se pregunta más", () => {
    const p = identificar(ctx, { descripcion: "Kit X-200", claveProveedor: "01010101", unidadCompra: "XBX" });
    expect(p.pregunta?.tipo).toBe("NOMBRE");
    expect(responder(ctx, { ...estado("Kit X-200"), pregunta: p.pregunta! }, "uso-interno").estado).toBe("USO_INTERNO");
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
    expect(r1).toMatchObject({ estado: "PREGUNTA", conceptoId: "C007", pregunta: { tipo: "BUSCAR", ambito: "51" } });
    expect(r1.pregunta?.sugerida).toBe("clave:51101805");
    const r2 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r1, pregunta: r1.pregunta }, "clave:51101805");
    expect(r2.pregunta?.tipo).toBe("CONFIRMACION");
    const r3 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r2, pregunta: r2.pregunta }, "si");
    expect(r3.pregunta?.tipo).toBe("UNIDAD");
    const r4 = responder(ctx, { ...estado("Crema clotrimazol 1% 20 g"), ...r3, pregunta: r3.pregunta }, "XTU");
    expect(r4).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C007", claveSat: "51101805" });
  });

  it("lentes: solo micas o solo montura van con su clave a la tasa general; de contacto pasan a C036", () => {
    const p = identificar(ctx, { descripcion: "Lentes graduados" });
    expect(p.conceptoId).toBe("C035");
    const micas = responder(ctx, { ...estado("Lentes"), pregunta: p.pregunta! }, "42142902");
    expect(micas).toMatchObject({ estado: "PREGUNTA", conceptoId: CONCEPTO_GENERAL, claveSat: "42142902", pregunta: { tipo: "UNIDAD" } });
    const contacto = responder(ctx, { ...estado("Lentes"), unidadVenta: "XBX", pregunta: p.pregunta! }, "42183065");
    expect(contacto).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C036" });
    expect(identificar(ctx, { descripcion: "Lentes de contacto mensuales" }).conceptoId).toBe("C036");
  });

  it("micas facturadas por el proveedor como micas: van con su clave, sin expediente", () => {
    expect(identificar(ctx, { descripcion: "Mica CR39", claveProveedor: "42142902", unidadCompra: "PR" })).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: CONCEPTO_GENERAL, claveSat: "42142902" });
  });

  it("órtesis de pie elegida en rehabilitación pasa a la familia de órtesis de pie", () => {
    const p = identificar(ctx, { descripcion: "Andador plegable" });
    const r = responder(ctx, { ...estado("Andador plegable"), unidadVenta: "H87", pregunta: p.pregunta! }, "42241706");
    expect(r.conceptoId).toBe("C009");
  });

  it("procesador para implante auditivo: va con su clave a la tasa general", () => {
    const p = identificar(ctx, { descripcion: "Auxiliar auditivo" });
    expect(responder(ctx, { ...estado("Auxiliar auditivo"), pregunta: p.pregunta! }, "42144001")).toMatchObject({ conceptoId: CONCEPTO_GENERAL, claveSat: "42144001" });
  });

  it("nombre que el catálogo no conoce: no vuelve a pedir el nombre, pregunta el tipo y «otra cosa» lo busca en el catálogo del SAT", () => {
    const p = identificar(ctx, { descripcion: "Kit X-200" });
    const r = responder(ctx, { ...estado("Kit X-200"), pregunta: p.pregunta! }, "Estuche de manicure");
    expect(r).toMatchObject({ estado: "PREGUNTA", pregunta: { tipo: "FAMILIA" } });
    expect(r.pregunta!.texto).toContain("Estuche de manicure");
    expect(r.pregunta!.opciones.map((o) => o.valor)).toContain("familia:C010");
    const buscar = responder(ctx, { ...estado("Kit X-200"), respuestas: r.respuestas, pregunta: r.pregunta }, "otro");
    expect(buscar).toMatchObject({ estado: "PREGUNTA", pregunta: { tipo: "BUSCAR", consulta: "Estuche de manicure" } });
    expect(buscar.pregunta!.opciones.map((o) => o.clave)).toContain("53131617");
    const fin = responder(ctx, { ...estado("Kit X-200"), unidadVenta: "H87", respuestas: buscar.respuestas, pregunta: buscar.pregunta }, "clave:53131617");
    expect(fin).toMatchObject({ estado: "IDENTIFICADO", conceptoId: CONCEPTO_GENERAL, claveSat: "53131617", fuenteClave: "RESPUESTA" });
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

  it("alimento preparado no se da por alimento sin preparar: va a la tasa general", () => {
    const p = siguientePaso(ctx, { nombre: "Manzana", conceptoId: "C016", claveSat: "50301500", fuenteClave: "RESPUESTA", unidadVenta: "KGM", respuestas: {} });
    expect(p.pregunta?.tipo).toBe("CONFIRMACION");
    const r = responder(ctx, { ...estado("Manzana"), ...p, pregunta: p.pregunta }, "no");
    expect(r).toMatchObject({ estado: "IDENTIFICADO", conceptoId: CONCEPTO_GENERAL, claveSat: "50301500" });
    expect(r.motivo).toMatch(/16%/);
  });
});

describe("catálogo completo: medicinas por principio activo y la ley por tipo de bien", () => {
  /** Sigue un flujo contestando con lo que se indica (o la primera opción) hasta que ya no haya pregunta. */
  function recorrer(nombre: string, p: Propuesta, elegir: (pregunta: NonNullable<Propuesta["pregunta"]>) => string = primera): Avance {
    let a: Avance = { estado: p.ruta === "PREGUNTA" ? "PREGUNTA" : "BORRADOR", conceptoId: p.conceptoId, claveSat: p.claveSat, fuenteClave: null, unidadVenta: p.unidadVenta, pregunta: p.pregunta ?? null, motivo: p.motivo, respuestas: {} };
    if (p.ruta === "CONFIRMAR_REVENTA") a = confirmarReventa(ctx, { ...estado(nombre), ...a });
    for (let i = 0; i < 8 && a.pregunta; i++) a = responder(ctx, { ...estado(nombre), ...a, pregunta: a.pregunta }, elegir(a.pregunta));
    return a;
  }
  function primera(q: NonNullable<Propuesta["pregunta"]>): string {
    if (q.tipo === "UNIDAD") return "H87";
    if (q.tipo === "CONFIRMACION") return "si";
    if (q.tipo === "NOMBRE") return "Producto de prueba";
    return q.sugerida ?? q.opciones.find((o) => !["uso-interno", "descartar", "ninguna", "otro", "buscar-todo"].includes(o.valor))!.valor;
  }

  it("un principio activo sin término del catálogo se reconoce como medicina y se busca en el segmento 51", () => {
    const p = identificar(ctx, { descripcion: "Sertralina 50 mg" });
    expect(p).toMatchObject({ ruta: "PREGUNTA", conceptoId: "C007", pregunta: { tipo: "BUSCAR", ambito: "51", sugerida: "clave:51141619" } });
    expect(recorrer("Sertralina 50 mg", p)).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C007", claveSat: "51141619" });
  });

  it("mupirocina tiene su propia clave del SAT", () => {
    const p = identificar(ctx, { descripcion: "Mupirocina pomada 2% 15 g" });
    expect(p.pregunta).toMatchObject({ tipo: "BUSCAR", sugerida: "clave:51101597" });
    expect(recorrer("Mupirocina pomada 2% 15 g", p)).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C007", claveSat: "51101597" });
  });

  it("medicina sin registro sanitario va a la tasa general con la misma clave", () => {
    const p = identificar(ctx, { descripcion: "Árnica en gel" });
    const r = recorrer("Árnica en gel", p, (q) => (q.tipo === "CONFIRMACION" ? "no" : primera(q)));
    expect(r).toMatchObject({ estado: "IDENTIFICADO", conceptoId: CONCEPTO_GENERAL, claveSat: "51212024" });
  });

  it("en la búsqueda de medicinas se puede salir a todo el catálogo", () => {
    const p = identificar(ctx, { descripcion: "Mupirocina pomada" });
    const r = responder(ctx, { ...estado("Mupirocina pomada"), pregunta: p.pregunta! }, "buscar-todo");
    expect(r).toMatchObject({ estado: "PREGUNTA", conceptoId: null, pregunta: { tipo: "BUSCAR" } });
    expect(r.pregunta!.ambito).toBeUndefined();
  });

  it("la clave decide el concepto según la ley del IVA", () => {
    const de = (clave: string) => conceptoDeClave(ctx, clave).conceptoId;
    expect(de("51141619")).toBe("C007"); // sertralina: medicamento
    expect(de("51191905")).toBe("C015"); // suplemento vitamínico: 16%
    expect(de("51102600")).toBe(CONCEPTO_GENERAL); // antibiótico veterinario
    expect(de("50202304")).toBe("C054"); // jugo: bebida al 16%
    expect(de("50151515")).toBe("C054"); // bebida de soya
    expect(de("50202201")).toBe(CONCEPTO_GENERAL); // cerveza
    expect(de("50161815")).toBe(CONCEPTO_GENERAL); // chicle
    expect(de("50201710")).toBe("C016"); // té de hoja: alimento
    expect(de("50131705")).toBe("C015"); // proteína de suero: suplemento
    expect(de("50404500")).toBe("C016"); // lentejas
    expect(de("53131615")).toBe("C053"); // higiene femenina: se confirma
    expect(de("60105608")).toBe(CONCEPTO_GENERAL); // libro de cocina
    expect(de("42142902")).toBe(CONCEPTO_GENERAL); // micas solas (la opción es para reclasificar)
  });

  it("una compra con clave sin familia queda lista con la ley para ese bien, sin expediente", () => {
    expect(identificar(ctx, { descripcion: "Recetario saludable", claveProveedor: "60105608", unidadCompra: "H87" })).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: CONCEPTO_GENERAL, claveSat: "60105608" });
    const ibu = identificar(ctx, { descripcion: "Ibuprofeno 400 mg 10 tabletas", claveProveedor: "51142106", unidadCompra: "XBX" });
    expect(ibu).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: "C007" });
    expect(identificar(ctx, { descripcion: "Jugo de naranja 1 L", claveProveedor: "50202304", unidadCompra: "H87" })).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: "C054" });
  });

  it("toallas sanitarias al 0%; otro producto íntimo con la misma clave va al 16%", () => {
    const p = identificar(ctx, { descripcion: "Toallas sanitarias nocturnas" });
    expect(p.conceptoId).toBe("C053");
    expect(recorrer("Toallas sanitarias nocturnas", p)).toMatchObject({ estado: "IDENTIFICADO", conceptoId: "C053" });
    const xml = identificar(ctx, { descripcion: "Pantiprotector diario", claveProveedor: "53131615", unidadCompra: "XPK" });
    expect(xml).toMatchObject({ ruta: "CONFIRMAR_REVENTA", conceptoId: "C053" });
    const r = recorrer("Pantiprotector diario", xml, (q) => (q.tipo === "CONFIRMACION" ? "no" : primera(q)));
    expect(r).toMatchObject({ estado: "IDENTIFICADO", conceptoId: CONCEPTO_GENERAL, claveSat: "53131615" });
  });

  it("los productos de todas las profesiones terminan identificados y ninguno en revisión", () => {
    const nombres = [
      "Cinta Coban", "Cepillo dental suave", "Pasta dental con flúor", "Guantes de nitrilo", "Cubrebocas tricapa", "Tiras reactivas", "Baumanómetro digital",
      "Termómetro digital", "Faja lumbar", "Medias de compresión", "Gel para ultrasonido", "Electrodos TENS", "Rompecabezas", "Espejo para terapia",
      "Lentes de sol", "Solución para lentes de contacto", "Pilas para aparato auditivo", "Protector solar", "Pañales para adulto", "Jugo verde",
      "Leche de almendra", "Avena", "Proteína whey", "Vitamina D", "Bastón", "Prueba de embarazo", "Lágrimas artificiales", "Crema humectante",
      "Plantillas", "Lentes graduados", "Aparato auditivo", "Suplemento de magnesio", "Agua oxigenada", "Libro de recetas", "Kit X-200", "Paracetamol 500 mg",
    ];
    const vistos = new Set<string>();
    for (const n of nombres) {
      const directo = recorrer(n, identificar(ctx, { descripcion: n }));
      expect(directo.estado, n).toBe("IDENTIFICADO");
      expect(directo.conceptoId, n).toBeTruthy();
      vistos.add(directo.conceptoId!);
      // «Ninguna de estas» u «Otra cosa» en la primera pregunta: se busca en el catálogo del SAT, nunca un expediente
      const p = identificar(ctx, { descripcion: n });
      if (p.pregunta?.opciones.some((o) => o.valor === "ninguna" || o.valor === "otro")) {
        let primeraVez = true;
        const r = recorrer(n, p, (q) => {
          if (primeraVez && q.opciones.some((o) => o.valor === "ninguna" || o.valor === "otro")) {
            primeraVez = false;
            return q.opciones.find((o) => o.valor === "ninguna" || o.valor === "otro")!.valor;
          }
          return primera(q);
        });
        expect(r.estado, `${n} · ninguna`).toBe("IDENTIFICADO");
      }
    }
    expect(vistos.size, [...vistos].join(" ")).toBeGreaterThanOrEqual(18);
  }, 30_000); // recorre los productos de las 18 profesiones contra todo el catálogo del SAT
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
