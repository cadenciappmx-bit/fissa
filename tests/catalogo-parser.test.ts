import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  claveRegla,
  leerCsv,
  parseCatalogo,
  parseClaveSat,
  parseFuentes,
  parseIva,
  parseReglas,
} from "@/lib/fiscal/catalogo-parser";
import profesiones from "../data/catalogo-fiscal/profesiones.json";

const catalogo = JSON.parse(readFileSync("data/catalogo-fiscal/catalogo.json", "utf8")).filas;
const reglas = JSON.parse(readFileSync("data/catalogo-fiscal/reglas.json", "utf8")).filas;

describe("hoja del catálogo fiscal", () => {
  const c = parseCatalogo(catalogo);
  const r = parseReglas(reglas);

  it("lee los 41 conceptos y las 21 reglas sin errores", () => {
    expect(c.errores).toEqual([]);
    expect(r.errores).toEqual([]);
    expect(c.registros).toHaveLength(41);
    expect(r.registros).toHaveLength(21);
  });

  it("cada concepto facturable solo tiene clave SAT de 8 dígitos o ninguna", () => {
    for (const x of c.registros) {
      if (x.claveSat !== null) expect(x.claveSat).toMatch(/^\d{8}$/);
    }
  });

  it("podología, optometría y demás profesiones sin título de médico van al 16% en servicios", () => {
    const sinTitulo = ["Podología", "Optometría", "Psicología", "Nutrición", "Fisioterapia", "Enfermería"];
    const servicios = c.registros.filter((x) => sinTitulo.includes(x.profesion) && x.tipo === "SERVICIO");
    expect(servicios.length).toBeGreaterThan(0);
    for (const s of servicios) expect(s.iva, s.concepto).toBe("TASA_16");
  });

  it("las consultas médicas y dentales van exentas", () => {
    const consultaMedica = c.registros.find((x) => x.concepto === "Consulta médica");
    expect(consultaMedica?.iva).toBe("EXENTO");
    expect(c.registros.find((x) => x.concepto === "Consulta y tratamiento dental")?.iva).toBe("EXENTO");
  });

  it("medicina de patente aparte va a tasa 0% y sin clave fija", () => {
    const m = c.registros.find((x) => x.concepto.startsWith("Medicina de patente"));
    expect(m).toMatchObject({ iva: "TASA_0", claveSat: null, profesion: "Todas las profesiones" });
  });

  it("los insumos aplicados en consulta son parte del servicio", () => {
    const partes = c.registros.filter((x) => x.tipo === "PARTE_DEL_SERVICIO");
    expect(partes).toHaveLength(2);
    for (const p of partes) expect(p.iva).toBe("SEGUN_SERVICIO");
  });

  it("todas las reglas tienen clave estable y única", () => {
    const claves = r.registros.map((x) => x.clave);
    expect(new Set(claves).size).toBe(21);
    expect(claves).toContain("pago-efectivo");
    expect(claves).toContain("estimulo-fronterizo");
    expect(claves).toContain("exento-vs-tasa-0");
  });

  it("cada grupo de profesiones.json existe en la hoja y cada fila de la hoja tiene profesión que la usa", () => {
    const enHoja = new Set(c.registros.map((x) => x.profesion));
    const usados = new Set(profesiones.profesiones.flatMap((p) => p.grupos));
    for (const g of usados) expect(enHoja, g).toContain(g);
    for (const h of enHoja) expect(usados, h).toContain(h);
  });
});

describe("lectura de valores", () => {
  it("IVA", () => {
    expect(parseIva("16%")).toBe("TASA_16");
    expect(parseIva("0.16")).toBe("TASA_16");
    expect(parseIva("0%")).toBe("TASA_0");
    expect(parseIva("Exento")).toBe("EXENTO");
    expect(parseIva("16% en el servicio")).toBe("SEGUN_SERVICIO");
    expect(parseIva("Exento en el servicio")).toBe("SEGUN_SERVICIO");
    expect(parseIva("16% o Exento")).toBe("VARIABLE");
    expect(parseIva("8%")).toBeNull();
  });

  it("clave SAT", () => {
    expect(parseClaveSat("'85121703")).toBe("85121703");
    expect(parseClaveSat("Según medicamento")).toBeNull();
    expect(parseClaveSat("8512170")).toBeNull();
  });

  it("fuentes en markdown, URL suelta o texto", () => {
    expect(parseFuentes("[SAT](https://sat.gob.mx/x)\n[IDC](https://idconline.mx/y)")).toEqual([
      { etiqueta: "SAT", url: "https://sat.gob.mx/x" },
      { etiqueta: "IDC", url: "https://idconline.mx/y" },
    ]);
    expect(parseFuentes("https://www.sat.gob.mx/a")).toEqual([{ etiqueta: "sat.gob.mx", url: "https://www.sat.gob.mx/a" }]);
    expect(parseFuentes("DOF, estímulo fronterizo")).toEqual([{ etiqueta: "DOF, estímulo fronterizo" }]);
  });

  it("clave de regla no depende de acentos ni mayúsculas", () => {
    expect(claveRegla("El paciente pagó en efectivo")).toBe("pago-efectivo");
    expect(claveRegla("EL PACIENTE PAGO EN EFECTIVO")).toBe("pago-efectivo");
    expect(claveRegla("Una situación nueva")).toBe("una-situacion-nueva");
  });
});

describe("CSV descargado de la hoja", () => {
  it("lee comillas, comas y saltos de línea dentro de una celda", () => {
    const csv =
      'Profesión,Concepto,Tipo,IVA,Clave SAT,Unidad,Confianza,Fundamento,Fuente,Nota\r\n' +
      'Podología,"Consulta, podológica",Servicio,16%,\'85121703,E48,Por verificar,"LIVA art. 1","[A](https://a.mx)\n[B](https://b.mx)","Dice ""hola"""\r\n' +
      "\r\n" +
      "Odontología,Ortodoncia,Servicio,Exento,85122005,E48,Confirmado,LIVA,SAT,Nota\r\n";
    const filas = leerCsv(csv);
    expect(filas).toHaveLength(2);
    const { registros, errores } = parseCatalogo(filas);
    expect(errores).toEqual([]);
    expect(registros[0]).toMatchObject({
      fila: 2,
      concepto: "Consulta, podológica",
      claveSat: "85121703",
      nota: 'Dice "hola"',
      fuentes: [
        { etiqueta: "A", url: "https://a.mx" },
        { etiqueta: "B", url: "https://b.mx" },
      ],
    });
    expect(registros[1]).toMatchObject({ fila: 4, iva: "EXENTO" });
  });

  it("reporta filas con errores sin detenerse en la primera", () => {
    const { errores } = parseCatalogo([
      { Profesión: "X", Concepto: "A", Tipo: "Servicio", IVA: "17%", "Clave SAT": "123", Unidad: "E48", Confianza: "Confirmado" },
      { Profesión: "X", Concepto: "B", Tipo: "Otro", IVA: "16%", "Clave SAT": "85121703", Unidad: "E48", Confianza: "Seguro" },
    ]);
    expect(errores).toHaveLength(2);
    expect(errores[0].mensaje).toContain("IVA desconocido");
    expect(errores[0].mensaje).toContain("clave SAT inválida");
    expect(errores[1].mensaje).toContain("tipo desconocido");
    expect(errores[1].mensaje).toContain("confianza desconocida");
  });
});
