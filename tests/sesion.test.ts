import { beforeAll, describe, expect, it } from "vitest";
import { puede } from "@/lib/permisos";
import { firmarSesion, verificarSesion } from "@/lib/token";

beforeAll(() => {
  process.env.SESSION_SECRET = "x".repeat(40);
});

describe("sesión", () => {
  it("firma y verifica", async () => {
    const t = await firmarSesion({ uid: "u1", rol: "DUENO", pid: "p1" });
    expect(await verificarSesion(t)).toEqual({ uid: "u1", rol: "DUENO", pid: "p1", v: 0 });
  });

  it("rechaza un token alterado o vacío", async () => {
    const t = await firmarSesion({ uid: "u1", rol: "RECEPCION", pid: "p1" });
    const [h, , s] = t.split(".");
    const falso = Buffer.from(JSON.stringify({ sub: "u1", rol: "ADMIN", pid: null })).toString("base64url");
    expect(await verificarSesion(`${h}.${falso}.${s}`)).toBeNull();
    expect(await verificarSesion(undefined)).toBeNull();
    expect(await verificarSesion("basura")).toBeNull();
  });
});

describe("permisos por rol", () => {
  it("recepción factura pero no configura ni ve el resumen", () => {
    expect(puede("RECEPCION", "facturar")).toBe(true);
    expect(puede("RECEPCION", "configuracion")).toBe(false);
    expect(puede("RECEPCION", "resumen")).toBe(false);
  });
  it("solo administración entra al panel", () => {
    expect(puede("ADMIN", "administracion")).toBe(true);
    expect(puede("DUENO", "administracion")).toBe(false);
  });
});
