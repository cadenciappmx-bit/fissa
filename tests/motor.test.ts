import { describe, expect, it } from "vitest";
import catalogos from "../data/sat/catalogos.json";
import { calcularBase, calcularFactura, r2, type EntradaMotor, type RenglonEntrada } from "@/lib/fiscal/motor";
import { buscarClave, buscarClaves } from "@/lib/sat/claves";

const AHORA = new Date("2026-12-11T12:00:00Z");

const CONSULTA: RenglonEntrada = {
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

const PACIENTE = { rfc: "MISC491214B86", nombre: "CECILIA MIRANDA SANCHEZ", regimen: "605", codigoPostal: "06300", persona: "FISICA" as const };
const EMPRESA = { rfc: "EKU9003173C9", nombre: "ESCUELA KEMPER URGATE", regimen: "601", codigoPostal: "42501", persona: "MORAL" as const };

function entrada(cambios: Partial<EntradaMotor> = {}): EntradaMotor {
  return {
    emisor: { regimen: "612", profesion: "podologia", tituloMedico: false, sellosVencen: new Date("2030-01-01") },
    consultorio: { zona: "GENERAL", avisoFronterizo: false, codigoPostal: "06700" },
    receptor: PACIENTE,
    renglones: [CONSULTA],
    pago: { forma: "28", pendiente: false },
    usoCfdi: "D01",
    usos: catalogos.usosCfdi,
    ahora: AHORA,
    ...cambios,
  };
}

const reglas = (r: ReturnType<typeof calcularFactura>, nivel?: string) =>
  r.avisos.filter((a) => !nivel || a.nivel === nivel).map((a) => a.regla);

describe("IVA por profesión, concepto y consultorio", () => {
  it("podología al 16% con precio que incluye IVA (fila 2 del catálogo)", () => {
    const r = calcularFactura(entrada());
    expect(r).toMatchObject({ subtotal: 517.24, iva: 82.76, total: 600, metodoPago: "PUE", formaPago: "28", usoCfdi: "D01", puedeTimbrar: true });
    expect(r.renglones[0]).toMatchObject({ tratamiento: "TASA_16", valorUnitario: 517.241379, unidad: "E48" });
  });

  it("precio antes de IVA: el IVA se suma", () => {
    const r = calcularFactura(entrada({ renglones: [{ ...CONSULTA, precio: 500, precioConIva: false, cantidad: 2 }] }));
    expect(r).toMatchObject({ subtotal: 1000, iva: 160, total: 1160 });
  });

  it("consultorio fronterizo con aviso: 8% (regla estimulo-fronterizo)", () => {
    const r = calcularFactura(entrada({ consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, codigoPostal: "22000" } }));
    expect(r).toMatchObject({ subtotal: 555.56, iva: 44.44, total: 600 });
    expect(r.renglones[0].tratamiento).toBe("TASA_8");
    expect(reglas(r)).toContain("estimulo-fronterizo");
  });

  it("frontera sin aviso: 16%", () => {
    const r = calcularFactura(entrada({ consultorio: { zona: "FRONTERIZA_SUR", avisoFronterizo: false, codigoPostal: "30700" } }));
    expect(r.renglones[0].tratamiento).toBe("TASA_16");
  });

  it("una clave que el SAT excluye del estímulo va al 16% aunque haya aviso", () => {
    const r = calcularFactura(
      entrada({
        consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, codigoPostal: "22000" },
        renglones: [{ ...CONSULTA, claveConEstimulo: false }],
      }),
    );
    expect(r.renglones[0].tratamiento).toBe("TASA_16");
    expect(r.avisos.find((a) => a.regla === "estimulo-fronterizo")?.texto).toMatch(/no tiene estímulo/);
  });

  it("médico: consulta exenta y medicina a tasa 0%, separadas (reglas 12, 13 y 15)", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "612", profesion: "medicina-general", tituloMedico: true, sellosVencen: new Date("2030-01-01") },
        consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, codigoPostal: "22000" },
        renglones: [
          { ...CONSULTA, descripcion: "Consulta médica", iva: "EXENTO", claveSat: "85121501", precio: 800 },
          { ...CONSULTA, descripcion: "Medicina", tipo: "PRODUCTO", iva: "TASA_0", claveSat: "51101805", unidad: "XBX", precio: 200 },
        ],
      }),
    );
    expect(r.renglones.map((x) => x.tratamiento)).toEqual(["EXENTO", "TASA_0"]);
    expect(r).toMatchObject({ subtotal: 1000, iva: 0, total: 1000 });
    expect(reglas(r)).toEqual(expect.arrayContaining(["medico-vende-medicinas", "factura-mixta"]));
    expect(reglas(r)).not.toContain("estimulo-fronterizo"); // lo exento y el 0% no cambian
  });

  it("muestra la nota de los conceptos «Por verificar»", () => {
    const r = calcularFactura(entrada({ renglones: [{ ...CONSULTA, porVerificar: "Confirmar con SAT…" }] }));
    expect(r.avisos).toContainEqual({ regla: "por-verificar", nivel: "info", texto: "Confirmar con SAT…", renglon: 0 });
  });

  it("producto sin unidad usa pieza; servicio, unidad de servicio (reglas 9 y 10)", () => {
    const r = calcularFactura(
      entrada({ renglones: [{ ...CONSULTA, unidad: null }, { ...CONSULTA, tipo: "PRODUCTO", unidad: null, claveSat: "46182208" }] }),
    );
    expect(r.renglones.map((x) => x.unidad)).toEqual(["E48", "H87"]);
  });
});

describe("pago", () => {
  it("efectivo con uso deducible avisa que no es deducible (regla 3)", () => {
    const r = calcularFactura(entrada({ pago: { forma: "01", pendiente: false } }));
    expect(r.formaPago).toBe("01");
    expect(reglas(r, "aviso")).toContain("pago-efectivo");
    expect(r.puedeTimbrar).toBe(true);
  });

  it("pago pendiente: PPD y forma 99 (regla 4)", () => {
    const r = calcularFactura(entrada({ pago: { forma: null, pendiente: true } }));
    expect(r).toMatchObject({ metodoPago: "PPD", formaPago: "99", puedeTimbrar: true });
    expect(reglas(r)).toContain("pago-transferencia-tarjeta");
  });

  it("sin forma de pago no se timbra", () => {
    expect(calcularFactura(entrada({ pago: { forma: null, pendiente: false } })).puedeTimbrar).toBe(false);
  });
});

describe("uso de la factura", () => {
  it("paciente en RESICO no puede deducir (reglas 2 y 5)", () => {
    const resico = { ...PACIENTE, regimen: "626" };
    const r = calcularFactura(entrada({ receptor: resico }));
    expect(r.puedeTimbrar).toBe(false);
    expect(reglas(r, "bloqueo")).toContain("paciente-resico");
    const g03 = calcularFactura(entrada({ receptor: resico, usoCfdi: "G03" }));
    expect(g03.puedeTimbrar).toBe(true);
    expect(reglas(g03, "info")).toContain("paciente-resico");
  });

  it("psicología y nutrición: aviso del título registrado para deducir (regla 2)", () => {
    const r = calcularFactura(entrada({ emisor: { regimen: "612", profesion: "psicologia", tituloMedico: false, sellosVencen: new Date("2030-01-01") } }));
    expect(reglas(r, "aviso")).toContain("deduccion");
  });

  it("D02 pide el certificado de incapacidad o discapacidad (regla 17)", () => {
    expect(reglas(calcularFactura(entrada({ usoCfdi: "D02" })), "aviso")).toContain("discapacidad-d02");
  });

  it("lentes graduados: tope y descripción (regla 18)", () => {
    const lentes = { ...CONSULTA, descripcion: "Lentes graduados", tipo: "PRODUCTO" as const, claveSat: "42142913", unidad: "PR" };
    expect(reglas(calcularFactura(entrada({ renglones: [lentes] })), "aviso")).toContain("lentes-graduados");
  });

  it("una empresa no puede pedir gastos médicos", () => {
    const r = calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "D01" }));
    expect(reglas(r, "bloqueo")).toContain("deduccion");
  });
});

describe("retenciones cuando paga una empresa", () => {
  const precio = { ...CONSULTA, precio: 1000, precioConIva: false };

  it("612: 10% de ISR y dos terceras partes del IVA (regla 6)", () => {
    const r = calcularFactura(entrada({ receptor: EMPRESA, usoCfdi: "G03", renglones: [precio] }));
    expect(r).toMatchObject({ subtotal: 1000, iva: 160, isrRetenido: 100, ivaRetenido: 106.67, total: 953.33 });
    expect(r.renglones[0]).toMatchObject({ tasaIsrRetenido: 0.1, tasaIvaRetenido: 0.106667 });
    expect(reglas(r)).toContain("retencion-612");
  });

  it("612 en la frontera: la retención de IVA es dos terceras partes del 8%", () => {
    const r = calcularFactura(
      entrada({ receptor: EMPRESA, usoCfdi: "G03", renglones: [precio], consultorio: { zona: "FRONTERIZA_NORTE", avisoFronterizo: true, codigoPostal: "22000" } }),
    );
    expect(r).toMatchObject({ iva: 80, isrRetenido: 100, ivaRetenido: 53.33, total: 926.67 });
  });

  it("RESICO: 1.25% de ISR sobre todo, IVA retenido solo del servicio (regla 7)", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "626", profesion: "podologia", tituloMedico: false, sellosVencen: new Date("2030-01-01") },
        receptor: EMPRESA,
        usoCfdi: "G03",
        renglones: [precio, { ...precio, descripcion: "Plantillas", tipo: "PRODUCTO", claveSat: "46182208", unidad: "PR" }],
      }),
    );
    expect(r).toMatchObject({ subtotal: 2000, iva: 320, isrRetenido: 25, ivaRetenido: 106.67, total: 2188.33 });
    expect(reglas(r)).toContain("retencion-626");
  });

  it("médico exento: retiene ISR pero no IVA (regla 14)", () => {
    const r = calcularFactura(
      entrada({
        emisor: { regimen: "612", profesion: "medicina-general", tituloMedico: true, sellosVencen: new Date("2030-01-01") },
        receptor: EMPRESA,
        usoCfdi: "G03",
        renglones: [{ ...precio, iva: "EXENTO", claveSat: "85121501" }],
      }),
    );
    expect(r).toMatchObject({ iva: 0, isrRetenido: 100, ivaRetenido: 0, total: 900 });
    expect(reglas(r)).toContain("retencion-medico-empresa");
  });

  it("una persona física no retiene", () => {
    const r = calcularFactura(entrada({ renglones: [precio] }));
    expect(r).toMatchObject({ isrRetenido: 0, ivaRetenido: 0, total: 1160 });
  });
});

describe("bloqueos y público en general", () => {
  it("sellos vencidos o sin subir", () => {
    const vencidos = calcularFactura(entrada({ emisor: { regimen: "612", profesion: "podologia", tituloMedico: false, sellosVencen: new Date("2026-01-01") } }));
    expect(vencidos.avisos.find((a) => a.nivel === "bloqueo")?.texto).toMatch(/vencieron/);
    const sin = calcularFactura(entrada({ emisor: { regimen: "612", profesion: "podologia", tituloMedico: false, sellosVencen: null } }));
    expect(sin.puedeTimbrar).toBe(false);
  });

  it("concepto sin clave del SAT o con precio en cero", () => {
    const r = calcularFactura(entrada({ renglones: [{ ...CONSULTA, claveSat: null }, { ...CONSULTA, precio: 0 }] }));
    expect(r.avisos.filter((a) => a.nivel === "bloqueo").map((a) => a.renglon)).toEqual([0, 1]);
  });

  it("sin paciente: público en general, uso S01 y a la factura global (regla 11)", () => {
    const r = calcularFactura(entrada({ receptor: null, usoCfdi: null }));
    expect(r).toMatchObject({ ventaPublico: true, usoCfdi: "S01", puedeTimbrar: true });
    expect(r.receptor).toMatchObject({ rfc: "XAXX010101000", nombre: "PUBLICO EN GENERAL", regimen: "616", codigoPostal: "06700" });
    expect(reglas(r)).toContain("factura-global");
    expect(calcularFactura(entrada({ receptor: null, pago: { forma: null, pendiente: true } })).puedeTimbrar).toBe(false);
  });
});

describe("redondeo", () => {
  it("con IVA incluido, los totales dan exactamente lo que paga el paciente", () => {
    const fallas: string[] = [];
    for (const tasa of [0.16, 0.08]) {
      for (let centavos = 1; centavos <= 2000000; centavos += 7) {
        for (const cantidad of [1, 2, 3, 7]) {
          const precio = centavos / 100;
          const b = calcularBase(precio, cantidad, tasa, true);
          if (r2(r2(b.importe) + r2(b.iva)) !== r2(precio * cantidad)) fallas.push(`${precio} × ${cantidad} al ${tasa}`);
        }
      }
    }
    expect(fallas.slice(0, 10)).toEqual([]);
  });

  it("también al juntar varios renglones", () => {
    let semilla = 7;
    const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 5000; i++) {
      const renglones = Array.from({ length: 1 + Math.floor(azar() * 5) }, () => ({
        ...CONSULTA,
        precio: Math.round(azar() * 300000) / 100 + 0.01,
        cantidad: 1 + Math.floor(azar() * 4),
      }));
      const r = calcularFactura(entrada({ renglones }));
      const pagado = r2(renglones.reduce((s, x) => s + r2(x.precio * x.cantidad), 0));
      expect(r.total).toBe(pagado);
    }
  });
});

describe("catálogo de claves del SAT", () => {
  it("encuentra claves y su marca de estímulo", () => {
    expect(buscarClave("85121703")).toEqual({ clave: "85121703", descripcion: "Servicios de podiatras", estimuloFronterizo: true });
    expect(buscarClave("42203605")?.estimuloFronterizo).toBe(false);
    expect(buscarClave("99999999")).toBeNull();
    expect(buscarClaves("plantillas zapatos").map((c) => c.clave)).toContain("46182208");
  });
});
