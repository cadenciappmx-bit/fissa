import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ErrorCompra, leerCompra } from "@/lib/compras/cfdi-compra";
import { xmlDeLaSubida } from "@/lib/gastos/importar";
import { categoriaPorClave, estadoGasto, type GastoParaRevisar } from "@/lib/gastos/reglas";
import { xmlCompra } from "./ayuda/compra";

const MIO = "CACX7605101P8";
const base: GastoParaRevisar = { total: 1160, fecha: new Date("2026-12-10T16:00:00Z"), formaPago: "03", metodoPago: "PUE", usoCfdi: "G03", categoria: "renta", pagada: null, excluida: false };

describe("Mis gastos: qué cuenta", () => {
  it("un gasto pagado con transferencia y uso G03 se deduce y resta su IVA en su mes", () => {
    expect(estadoGasto(base)).toMatchObject({ isr: true, iva: true, cuando: base.fecha, texto: "Deducible" });
  });

  it("efectivo de más de $2,000 no se deduce ni resta su IVA; hasta $2,000 sí", () => {
    expect(estadoGasto({ ...base, formaPago: "01", total: 2000.01 })).toMatchObject({ isr: false, iva: false, cuando: null, texto: "No deducible" });
    expect(estadoGasto({ ...base, formaPago: "01", total: 2000 })).toMatchObject({ isr: true, iva: true });
  });

  it("la gasolina pagada en efectivo no se deduce por ningún monto", () => {
    expect(estadoGasto({ ...base, categoria: "gasolina", formaPago: "01", total: 300 })).toMatchObject({ isr: false, iva: false });
    expect(estadoGasto({ ...base, categoria: "gasolina", formaPago: "04", total: 300 })).toMatchObject({ isr: true, iva: true });
  });

  it("usos de deducción personal o sin efectos fiscales no son del consultorio", () => {
    expect(estadoGasto({ ...base, usoCfdi: "D01" })).toMatchObject({ isr: false, texto: "Deducción personal" });
    expect(estadoGasto({ ...base, usoCfdi: "S01" })).toMatchObject({ isr: false, texto: "Sin efectos fiscales" });
  });

  it("a crédito (PPD) cuenta hasta que se marca pagada, en el mes del pago", () => {
    expect(estadoGasto({ ...base, metodoPago: "PPD", formaPago: "99" })).toMatchObject({ isr: false, cuando: null, texto: "A crédito" });
    const pagada = new Date("2027-01-05T18:00:00Z");
    expect(estadoGasto({ ...base, metodoPago: "PPD", formaPago: "99", pagada })).toMatchObject({ isr: true, iva: true, cuando: pagada });
  });

  it("una inversión resta su IVA pero no su ISR; lo excluido no cuenta", () => {
    expect(estadoGasto({ ...base, usoCfdi: "I04" })).toMatchObject({ isr: false, iva: true, texto: "Inversión" });
    expect(estadoGasto({ ...base, excluida: true })).toMatchObject({ isr: false, iva: false, texto: "No es del consultorio" });
  });

  it("las compras viejas sin forma de pago siguen contando como antes", () => {
    expect(estadoGasto({ ...base, formaPago: null, metodoPago: null, usoCfdi: null, categoria: null })).toMatchObject({ isr: true, iva: true });
  });

  it("reconoce de qué es el gasto por la clave del SAT", () => {
    expect(categoriaPorClave("80131502")).toBe("renta");
    expect(categoriaPorClave("83101801")).toBe("servicios");
    expect(categoriaPorClave("83111603")).toBe("telefono");
    expect(categoriaPorClave("15101506")).toBe("gasolina");
    expect(categoriaPorClave("42311505")).toBe("material");
    expect(categoriaPorClave("84111502")).toBe("profesionales");
    expect(categoriaPorClave("10101500")).toBe("otros");
  });
});

describe("Mis gastos: lectura de los XML", () => {
  it("lee forma de pago, método y uso del XML", () => {
    const c = leerCompra(xmlCompra({ receptor: MIO, formaPago: "03", metodoPago: "PUE", usoCfdi: "G03", lineas: [{ desc: "Renta", clave: "80131502", unidad: "E48" }] }), MIO);
    expect(c).toMatchObject({ formaPago: "03", metodoPago: "PUE", usoCfdi: "G03", subtotal: 200, iva: 32 });
  });

  it("una factura que emitió la misma cuenta se explica: va en Mis facturas", () => {
    const propia = xmlCompra({ emisor: MIO, receptor: "EKU9003173C9", lineas: [{ desc: "Consulta", clave: "85121600", unidad: "E48" }] });
    expect(() => leerCompra(propia, MIO)).toThrow(ErrorCompra);
    try {
      leerCompra(propia, MIO);
    } catch (e) {
      expect((e as ErrorCompra).codigo).toBe("propia");
    }
  });

  it("saca los XML de un ZIP del SAT y rechaza lo que no es XML", async () => {
    const a = xmlCompra({ receptor: MIO, uuid: "5A1B2C3D-0000-4000-8000-00000000B001", lineas: [{ desc: "Luz", clave: "83101801", unidad: "E48" }] });
    const zip = zipSync({ "recibidas/A.xml": strToU8(a), "recibidas/B.xml": strToU8(a), "leeme.txt": strToU8("hola"), "__MACOSX/._A.xml": strToU8("x") });
    const r = await xmlDeLaSubida([new File([zip], "sat.zip"), new File(["hola"], "foto.jpg")]);
    expect(r.leidos.map((x) => x.nombre)).toEqual(["A.xml", "B.xml"]);
    expect(r.rechazados).toEqual([{ archivo: "foto.jpg", resultado: "rechazada", error: "Sube archivos .xml o un .zip con tus XML." }]);
    const roto = await xmlDeLaSubida([new File(["no soy zip"], "roto.zip")]);
    expect(roto.rechazados[0]).toMatchObject({ resultado: "rechazada" });
  });
});
