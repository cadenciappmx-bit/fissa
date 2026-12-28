// Bloque 11: el cliente de FacturAPI sin red (fetch simulado). La prueba con red es tests/facturapi-contrato.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelarEnFacturapi,
  crearLlaveProduccion,
  crearOrganizacionFacturapi,
  datosDelXml,
  datosFiscalesFacturapi,
  estadoOrganizacionFacturapi,
  llavePruebasDeOrganizacion,
  subirSelloFacturapi,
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
    expect(deIdGuardado("test_abc")).toEqual({ id: "abc", modo: "pruebas", propia: false });
    expect(deIdGuardado("abc")).toEqual({ id: "abc", modo: "produccion", propia: false });
    // …y si fue con la organización propia del profesional o con la organización única
    expect(idGuardado("abc", "pruebas", true)).toBe("test_p_abc");
    expect(deIdGuardado("test_p_abc")).toEqual({ id: "abc", modo: "pruebas", propia: true });
    expect(deIdGuardado("p_abc")).toEqual({ id: "abc", modo: "produccion", propia: true });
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

  it("con la llave de la organización del profesional, el id lo recuerda", async () => {
    conRespuestas(respuesta({ id: "f1", uuid: "AAA", total: 580, date: "2026-12-28T20:00:00Z", livemode: false, status: "valid" }), respuesta(XML));
    const t = await timbrarEnFacturapi(cfdi, "sk_test_de_su_org");
    expect(t.id).toBe("test_p_f1");
    expect(llamadas.map((l) => (l.init.headers as Record<string, string>).Authorization)).toEqual(["Bearer sk_test_de_su_org", "Bearer sk_test_de_su_org"]);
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

describe("FacturAPI: organizaciones (llave de usuario)", () => {
  const ORG = {
    id: "org1",
    is_production_ready: false,
    pending_steps: [
      { type: "logo", description: "Sube tu logo" },
      { type: "certificate", description: "Sube tu CSD" },
      { type: "manifiesto", description: "Firma Carta Manifiesto" },
    ],
    legal: { tax_id: "CACX7605101P8" },
    certificate: { has_certificate: false },
  };
  const autorizacion = (i: number) => (llamadas[i].init.headers as Record<string, string>).Authorization;

  it("sin llave de usuario no intenta crear nada", async () => {
    conRespuestas();
    await expect(crearOrganizacionFacturapi("Uno")).rejects.toThrow(/FACTURAPI_LLAVE_USUARIO/);
    expect(llamadas).toHaveLength(0);
  });

  it("crea la organización y trae su llave Test, con la llave de usuario", async () => {
    vi.stubEnv("FACTURAPI_LLAVE_USUARIO", "sk_user_llave");
    conRespuestas(respuesta(ORG), respuesta(JSON.stringify("sk_test_org1")));
    expect(await crearOrganizacionFacturapi("Xochilt Casas · abc123")).toBe("org1");
    expect(await llavePruebasDeOrganizacion("org1")).toBe("sk_test_org1");
    expect(llamadas[0]).toMatchObject({ url: expect.stringMatching(/\/v2\/organizations$/), init: { method: "POST", body: JSON.stringify({ name: "Xochilt Casas · abc123" }) } });
    expect(llamadas[1].url).toMatch(/\/organizations\/org1\/apikeys\/test$/);
    expect([autorizacion(0), autorizacion(1)]).toEqual(["Bearer sk_user_llave", "Bearer sk_user_llave"]);
  });

  it("manda los datos fiscales sin RFC (FacturAPI lo toma del sello) y lee los pasos que faltan, sin el logo", async () => {
    vi.stubEnv("FACTURAPI_LLAVE_USUARIO", "sk_user_llave");
    conRespuestas(respuesta(ORG));
    const e = await datosFiscalesFacturapi("org1", { nombreComercial: "XOCHILT", razonSocial: "XOCHILT CASAS CHAVEZ", regimenFiscal: "612", codigoPostal: "36257" });
    expect(llamadas[0].init.method).toBe("PUT");
    expect(llamadas[0].url).toMatch(/\/organizations\/org1\/legal$/);
    expect(JSON.parse(String(llamadas[0].init.body))).toEqual({ name: "XOCHILT", legal_name: "XOCHILT CASAS CHAVEZ", tax_system: "612", address: { zip: "36257" } });
    expect(e).toEqual({ listaParaProduccion: false, pendientes: ["certificate", "manifiesto"], rfc: "CACX7605101P8", sello: null });
  });

  it("sube el sello como formulario con los campos cer, key y password", async () => {
    vi.stubEnv("FACTURAPI_LLAVE_USUARIO", "sk_user_llave");
    conRespuestas(
      respuesta({ ...ORG, pending_steps: [{ type: "manifiesto", description: "" }], certificate: { has_certificate: true, expires_at: "2027-05-18T00:00:00Z", serial_number: "300010" } }),
    );
    const e = await subirSelloFacturapi("org1", { cer: Buffer.from("CER"), key: Buffer.from("KEY"), contrasena: "12345678a" });
    const f = llamadas[0].init.body as FormData;
    expect(llamadas[0].url).toMatch(/\/organizations\/org1\/certificate$/);
    expect(llamadas[0].init.method).toBe("PUT");
    expect(f).toBeInstanceOf(FormData);
    expect([...f.keys()]).toEqual(["cer", "key", "password"]);
    expect(await (f.get("cer") as Blob).text()).toBe("CER");
    expect(f.get("password")).toBe("12345678a");
    // El tipo lo pone fetch (con el separador del formulario), no Fissa.
    expect((llamadas[0].init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
    expect(e.sello).toEqual({ vence: "2027-05-18T00:00:00Z", serie: "300010" });
  });

  it("si FacturAPI no acepta el sello, es un ErrorTimbrado con su mensaje", async () => {
    vi.stubEnv("FACTURAPI_LLAVE_USUARIO", "sk_user_llave");
    conRespuestas(respuesta({ message: "La contraseña de la llave privada es incorrecta.", status: 400, ok: false, code: "x" }, 400));
    await expect(subirSelloFacturapi("org1", { cer: Buffer.from("C"), key: Buffer.from("K"), contrasena: "x" })).rejects.toEqual(
      new ErrorTimbrado("proveedor", "La contraseña de la llave privada es incorrecta."),
    );
  });

  it("el estado de la organización única sale de /organizations/me con su propia llave", async () => {
    conRespuestas(respuesta({ ...ORG, pending_steps: [{ type: "legal", description: "" }] }));
    expect((await estadoOrganizacionFacturapi(null)).pendientes).toEqual(["legal"]);
    expect(llamadas[0].url).toMatch(/\/organizations\/me$/);
    expect(autorizacion(0)).toBe("Bearer sk_test_llave");
  });

  it("crear una llave Live es un PUT aparte", async () => {
    vi.stubEnv("FACTURAPI_LLAVE_USUARIO", "sk_user_llave");
    conRespuestas(respuesta(JSON.stringify("sk_live_org1")));
    expect(await crearLlaveProduccion("org1")).toBe("sk_live_org1");
    expect(llamadas[0]).toMatchObject({ url: expect.stringMatching(/\/organizations\/org1\/apikeys\/live$/), init: { method: "PUT" } });
  });
});
