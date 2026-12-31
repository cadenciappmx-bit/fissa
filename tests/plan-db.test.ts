import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cifrasAdmin, extenderPrueba, listaClientes, quitarPago, registrarPago, responderMensaje } from "@/lib/admin/clientes";
import { finDePrueba } from "@/lib/plan";
import { avisosPendientes, marcarAviso, textoAviso } from "@/lib/plan-avisos";
import { correoYaRegistrado } from "@/lib/correo-clave";
import { cuentaDe, facturasTimbradas, permisoParaFacturar, puedeFacturarNuevas, timbresDelPeriodo } from "@/lib/plan-datos";
import { aceptarInvitacion, buscarInvitacion, cambiarUsuario, cancelarInvitacion, invitarUsuario } from "@/lib/usuarios";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());

const dia = (iso: string) => new Date(`${iso}T18:00:00Z`);
const cifrar = (t: string) => `cifrado:${t}`;

describe.skipIf(!hayDb)("plan, usuarios y administración en PostgreSQL", () => {
  let pro: { id: string };
  beforeEach(async () => {
    await vaciar(db);
    pro = await crearProfesional(db);
    await db.profesional.update({ where: { id: pro.id }, data: { creado: dia("2026-10-01"), pruebaHasta: dia("2026-10-31") } });
    await db.usuario.create({ data: { email: "duena@prueba.test", nombre: "Dueña", passwordHash: "x", rol: "DUENO", profesionalId: pro.id } });
  });

  it("invitación: un solo uso, vence, se cancela y no repite correos", async () => {
    const ahora = dia("2026-12-01");
    const r = await invitarUsuario(db, { profesionalId: pro.id, email: " Recepcion@Prueba.test ", nombre: "Rosa", rol: "RECEPCION", invitadoPor: "duena@prueba.test", cifrar, ahora });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const guardada = await db.invitacionUsuario.findUniqueOrThrow({ where: { id: r.invitacionId } });
    expect(guardada.token).not.toBe(r.token); // solo el hash
    expect(guardada.email).toBe("recepcion@prueba.test");

    expect((await invitarUsuario(db, { profesionalId: pro.id, email: "recepcion@prueba.test", nombre: "Rosa", rol: "RECEPCION", invitadoPor: "x", cifrar, ahora })).ok).toBe(false);
    expect((await invitarUsuario(db, { profesionalId: pro.id, email: "duena@prueba.test", nombre: "X", rol: "RECEPCION", invitadoPor: "x", cifrar, ahora })).ok).toBe(false);

    expect((await buscarInvitacion(db, r.token, dia("2026-12-09"))).estado).toBe("vencida");
    expect((await buscarInvitacion(db, "corto", ahora)).estado).toBe("no-existe");

    const a = await aceptarInvitacion(db, { token: r.token, nombre: "Rosa Pérez", passwordHash: "hash", ahora: dia("2026-12-02") });
    expect(a.ok).toBe(true);
    const u = await db.usuario.findUniqueOrThrow({ where: { email: "recepcion@prueba.test" } });
    expect(u).toMatchObject({ rol: "RECEPCION", profesionalId: pro.id, nombre: "Rosa Pérez" });
    expect((await aceptarInvitacion(db, { token: r.token, nombre: "Otra", passwordHash: "hash", ahora: dia("2026-12-02") })).ok).toBe(false);

    const r2 = await invitarUsuario(db, { profesionalId: pro.id, email: "socio@prueba.test", nombre: "Socio", rol: "PROFESIONAL_ADICIONAL", invitadoPor: "x", cifrar, ahora });
    if (!r2.ok) throw new Error(r2.error);
    expect(await cancelarInvitacion(db, pro.id, r2.invitacionId)).toBe(true);
    expect((await aceptarInvitacion(db, { token: r2.token, nombre: "Socio", passwordHash: "h", ahora })).ok).toBe(false);
  });

  it("el dueño cambia a sus usuarios, nunca al dueño ni a los de otra cuenta; el adicional cuesta $99", async () => {
    const otra = await crearProfesional(db, "MISC491214B86");
    const ajena = await db.usuario.create({ data: { email: "ajena@prueba.test", nombre: "Ajena", passwordHash: "x", rol: "RECEPCION", profesionalId: otra.id } });
    const recep = await db.usuario.create({ data: { email: "r@prueba.test", nombre: "R", passwordHash: "x", rol: "RECEPCION", profesionalId: pro.id } });
    const dueno = await db.usuario.findFirstOrThrow({ where: { rol: "DUENO", profesionalId: pro.id } });

    expect((await cambiarUsuario(db, { profesionalId: pro.id, usuarioId: ajena.id, cambio: { activo: false } })).ok).toBe(false);
    expect((await cambiarUsuario(db, { profesionalId: pro.id, usuarioId: dueno.id, cambio: { activo: false } })).ok).toBe(false);
    expect((await cuentaDe(db, pro.id, dia("2026-12-01"))).monto).toBe(199);

    expect((await cambiarUsuario(db, { profesionalId: pro.id, usuarioId: recep.id, cambio: { rol: "PROFESIONAL_ADICIONAL" } })).ok).toBe(true);
    expect((await cuentaDe(db, pro.id, dia("2026-12-01"))).monto).toBe(298);
    await cambiarUsuario(db, { profesionalId: pro.id, usuarioId: recep.id, cambio: { activo: false } });
    expect((await cuentaDe(db, pro.id, dia("2026-12-01"))).monto).toBe(199);
    expect((await db.usuario.findUniqueOrThrow({ where: { id: ajena.id } })).activo).toBe(true);
  });

  it("pagos registrados a mano: cubren el mes, confirman el aviso y se pueden quitar", async () => {
    expect(await puedeFacturarNuevas(db, pro.id, dia("2026-11-20"))).toBe(false);
    const aviso = await db.mensajeAyuda.create({
      data: { profesionalId: pro.id, usuarioEmail: "duena@prueba.test", tema: "pago", asunto: "Aviso de pago", mensaje: "Transferí", datos: { periodo: "2026-11", monto: 199, referencia: "ABC123" } },
    });
    const dueno = await registrarPago(db, { profesionalId: pro.id, periodo: "2026-11", monto: 199, fechaPago: dia("2026-11-19"), referencia: "ABC123", registradoPor: "admin@fissa.local", avisoId: aviso.id });
    expect(dueno?.email).toBe("duena@prueba.test");
    expect(await puedeFacturarNuevas(db, pro.id, dia("2026-11-20"))).toBe(true);
    expect((await cuentaDe(db, pro.id, dia("2026-11-20"))).estado.estado).toBe("ACTIVA");
    expect(await db.mensajeAyuda.findUniqueOrThrow({ where: { id: aviso.id } })).toMatchObject({ estado: "RESPONDIDO", respondidoPor: "admin@fissa.local" });

    // Corregir el mismo mes no duplica
    await registrarPago(db, { profesionalId: pro.id, periodo: "2026-11", monto: 0, fechaPago: dia("2026-11-19"), registradoPor: "admin@fissa.local" });
    expect(await db.suscripcion.count({ where: { profesionalId: pro.id } })).toBe(1);
    await expect(registrarPago(db, { profesionalId: pro.id, periodo: "2026-13", monto: 199, fechaPago: dia("2026-11-19"), registradoPor: "a" })).rejects.toThrow();

    expect(await quitarPago(db, pro.id, "2026-11")).toBe(true);
    expect(await puedeFacturarNuevas(db, pro.id, dia("2026-11-20"))).toBe(false);
  });

  it("correos de la prueba: 7 días antes, el último día y al terminar, una vez cada uno", async () => {
    await db.profesional.update({ where: { id: pro.id }, data: { pruebaHasta: finDePrueba(dia("2026-10-01")) } });
    const tipos = async (iso: string) => (await avisosPendientes(db, dia(iso))).map((a) => `${a.tipo}/${a.dias}/${a.para}`);
    expect(await tipos("2026-10-20")).toEqual([]);
    expect(await tipos("2026-10-24")).toEqual(["7/7/duena@prueba.test"]);
    const [siete] = await avisosPendientes(db, dia("2026-10-24"));
    await marcarAviso(db, pro.id, siete.clave);
    expect(await tipos("2026-10-25")).toEqual([]); // ya se mandó el de la semana
    expect(await tipos("2026-10-30")).toEqual(["1/1/duena@prueba.test"]);
    expect(await tipos("2026-10-31")).toEqual(["fin/0/duena@prueba.test"]);
    expect(await tipos("2026-11-05")).toEqual([]); // no llega semanas después

    // Si administración le extiende la prueba, vuelven a tocar con la nueva fecha
    const hasta = await extenderPrueba(db, pro.id, 15, dia("2026-10-25"));
    expect((await avisosPendientes(db, new Date(hasta.getTime() - 3 * 86_400_000))).map((a) => a.tipo)).toEqual(["7"]);

    // A quien ya pagó no le llegan
    await registrarPago(db, { profesionalId: pro.id, periodo: "2026-11", monto: 199, fechaPago: dia("2026-10-26"), registradoPor: "admin@fissa.local" });
    expect(await avisosPendientes(db, new Date(hasta.getTime() - 3 * 86_400_000))).toEqual([]);
  });

  it("los correos de la prueba dicen la fecha y solo el costo, sin IVA", () => {
    const hasta = finDePrueba(dia("2026-10-01"));
    for (const tipo of ["bienvenida", "7", "1", "fin"] as const) {
      const t = textoAviso(tipo, { nombre: "Ana López", dias: 7, hasta });
      const todo = [t.asunto, t.saludo, ...t.parrafos, t.nota ?? ""].join(" ");
      expect(t.saludo).toBe("Hola Ana,");
      expect(todo).not.toMatch(/IVA/);
      expect(todo).toMatch(/contador/);
      if (tipo !== "1") expect(todo).toMatch(/30 de octubre/);
      if (tipo !== "bienvenida") expect(todo).toMatch(/\$199/);
    }
    expect(textoAviso("fin", { nombre: "Ana", dias: 0, hasta }).parrafos[0]).toMatch(/no borramos nada/);
  });

  it("extender la prueba suma desde su fin o desde hoy", async () => {
    // Desde su fin: 15 días más, siempre hasta una medianoche del centro
    const hasta = await extenderPrueba(db, pro.id, 15, dia("2026-10-20"));
    expect(hasta.toISOString()).toBe("2026-11-15T06:00:00.000Z");
    // Ya terminada: hoy cuenta completo y luego 7 días más (hasta el 8 de diciembre incluido)
    const despues = await extenderPrueba(db, pro.id, 7, dia("2026-12-01"));
    expect(despues.toISOString()).toBe("2026-12-09T06:00:00.000Z");
    await expect(extenderPrueba(db, pro.id, 0)).rejects.toThrow();
  });

  it("timbres del mes y el panel de clientes", async () => {
    const consultorio = await db.consultorio.create({ data: { profesionalId: pro.id, nombre: "Roma", codigoPostal: "06700" } });
    const base = { profesionalId: pro.id, consultorioId: consultorio.id, serie: "A", formaPago: "28", metodoPago: "PUE" as const, usoCfdi: "S01", subtotal: 100, ivaTrasladado: 16, isrRetenido: 0, ivaRetenido: 0, total: 116 };
    await db.factura.create({ data: { ...base, folio: 1, estado: "TIMBRADA", timbrada: dia("2026-12-02") } });
    await db.factura.create({ data: { ...base, folio: 2, estado: "CANCELADA", timbrada: dia("2026-12-03") } }); // se timbró: cuenta
    await db.factura.create({ data: { ...base, folio: 3, estado: "TIMBRADA", timbrada: dia("2026-11-30") } }); // otro mes
    const ppd = await db.factura.create({ data: { ...base, folio: 4, metodoPago: "PPD" as const, formaPago: "99", estado: "TIMBRADA", timbrada: dia("2026-12-04") } });
    await db.pago.create({ data: { facturaId: ppd.id, monto: 50, fecha: dia("2026-12-05"), formaPago: "03", saldoAnterior: 116, saldoInsoluto: 66, uuidComplemento: "U1", timbrado: dia("2026-12-05") } });
    await db.factura.create({ data: { ...base, folio: 5, estado: "BORRADOR" } });

    expect((await timbresDelPeriodo(db, "2026-12", pro.id)).get(pro.id)).toBe(4);

    const ahora = dia("2026-12-10");
    const clientes = await listaClientes(db, ahora);
    expect(clientes).toHaveLength(1);
    expect(clientes[0]).toMatchObject({ timbres: 4, monto: 199, email: "duena@prueba.test", ultimoPago: null });
    expect(clientes[0].estado.estado).toBe("VENCIDA");
    await registrarPago(db, { profesionalId: pro.id, periodo: "2026-12", monto: 199, fechaPago: ahora, registradoPor: "a" });
    const c = await cifrasAdmin(db, await listaClientes(db, ahora), ahora);
    expect(c).toMatchObject({ clientes: 1, activos: 1, vencidas: 0, cobrado: 199, timbres: 4, costoTimbres: 2.4 });
  });

  it("la prueba gratis tiene tope de 30 facturas; un pago lo quita", async () => {
    await db.profesional.update({ where: { id: pro.id }, data: { pruebaHasta: finDePrueba(dia("2026-10-01")) } });
    const ahora = dia("2026-10-10");
    const consultorio = await db.consultorio.create({ data: { profesionalId: pro.id, nombre: "Roma", codigoPostal: "06700" } });
    const base = { profesionalId: pro.id, consultorioId: consultorio.id, serie: "A", formaPago: "28", metodoPago: "PUE" as const, usoCfdi: "S01", subtotal: 100, ivaTrasladado: 16, total: 116 };
    // 28 timbradas, 1 cancelada (también gastó timbre) y un borrador (no cuenta)
    await db.factura.createMany({ data: Array.from({ length: 28 }, (_, i) => ({ ...base, folio: i + 1, estado: "TIMBRADA" as const, timbrada: dia("2026-10-05") })) });
    await db.factura.create({ data: { ...base, folio: 29, estado: "CANCELADA", timbrada: dia("2026-10-06") } });
    await db.factura.create({ data: { ...base, folio: 30, estado: "BORRADOR" } });
    expect(await facturasTimbradas(db, pro.id)).toBe(29);
    expect(await permisoParaFacturar(db, pro.id, ahora)).toEqual({ ok: true });
    expect((await cuentaDe(db, pro.id, ahora)).usoPrueba).toEqual({ usadas: 29, limite: 30, quedan: 1, rfcConPrueba: null });

    // Una global timbrada también es factura: llega a 30 y ya no deja hacer nuevas
    await db.facturaGlobal.create({ data: { profesionalId: pro.id, consultorioId: consultorio.id, periodicidad: "MENSUAL", inicio: dia("2026-09-01"), fin: dia("2026-10-01"), meses: "09", anio: 2026, subtotal: 100, ivaTrasladado: 0, total: 100, estado: "TIMBRADA", timbrada: dia("2026-10-07") } });
    const tope = await permisoParaFacturar(db, pro.id, ahora);
    expect(tope).toMatchObject({ ok: false, motivo: "TOPE_PRUEBA" });
    if (!tope.ok) expect(tope.mensaje).toMatch(/Ya usaste las 30 facturas de tu prueba gratis.*\$199/);
    expect(await puedeFacturarNuevas(db, pro.id, ahora)).toBe(false);

    // Con un pago (o una cortesía) ya no hay tope, aunque siga en la prueba
    await registrarPago(db, { profesionalId: pro.id, periodo: "2026-10", monto: 0, fechaPago: ahora, registradoPor: "admin@fissa.local" });
    expect(await permisoParaFacturar(db, pro.id, ahora)).toEqual({ ok: true });
    expect((await cuentaDe(db, pro.id, ahora)).usoPrueba).toBeNull();
  });

  it("una prueba gratis por RFC: la cuenta nueva con un RFC que ya tuvo prueba debe pagar", async () => {
    const ahora = dia("2026-10-10");
    const rfc = "GODE561231GR8";
    await db.profesional.update({ where: { id: pro.id }, data: { rfc } });
    const nueva = await db.profesional.create({ data: { nombre: "Otra cuenta", rfc, profesion: "POD", regimenFiscal: "612", creado: dia("2026-10-05"), pruebaHasta: finDePrueba(dia("2026-10-05")) } });

    expect(await permisoParaFacturar(db, pro.id, ahora)).toEqual({ ok: true }); // la primera conserva su prueba
    const r = await permisoParaFacturar(db, nueva.id, ahora);
    expect(r).toMatchObject({ ok: false, motivo: "RFC_CON_PRUEBA" });
    if (!r.ok) expect(r.mensaje).toMatch(/Tu RFC ya tuvo su prueba gratis en otra cuenta.*\$199/);
    expect((await cuentaDe(db, nueva.id, ahora)).usoPrueba?.rfcConPrueba).toMatchObject({ id: pro.id });

    // El RFC de pruebas del SAT lo comparten todas las cuentas de prueba: ahí no aplica
    await db.profesional.updateMany({ where: { id: { in: [pro.id, nueva.id] } }, data: { rfc: "CACX7605101P8" } });
    expect(await permisoParaFacturar(db, nueva.id, ahora)).toEqual({ ok: true });

    // Con un pago, la cuenta nueva factura
    await db.profesional.update({ where: { id: nueva.id }, data: { rfc } });
    await registrarPago(db, { profesionalId: nueva.id, periodo: "2026-10", monto: 199, fechaPago: ahora, registradoPor: "admin@fissa.local" });
    expect(await permisoParaFacturar(db, nueva.id, ahora)).toEqual({ ok: true });
  });

  it("un correo de Gmail con puntos o «+algo» ya cuenta como registrado", async () => {
    await db.usuario.create({ data: { email: "juanperez@gmail.com", nombre: "Juan", passwordHash: "x", rol: "DUENO", profesionalId: pro.id } });
    expect(await correoYaRegistrado(db, "Juan.Perez+prueba@gmail.com")).toBe(true);
    expect(await correoYaRegistrado(db, "juan.perez@googlemail.com")).toBe(true);
    expect(await correoYaRegistrado(db, "duena+x@prueba.test")).toBe(true);
    expect(await correoYaRegistrado(db, "juan.perez2@gmail.com")).toBe(false);
  });

  it("responder un mensaje de ayuda", async () => {
    const m = await db.mensajeAyuda.create({ data: { profesionalId: pro.id, usuarioEmail: "duena@prueba.test", asunto: "Duda", mensaje: "¿Cómo cancelo?" } });
    await expect(responderMensaje(db, { id: m.id, respuesta: " ", por: "admin" })).rejects.toThrow();
    expect(await responderMensaje(db, { id: m.id, respuesta: "Desde el detalle de la factura.", por: "admin" })).toEqual({ para: "duena@prueba.test", asunto: "Duda" });
    expect(await db.mensajeAyuda.findUniqueOrThrow({ where: { id: m.id } })).toMatchObject({ estado: "RESPONDIDO", respuesta: "Desde el detalle de la factura." });
  });
});
