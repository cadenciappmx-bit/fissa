import { describe, expect, it } from "vitest";
import { ErrorCompra, leerCompra } from "@/lib/compras/cfdi-compra";
import { leerXml } from "@/lib/compras/xml-seguro";
import { validarGtin } from "@/lib/compras/gtin";
import { xmlCompra } from "./ayuda/compra";

const RFC = "CACX7605101P8";
const cuatro = [
  { desc: "Crema cosmética para pies 100 ml", clave: "53131614", unidad: "H87", sku: "CR-100" },
  { desc: "Vendaje de gasa 10 cm caja con 12", clave: "42311511", unidad: "XBX", sku: "VG-10" },
  { desc: "Plantillas para zapatos talla 26", clave: "46182208", unidad: "PR", sku: "PL-26" },
  { desc: "Rodillera articulada", clave: "01010101", unidad: "H87", sku: "RD-01" },
];

function codigo(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof ErrorCompra ? e.codigo : "otro";
  }
}

describe("lectura de facturas de compra", () => {
  it("lee los cuatro conceptos con su procedencia (proveedor, SKU, unidad y clave)", () => {
    const c = leerCompra(xmlCompra({ lineas: cuatro }), RFC);
    expect(c.uuid).toBe("5A1B2C3D-0000-4000-8000-00000000A001");
    expect(c.emisor.rfc).toBe("EKU9003173C9");
    expect(c.conceptos).toHaveLength(4);
    expect(c.conceptos[1]).toMatchObject({ indice: 1, claveProdServ: "42311511", claveUnidad: "XBX", noIdentificacion: "VG-10" });
    expect(c.conceptos[3].claveProdServ).toBe("01010101");
  });

  it("acepta cualquier prefijo o el espacio por omisión", () => {
    for (const prefijo of ["cfdi", "c", ""]) {
      expect(leerCompra(xmlCompra({ lineas: cuatro, prefijo }), RFC).conceptos).toHaveLength(4);
    }
  });

  it("rechaza un espacio de nombres que no es el del CFDI 4.0", () => {
    const xml = xmlCompra({ lineas: cuatro }).replace("http://www.sat.gob.mx/cfd/4", "http://www.sat.gob.mx/cfd/3");
    expect(codigo(() => leerCompra(xml, RFC))).toBe("formato");
  });

  it("rechaza XML mal formado, DTD y entidades externas", () => {
    expect(codigo(() => leerCompra("<cfdi:Comprobante>", RFC))).toBe("formato");
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro }).replace("</cfdi:Conceptos>", ""), RFC))).toBe("formato");
    const xxe = `<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]>` + xmlCompra({ lineas: cuatro }).replace(/^<\?xml[^>]*>/, "");
    expect(codigo(() => leerCompra(xxe, RFC))).toBe("formato");
    expect(() => leerXml('<a b="&x;"/>')).toThrow(/entidades/);
  });

  it("rechaza una compra a nombre de otro RFC", () => {
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro, receptor: "MISC491214B86" }), RFC))).toBe("receptor-ajeno");
  });

  it("rechaza otras versiones, egresos, sin timbre o con sello alterado", () => {
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro, version: "3.3" }), RFC))).toBe("version");
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro, tipo: "E" }), RFC))).toBe("tipo");
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro, uuid: "no-es-uuid" }), RFC))).toBe("timbre");
    expect(codigo(() => leerCompra(xmlCompra({ lineas: cuatro, selloTimbre: "OTRO" }), RFC))).toBe("integridad");
  });
});

describe("códigos de barras", () => {
  it("valida el dígito verificador y conserva los ceros iniciales", () => {
    expect(validarGtin("7501234567893")).toEqual({ valido: true, gtin: "7501234567893" });
    expect(validarGtin("00012345600012")).toEqual({ valido: true, gtin: "00012345600012" });
    expect(validarGtin("7501234567890").valido).toBe(false);
    expect(validarGtin("12345").valido).toBe(false);
    expect(validarGtin("00000000").valido).toBe(false);
  });
});
