// Bloque 10: los errores que más pasan en la vida real, cada uno con lo que la persona ve.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { construirCfdi } from "@/lib/facturacion/cfdi";
import { ErrorTimbrado, PADRON_DE_PRUEBA, revisarComprobante } from "@/lib/facturacion/revision";
import { calcularFactura } from "@/lib/fiscal/motor";
import { validarRfc } from "@/lib/sat/rfc";
import { ErrorSellos, revisarSellos } from "@/lib/sat/sellos";
import { entradaMotor, FECHA, PACIENTE, renglonDe } from "./casos/armar";
import { CASOS_CONCEPTOS } from "./casos/conceptos";

const consulta = () => renglonDe(CASOS_CONCEPTOS.find((c) => c.conceptoId === "C011")!);
const cfdiPara = (receptor: Partial<typeof PACIENTE>, usoCfdi = "D01") =>
  construirCfdi(calcularFactura(entradaMotor([consulta()], { receptor: { ...PACIENTE, ...receptor }, usoCfdi })), { serie: "T", folio: 1 });
const rechazo = (f: () => void) => {
  try {
    f();
  } catch (e) {
    if (e instanceof ErrorTimbrado) return { codigo: e.codigo, mensaje: e.message };
    throw e;
  }
  return null;
};

describe("RFC mal escrito", () => {
  it.each([
    ["MISC491214B87", /último carácter no coincide/], // homoclave con un dígito equivocado
    ["MISC491314B86", /fecha dentro del RFC no existe/], // mes 13
    ["MISC4912B86", /13 caracteres .* o 12/], // le faltan caracteres
    ["MI5C491214B86", /formato correcto/], // un 5 en lugar de S
  ])("%s → no se acepta", (rfc, mensaje) => {
    const r = validarRfc(rfc);
    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toMatch(mensaje);
  });

  it("minúsculas, espacios y guiones se corrigen solos", () => {
    expect(validarRfc(" misc-491214-b86 ")).toMatchObject({ valido: true, rfc: "MISC491214B86", tipo: "FISICA" });
  });

  it("si llegara al timbrado, el servicio lo rechaza", () => {
    expect(rechazo(() => revisarComprobante(cfdiPara({ rfc: "MISC491214B87" })))).toMatchObject({ codigo: "receptor-rfc" });
  });
});

describe("sellos vencidos", () => {
  const f = (n: string) => readFileSync(`tests/fixtures/sellos/${n}`);
  const subir = (cer: string, ahora?: Date) => revisarSellos({ cer: f(cer), key: f("csd.key"), contrasena: "12345678a", rfc: "CACX7605101P8", ahora });

  it("al subirlos en el alta: un sello que ya venció no se acepta", () => {
    expect(() => subir("vencido.cer", FECHA)).toThrow(ErrorSellos);
    try {
      subir("vencido.cer", FECHA);
    } catch (e) {
      expect((e as ErrorSellos).codigo).toBe("vencido");
      expect((e as Error).message).toMatch(/venci/i);
    }
    const hoy = new Date("2026-12-28T18:00:00Z"); // el sello de prueba entró en vigor el 11 de diciembre de 2026
    expect(subir("csd.cer", hoy).vence.getTime()).toBeGreaterThan(hoy.getTime());
  });

  it("si vencen después del alta, ya no se puede timbrar y se dice qué hacer", () => {
    const r = calcularFactura(entradaMotor([consulta()], { emisor: { regimen: "612", cedula: "12345678", sellosVencen: new Date("2026-12-01T00:00:00Z") } }));
    expect(r.puedeTimbrar).toBe(false);
    expect(r.avisos.find((a) => a.nivel === "bloqueo")?.texto).toMatch(/sellos digitales vencieron.*súbelos/);
  });

  it("sin sellos tampoco", () => {
    const r = calcularFactura(entradaMotor([consulta()], { emisor: { regimen: "612", cedula: "12345678", sellosVencen: null } }));
    expect(r.puedeTimbrar).toBe(false);
  });
});

describe("timbre rechazado", () => {
  it("el nombre no coincide con el que tiene el SAT para ese RFC (RFC de prueba del SAT)", () => {
    const r = rechazo(() => revisarComprobante(cfdiPara({ nombre: "CECILIA MIRANDA" })));
    expect(r).toMatchObject({ codigo: "receptor-nombre" });
    expect(r!.mensaje).toMatch(/como aparece en su constancia/);
  });

  it("acentos, minúsculas y espacios de más no son un error de nombre", () => {
    expect(rechazo(() => revisarComprobante(cfdiPara({ nombre: "  Cecilia Miranda Sánchez " })))).toBeNull();
  });

  it("un RFC que no es de prueba no se revisa contra el padrón (eso lo hace el SAT)", () => {
    expect(rechazo(() => revisarComprobante(cfdiPara({ rfc: "GODE561231GR8", nombre: "Cualquier nombre" })))).toBeNull();
    expect(Object.keys(PADRON_DE_PRUEBA)).not.toContain("GODE561231GR8");
  });

  it("código postal que no existe y uso que no le toca a su régimen", () => {
    expect(rechazo(() => revisarComprobante(cfdiPara({ codigoPostal: "00000" })))).toMatchObject({ codigo: "receptor-cp" });
    const conUso = cfdiPara({});
    conUso.use = "G01";
    conUso.customer.tax_system = "605";
    expect(rechazo(() => revisarComprobante(conUso))).toMatchObject({ codigo: "uso" });
  });

  it("los RFC de prueba del sembrado y de las pruebas tienen su nombre bien escrito", () => {
    for (const [rfc] of Object.entries(PADRON_DE_PRUEBA)) expect(validarRfc(rfc).valido, rfc).toBe(true);
  });
});
