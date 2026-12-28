// Bloque 11: el cliente de FacturAPI sin red (fetch simulado). La prueba con red es tests/facturapi-contrato.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelarEnFacturapi,
  datosDelXml,
  deIdGuardado,
  ErrorConexionFacturapi,
  esDeFacturapiPruebas,
  idGuardado,
  modoFacturapi,
  timbrarEnFacturapi,
} from "@/lib/facturacion/facturapi";
import { ErrorTimbrado } from "@/lib/facturacion/revision";

const XML = `<?xml version="1.0"?><cfdi:Comprobante Version="4.0" Total="580.00" LugarExpedicion="06700" NoCertificado="30001000000500003442"><cfdi:Emisor Rfc="XIA190128J61" RegimenFiscal="601" Nombre="FISSA &amp; CIA"/></cfdi:Comprobante>`;
const respuesta = (cuerpo: unknown, status = 200) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const cfdi = { type: "I" } as never;

let llamadas: { url: string; init: RequestInit }[] = [];
const conRespuestas = (...r: Response[]) => {
  llamadas = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    return r.shift()!;
  });
};

beforeEach(() => {
  vi.stubEnv("FACTURAPI_LLAVE_PRUEBAS", "sk_test_llave");
  vi.stubEnv("FACTURAPI_MODO", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("FacturAPI: modo y ids", () => {
  it("el modo es de pruebas salvo que se diga «produccion» de forma explícita", () => {
    expect(modoFacturapi()).toBe("pruebas");
    vi.stubEnv("FACTURAPI_MODO", "live");
    expect(modoFacturapi()).toBe("pruebas");
    vi.stubEnv("FACTURAPI_MODO", "produccion");
    expect(modoFacturapi()).toBe("produccion");
  });

  it("cada comprobante recuerda si fue de prueba", () => {
    expect(idGuardado("abc", "pruebas")).toBe("test_abc");
    expect(idGuardado("abc", "produccion")).toBe("abc");
    expect(deIdGuardado("test_abc")).toEqual({ id: "abc", modo: "pruebas" });
    expect(deIdGuardado("abc")).toEqual({ id: "abc", modo: "produccion" });
    expect(esDeFacturapiPruebas("test_abc")).toBe(true);
    expect(esDeFacturapiPruebas("sim_inv_1")).toBe(false);
  });

  it("lee del XML el emisor, el lugar de expedición y el certificado", () => {
    expect(datosDelXml(XML)).toEqual({
      emisor: { rfc: "XIA190128J61", nombre: "FISSA & CIA", regimen: "601" },
      lugarExpedicion: "06700",
      noCertificado: "30001000000500003442",
      total: 580,
    });
  });
});

describe("FacturAPI: timbrar", () => {
  it("timbra con la llave de pruebas, trae el XML y guarda el id con el modo", async () => {
    conRespuestas(respuesta({ id: "f1", uuid: "AAA", total: 580, date: "2026-12-28T20:00:00Z", livemode: false, status: "valid" }), respuesta(XML));
    const t = await timbrarEnFacturapi(cfdi);
    expect(t).toMatchObject({ id: "test_f1", uuid: "AAA", total: 580, datos: { lugarExpedicion: "06700" } });
    expect(llamadas[0].url).toMatch(/\/v2\/invoices$/);
    expect((llamadas[0].init.headers as Record<string, string>).Authorization).toBe("Bearer sk_test_llave");
    expect(llamadas[1].url).toMatch(/\/invoices\/f1\/xml$/);
  });

  it("si FacturAPI timbró en producción estando en pruebas, se detiene", async () => {
    conRespuestas(respuesta({ id: "f1", uuid: "AAA", total: 580, date: "2026-12-28T20:00:00Z", livemode: true, status: "valid" }));
    await expect(timbrarEnFacturapi(cfdi)).rejects.toThrow(/revisa las llaves/);
  });

  it("un rechazo (400) es ErrorTimbrado con el mensaje de FacturAPI; llave mala o caída no lo son", async () => {
    conRespuestas(respuesta({ message: "No se encontró la clave de producto o servicio: 99999999." }, 400));
    await expect(timbrarEnFacturapi(cfdi)).rejects.toEqual(new ErrorTimbrado("proveedor", "No se encontró la clave de producto o servicio: 99999999."));
    conRespuestas(respuesta({ message: "La API key proporcionada no es válida." }, 401));
    await expect(timbrarEnFacturapi(cfdi)).rejects.toBeInstanceOf(ErrorConexionFacturapi);
    conRespuestas(respuesta("Bad gateway", 502));
    await expect(timbrarEnFacturapi(cfdi)).rejects.toBeInstanceOf(ErrorConexionFacturapi);
  });

  it("sin llave no intenta nada; una llave Live no sirve para pruebas", async () => {
    conRespuestas();
    vi.stubEnv("FACTURAPI_LLAVE_PRUEBAS", "");
    await expect(timbrarEnFacturapi(cfdi)).rejects.toThrow(/Falta la llave/);
    vi.stubEnv("FACTURAPI_LLAVE_PRUEBAS", "sk_live_x");
    await expect(timbrarEnFacturapi(cfdi)).rejects.toThrow(/llave de producción/);
    expect(llamadas).toHaveLength(0);
  });

  it("producción: pide su propia llave y no acepta una de prueba", async () => {
    conRespuestas();
    vi.stubEnv("FACTURAPI_MODO", "produccion");
    await expect(timbrarEnFacturapi(cfdi)).rejects.toThrow(/FACTURAPI_LLAVE_PRODUCCION/);
    vi.stubEnv("FACTURAPI_LLAVE_PRODUCCION", "sk_test_x");
    await expect(timbrarEnFacturapi(cfdi)).rejects.toThrow(/es una llave de prueba/);
    expect(llamadas).toHaveLength(0);
  });
});

describe("FacturAPI: cancelar", () => {
  it("manda el motivo y la sustituta, con la llave del modo en que se timbró", async () => {
    conRespuestas(respuesta({ id: "f1", status: "canceled", cancellation_status: "accepted" }));
    expect(await cancelarEnFacturapi("test_f1", "01", "UUID-NUEVA")).toBe("cancelada");
    expect(llamadas[0].url).toMatch(/\/invoices\/f1\?motive=01&substitution=UUID-NUEVA$/);
    expect(llamadas[0].init.method).toBe("DELETE");
    conRespuestas(respuesta({ id: "f2", status: "valid", cancellation_status: "pending" }));
    expect(await cancelarEnFacturapi("test_f2", "02")).toBe("pendiente");
  });
});
