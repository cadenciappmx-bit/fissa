// Límite de intentos al entrar / pedir link, y links para recuperar la contraseña (con PostgreSQL).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buscarRecuperacion, crearRecuperacion, esperaPorIntentos, huella, LIMITES, olvidarIntentos, registrarIntento, usarRecuperacion } from "@/lib/acceso";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());
beforeAll(() => {
  process.env.SESSION_SECRET ??= "secreto-de-pruebas-de-al-menos-32-caracteres";
});

const t = (min: number) => new Date(Date.UTC(2026, 11, 28, 18, 0) + min * 60_000);
const ana = { correo: "ana@prueba.test", ip: "203.0.113.7" };

describe("huellas", () => {
  it("no guardan el correo ni la IP, y no dependen de mayúsculas", () => {
    expect(huella("correo", "Ana@Prueba.test ")).toBe(huella("correo", "ana@prueba.test"));
    expect(huella("correo", "ana@prueba.test")).not.toContain("ana");
    expect(huella("correo", "x")).not.toBe(huella("ip", "x"));
  });
});

describe.skipIf(!hayDb)("límite de intentos y recuperación en PostgreSQL", () => {
  beforeEach(async () => {
    await vaciar(db);
    await db.$executeRawUnsafe(`TRUNCATE "IntentoAcceso", "Usuario" CASCADE`);
  });

  it("entrar: 5 fallos en 15 minutos pausan ese correo y se libera solo", async () => {
    for (let i = 0; i < 4; i++) await registrarIntento(db, "entrar", ana, t(i));
    expect(await esperaPorIntentos(db, "entrar", ana, t(4))).toBeNull();
    await registrarIntento(db, "entrar", ana, t(4));
    expect(await esperaPorIntentos(db, "entrar", ana, t(5))).toEqual({ minutos: 10, por: "correo" }); // el primero fue en t(0): libre en t(15)
    expect(await esperaPorIntentos(db, "entrar", { ...ana, correo: "otra@prueba.test", ip: "198.51.100.1" }, t(5))).toBeNull();
    expect(await esperaPorIntentos(db, "entrar", ana, t(15))).toBeNull();
  });

  it("entrar: desde una misma IP, 30 fallos con correos distintos la pausan", async () => {
    for (let i = 0; i < LIMITES.entrar.ip.maximo; i++) await registrarIntento(db, "entrar", { correo: `u${i}@prueba.test`, ip: ana.ip }, t(0));
    expect(await esperaPorIntentos(db, "entrar", { correo: "nueva@prueba.test", ip: ana.ip }, t(1))).toEqual({ minutos: 14, por: "ip" });
  });

  it("entrar bien olvida los fallos de ese correo", async () => {
    for (let i = 0; i < 5; i++) await registrarIntento(db, "entrar", ana, t(0));
    await olvidarIntentos(db, "entrar", "ANA@prueba.test");
    expect(await esperaPorIntentos(db, "entrar", ana, t(1))).toBeNull();
  });

  it("los intentos de hace más de un día se borran", async () => {
    await registrarIntento(db, "recuperar", ana, t(0));
    await registrarIntento(db, "recuperar", { correo: "b@prueba.test", ip: "198.51.100.2" }, t(24 * 60 + 1));
    expect(await db.intentoAcceso.count()).toBe(2);
  });

  it("recuperar: el link sirve una vez, vence en una hora, anula los anteriores y cierra sesiones", async () => {
    const pro = await crearProfesional(db);
    const u = await db.usuario.create({ data: { email: "ana@prueba.test", nombre: "Ana", passwordHash: "viejo", rol: "DUENO", profesionalId: pro.id } });
    const primero = await crearRecuperacion(db, u.id, t(0));
    const token = await crearRecuperacion(db, u.id, t(1));
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(await db.recuperacionContrasena.findMany())).not.toContain(token); // solo la huella
    expect((await buscarRecuperacion(db, primero, t(2))).estado).toBe("usada"); // el nuevo anula el anterior
    expect((await buscarRecuperacion(db, token, t(2))).estado).toBe("vigente");
    expect((await buscarRecuperacion(db, token, t(61))).estado).toBe("vencida");
    expect((await buscarRecuperacion(db, "no-existe-este-token-para-nada-0000000000", t(2))).estado).toBe("no-existe");

    expect(await usarRecuperacion(db, token, "nuevo", t(61))).toEqual({ ok: false });
    expect(await usarRecuperacion(db, token, "nuevo", t(30))).toEqual({ ok: true, usuarioId: u.id });
    const despues = await db.usuario.findUniqueOrThrow({ where: { id: u.id } });
    expect(despues.passwordHash).toBe("nuevo");
    expect(despues.sesionVersion).toBe(1);
    expect(await usarRecuperacion(db, token, "otro", t(31))).toEqual({ ok: false });
    expect((await db.usuario.findUniqueOrThrow({ where: { id: u.id } })).passwordHash).toBe("nuevo");
  });

  it("recuperar: dos peticiones al mismo tiempo con el mismo link, solo una cambia la contraseña", async () => {
    const pro = await crearProfesional(db);
    const u = await db.usuario.create({ data: { email: "ana@prueba.test", nombre: "Ana", passwordHash: "viejo", rol: "DUENO", profesionalId: pro.id } });
    const token = await crearRecuperacion(db, u.id, t(0));
    const r = await Promise.allSettled([usarRecuperacion(db, token, "a", t(1)), usarRecuperacion(db, token, "b", t(1))]);
    const buenas = r.filter((x) => x.status === "fulfilled" && x.value.ok).length;
    expect(buenas).toBe(1);
    expect((await db.usuario.findUniqueOrThrow({ where: { id: u.id } })).sesionVersion).toBe(1);
  });

  it("recuperar: una cuenta desactivada no recupera", async () => {
    const pro = await crearProfesional(db);
    const u = await db.usuario.create({ data: { email: "ana@prueba.test", nombre: "Ana", passwordHash: "viejo", rol: "RECEPCION", profesionalId: pro.id, activo: false } });
    const token = await crearRecuperacion(db, u.id, t(0));
    expect((await buscarRecuperacion(db, token, t(1))).estado).toBe("no-existe");
    expect(await usarRecuperacion(db, token, "nuevo", t(1))).toEqual({ ok: false });
  });
});
