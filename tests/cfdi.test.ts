import { describe, expect, it } from "vitest";
import catalogos from "../data/sat/catalogos.json";
import { calcularFactura, type EntradaMotor, type RenglonEntrada } from "@/lib/fiscal/motor";
import { construirCfdi, totalesDelCfdi } from "@/lib/facturacion/cfdi";
import { ErrorTimbrado, revisarComprobante } from "@/lib/facturacion/revision";

const SERVICIO: RenglonEntrada = {
  descripcion: "Consulta podológica",
  tipo: "SERVICIO",
  iva: "TASA_16",
  claveSat: "85121703",
  unidad: "E48",
  claveConEstimulo: true,
  cantidad: 1,
  precio: 600,
  precioConIva: true,
};
const PRODUCTO: RenglonEntrada = { ...SERVICIO, descripcion: "Plantillas", tipo: "PRODUCTO", claveSat: "46182208", unidad: "PR" };
const SIN_ESTIMULO: RenglonEntrada = { ...PRODUCTO, descripcion: "Software", claveSat: "42203605", unidad: "H87", claveConEstimulo: false };

const PACIENTE = { rfc: "MISC491214B86", nombre: "CECILIA MIRANDA SANCHEZ", regimen: "605", codigoPostal: "06300", persona: "FISICA" as const };
const EMPRESA = { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" as const };
const GENERAL = { zona: "GENERAL" as const, avisoFronterizo: false, codigoPostal: "06700" };
const FRONTERA = { zona: "FRONTERIZA_NORTE" as const, avisoFronterizo: true, acuseEstimulo: "ACUSE-1", codigoPostal: "22000" };

function entrada(cambios: Partial<EntradaMotor> = {}): EntradaMotor {
  return {
    emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
    consultorio: GENERAL,
    receptor: PACIENTE,
    renglones: [SERVICIO],
    pago: { forma: "03", pendiente: false },
    usoCfdi: "D01",
    usos: catalogos.usosCfdi,
    ahora: new Date("2026-12-11T12:00:00Z"),
    ...cambios,
  };
}

const cfdi = (r: ReturnType<typeof calcularFactura>) => construirCfdi(r, { serie: "A", folio: 1 });

describe("comprobante para timbrar", () => {
  it("exento y tasa 0% son distintos en el comprobante", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2030-01-01") },
        renglones: [
          { ...SERVICIO, descripcion: "Consulta médica", iva: "EXENTO", claveSat: "85121501", precio: 800 },
          { ...PRODUCTO, descripcion: "Medicina", iva: "TASA_0", claveSat: "51101805", unidad: "XBX", precio: 200 },
        ],
      }),
    );
    const c = cfdi(r);
    // FacturAPI pide rate aunque sea exento; el XML sale sin TasaOCuota ni Importe (comprobado en la prueba de contrato).
    expect(c.items[0].product.taxes).toEqual([{ type: "IVA", factor: "Exento", rate: 0 }]);
    expect(c.items[1].product.taxes).toEqual([{ type: "IVA", factor: "Tasa", rate: 0 }]);
    expect(totalesDelCfdi(c)).toEqual({ subtotal: 1000, trasladados: 0, retenidos: 0, total: 1000 });
  });

  it("lleva las retenciones cuando paga una empresa", () => {
    const r = calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "G03" }));
    expect(cfdi(r).items[0].product.taxes).toEqual([
      { type: "IVA", factor: "Tasa", rate: 0.16 },
      { type: "ISR", factor: "Tasa", rate: 0.1, withholding: true },
      { type: "IVA", factor: "Tasa", rate: 0.106667, withholding: true },
    ]);
    // ISR 51.72 e IVA 55.17 se redondean cada uno: 106.89, no 106.90.
    expect(r).toMatchObject({ isrRetenido: 51.72, ivaRetenido: 55.17, total: 493.11 });
    expect(totalesDelCfdi(cfdi(r)).total).toBe(493.11);
  });

  it("el total del comprobante cuadra con el del motor en todos los casos", () => {
    const fallas: string[] = [];
    const casos: [string, Partial<EntradaMotor>][] = [
      ["paciente", {}],
      ["empresa 612", { receptor: EMPRESA, usoCfdi: "G03" }],
      ["empresa 626", { receptor: EMPRESA, usoCfdi: "G03", emisor: { regimen: "626", cedula: "12345678", sellosVencen: new Date("2030-01-01") } }],
      ["frontera", { consultorio: FRONTERA }],
      ["frontera empresa", { consultorio: FRONTERA, receptor: EMPRESA, usoCfdi: "G03" }],
    ];
    const mezclas: [string, RenglonEntrada[]][] = [
      ["servicio", [SERVICIO]],
      ["servicio y producto", [SERVICIO, { ...PRODUCTO, cantidad: 2 }]],
      ["8% y 16% juntos", [SERVICIO, SIN_ESTIMULO, { ...PRODUCTO, cantidad: 3 }]],
    ];
    for (const [nombre, cambios] of casos)
      for (const [mezcla, renglones] of mezclas)
        for (let precio = 1; precio <= 3000; precio += 7)
          for (const conIva of [true, false]) {
            const r = calcularFactura(
              entrada({ ...cambios, renglones: renglones.map((x, i) => ({ ...x, precio: precio + i * 13.37, precioConIva: conIva })) }),
            );
            const t = totalesDelCfdi(cfdi(r));
            if (t.total !== r.total || t.subtotal !== r.subtotal || t.trasladados !== r.iva)
              fallas.push(`${nombre} · ${mezcla} · $${precio} ${conIva ? "con" : "sin"} IVA: motor ${r.total}, comprobante ${t.total}`);
          }
    expect(fallas.slice(0, 5)).toEqual([]);
  });
});

describe("revisión del simulador antes de timbrar", () => {
  const error = (fn: () => void) => {
    try {
      fn();
      return null;
    } catch (e) {
      return e instanceof ErrorTimbrado ? e.codigo : String(e);
    }
  };

  it("acepta un comprobante correcto", () => {
    expect(error(() => revisarComprobante(cfdi(calcularFactura(entrada()))))).toBeNull();
    expect(error(() => revisarComprobante(cfdi(calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "G03" })))))).toBeNull();
  });

  it("rechaza datos que el SAT no acepta", () => {
    const bueno = () => cfdi(calcularFactura(entrada()));
    const con = (cambio: (c: ReturnType<typeof bueno>) => void) => {
      const c = bueno();
      cambio(c);
      return error(() => revisarComprobante(c));
    };
    expect(con((c) => (c.customer.tax_id = "XXXX"))).toBe("receptor-rfc");
    expect(con((c) => (c.customer.tax_system = "999"))).toBe("receptor-regimen");
    expect(con((c) => (c.customer.address.zip = "00000"))).toBe("receptor-cp");
    expect(con((c) => (c.use = "G03x"))).toBe("uso");
    expect(con((c) => (c.items[0].product.product_key = "99999999"))).toBe("clave");
    expect(con((c) => (c.items[0].product.unit_key = "ZZZ"))).toBe("unidad");
    expect(con((c) => (c.items = []))).toBe("conceptos");
  });
});
