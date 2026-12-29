/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 7: pagos pendientes con complemento, cancelaciones (con y sin sustituta,
// con aceptación del paciente) y factura global (incluida una venta que después se factura a un paciente).
// Requiere la app corriendo, Mailpit y los datos de npm run db:sembrar. Usa psql para «adelantar el reloj».
//   node tests/e2e/bloque-7.cjs
const { chromium, devices } = require('playwright');
const { boton, elegirConsultorio } = require('./facturar-ui.cjs');
const { execFileSync } = require('child_process');
const fs = require('fs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const DB = (process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa').split('?')[0];
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const sql = (q) => execFileSync('psql', [DB, '-qAt', '-c', q], { encoding: 'utf8' }).trim();
const idDe = (url) => new URL(url).pathname.split('/').pop();

const correos = async (para) => {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
  return (await r.json()).messages ?? [];
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(p.url() + ' → ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(p.url() + ' → ' + m.text()));
    p.on('dialog', (d) => d.accept());
    return p;
  };
  const entrar = async (p, email) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
  };
  const elegirPaciente = async (p, texto) => {
    await elegirConsultorio(p);
    await p.getByLabel('Buscar paciente').fill(texto);
    await p.getByRole('button', { name: new RegExp(texto, 'i') }).first().click();
  };
  const timbrar = async (p, { paciente, pago, cantidad }) => {
    await p.goto(B + '/app/facturar');
    await elegirPaciente(p, paciente);
    await p.getByRole('radio', { name: pago }).click();
    if (cantidad) await p.getByLabel('Cantidad de Consulta podológica').fill(String(cantidad));
    await boton(p).click();
    await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/);
    const folio = (await p.getByRole('heading', { level: 1 }).innerText()).replace('Factura ', '');
    return { id: idDe(p.url()), folio };
  };
  const ventaPublico = async (p, pago) => {
    await p.goto(B + '/app/facturar');
    await p.getByRole('button', { name: 'No quiere factura' }).click();
    await p.getByRole('radio', { name: pago }).click();
    await boton(p).click();
    await p.waitForURL(/\?nueva=1$/);
    return idDe(p.url());
  };
  const descargar = async (p, url) => {
    const r = await p.request.get(B + url);
    return { tipo: r.headers()['content-type'], cuerpo: await r.body() };
  };

  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');
  sql(`UPDATE "Profesional" SET "periodicidadGlobal" = 'MENSUAL' WHERE id = (SELECT "profesionalId" FROM "Usuario" WHERE email = 'demo@fissa.local')`);

  // ── Pago pendiente (PPD) a una empresa, con retenciones ──
  const ppd = await timbrar(p, { paciente: 'Kemper', pago: 'Todavía no me paga' });
  const pagos = p.getByRole('region', { name: 'Pagos' });
  ok(await pagos.getByText('Falta $493.11').isVisible(), `la factura a crédito ${ppd.folio} muestra su saldo ($493.11 tras retenciones)`);
  ok(await pagos.getByLabel('¿Cuánto te pagó?').inputValue() === '493.11', 'el monto propuesto es lo que falta');
  await pagos.getByLabel('¿Cuánto te pagó?').fill('200');
  await pagos.getByLabel('¿Cómo?').selectOption({ label: 'Transferencia' });
  await pagos.getByRole('button', { name: 'Registrar pago' }).click();
  await pagos.getByText('Pago registrado y comprobante timbrado.').waitFor();
  ok(await pagos.getByText('Falta $293.11').isVisible(), 'al registrar $200 el saldo baja a $293.11');
  ok(await pagos.getByText(/parcialidad 1 · quedó \$293\.11/).isVisible(), 'el comprobante dice parcialidad y saldo');
  await p.screenshot({ path: out + 'b7-pagos.png', fullPage: true });
  const pagoId = await pagos.getByRole('link', { name: 'XML' }).getAttribute('href').then((h) => h.split('/')[5]);
  const xmlPago = await descargar(p, `/app/facturas/${ppd.id}/pagos/${pagoId}/xml`);
  const textoPago = xmlPago.cuerpo.toString('utf8');
  ok(textoPago.includes('TipoDeComprobante="P"') && textoPago.includes('pago20:Pagos Version="2.0"'), 'el XML es un CFDI de pago con Pagos 2.0');
  ok(textoPago.includes('ImpSaldoAnt="493.11"') && textoPago.includes('ImpPagado="200.00"') && textoPago.includes('ImpSaldoInsoluto="293.11"'), 'con saldo anterior, pagado y saldo insoluto');
  fs.writeFileSync(out + 'b7-pago.xml', xmlPago.cuerpo);
  const pdfPago = await descargar(p, `/app/facturas/${ppd.id}/pagos/${pagoId}/pdf`);
  ok(pdfPago.tipo === 'application/pdf' && pdfPago.cuerpo.length > 10000, 'el comprobante de pago se descarga en PDF');

  await p.goto(B + '/app/facturas?ver=cobrar');
  ok(await p.getByText('Falta $293.11').first().isVisible(), 'el filtro «Por cobrar» la muestra con lo que falta');
  await p.goto(B + '/app');
  ok(await p.getByRole('link', { name: /Por cobrar/ }).isVisible(), 'en Inicio, «Por cobrar» abre la lista');

  // No se puede cancelar con pagos; se cancela el pago y luego la factura (motivo 02).
  await p.goto(B + `/app/facturas/${ppd.id}`);
  await p.getByText('Cancelar esta factura').click();
  ok(await p.getByText('Primero cancela sus comprobantes de pago').isVisible(), 'con pagos vigentes no deja cancelar la factura');
  await pagos.getByRole('button', { name: 'Cancelar' }).click();
  await pagos.getByText('Cancelado', { exact: true }).waitFor();
  ok(await pagos.getByText('Falta $493.11').isVisible() && (await pagos.getByText('Cancelado', { exact: true }).isVisible()), 'el pago cancelado deja de contar');
  await p.reload();
  await p.getByText('Cancelar esta factura').click();
  await p.getByRole('radio', { name: /Tiene un error y no la voy a rehacer/ }).check();
  await p.getByRole('button', { name: 'Cancelar factura' }).click();
  await p.getByText('Cancelada ante el SAT', { exact: false }).first().waitFor();
  ok(await p.getByText('Motivo: Tiene errores y no se va a reemplazar.').isVisible(), 'se cancela con el motivo en palabras');
  const pdfCancelada = await descargar(p, `/app/facturas/${ppd.id}/pdf`);
  ok(pdfCancelada.tipo === 'application/pdf', 'el PDF de la cancelada sigue disponible (con la marca CANCELADA)');
  await p.goto(B + '/app/facturas?ver=canceladas');
  ok(await p.locator('table').getByText(ppd.folio, { exact: true }).isVisible(), 'el filtro «Canceladas» la muestra');

  // ── Rehacer una factura (motivo 01 con sustituta) ──
  const original = await timbrar(p, { paciente: 'Cecilia', pago: 'Tarjeta de débito' });
  await p.getByText('Cancelar esta factura').click();
  await p.getByRole('radio', { name: /Tiene un error y la voy a rehacer/ }).check();
  await p.getByRole('link', { name: 'Rehacer la factura' }).click();
  await p.waitForURL(/corrige=/);
  ok(await p.getByRole('heading', { name: `Rehacer la factura ${original.folio}` }).isVisible(), 'Facturar se abre con la factura a rehacer');
  ok(await p.getByLabel('Cantidad de Consulta podológica').inputValue() === '1', 'con sus conceptos ya puestos');
  ok(!(await p.getByRole('button', { name: 'No quiere factura' }).isVisible()), 'al rehacer no se puede pasar a venta al público');
  await p.getByLabel('Cantidad de Consulta podológica').fill('2');
  await p.screenshot({ path: out + 'b7-rehacer.png', fullPage: true });
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  const sustituta = idDe(p.url());
  ok(await p.getByText(`Esta factura sustituye a la ${original.folio}, que ya está cancelada.`).isVisible(), 'la nueva dice que sustituye a la original, ya cancelada');
  const xmlSust = (await descargar(p, `/app/facturas/${sustituta}/xml`)).cuerpo.toString('utf8');
  ok(/<cfdi:CfdiRelacionados TipoRelacion="04"><cfdi:CfdiRelacionado UUID="[0-9A-F-]{36}"\/>/.test(xmlSust), 'su XML lleva la relación 04 con la original');
  fs.writeFileSync(out + 'b7-sustituta.xml', xmlSust);
  await p.goto(B + `/app/facturas/${original.id}`);
  ok(await p.getByText('Motivo: Tiene errores y la reemplaza otra factura.').isVisible(), 'la original queda cancelada con motivo 01');
  ok(await p.getByRole('link', { name: /factura A-\d+/ }).isVisible(), 'y enlaza a la que la sustituye');
  await p.screenshot({ path: out + 'b7-cancelada.png', fullPage: true });

  // ── Cancelación que espera al paciente (más de $1,000 y de hace días) ──
  const grande = await timbrar(p, { paciente: 'Cecilia', pago: 'Tarjeta de débito', cantidad: 2 });
  sql(`UPDATE "Factura" SET timbrada = timbrada - interval '3 days' WHERE id = '${grande.id}'`);
  await p.reload();
  await p.getByText('Cancelar esta factura').click();
  await p.getByRole('radio', { name: /La consulta o la venta no se hizo/ }).check();
  await p.getByRole('button', { name: 'Cancelar factura' }).click();
  await p.getByRole('heading', { name: 'Cancelación pendiente' }).waitFor();
  ok(await p.getByText('tu paciente tiene que aceptarla').isVisible(), 'de más de $1,000 y de días atrás, espera que el paciente acepte');
  await p.screenshot({ path: out + 'b7-pendiente.png', fullPage: true });
  await p.getByRole('button', { name: 'Simular que la rechazó' }).click();
  await p.getByText('El paciente rechazó la cancelación').waitFor();
  ok(await p.getByText('Timbrada', { exact: true }).first().isVisible(), 'si la rechaza, la factura sigue vigente');
  await p.getByText('Cancelar esta factura').click();
  await p.getByRole('radio', { name: /La consulta o la venta no se hizo/ }).check();
  await p.getByRole('button', { name: 'Cancelar factura' }).click();
  await p.getByRole('button', { name: 'Simular que el paciente aceptó' }).click();
  await p.getByText('Motivo: La operación no se llevó a cabo.').waitFor();
  ok(true, 'si la acepta, queda cancelada (motivo 03)');

  // ── Factura global ──
  const ticket = (id) => id.slice(-8).toUpperCase();
  const v1 = await ventaPublico(p, 'Efectivo');
  const v2 = await ventaPublico(p, 'Tarjeta de débito');
  const v3 = await ventaPublico(p, 'Efectivo');
  await p.goto(B + '/app/facturas/globales');
  ok(await p.getByText(/ventas?/).first().isVisible() && (await p.getByText('Se timbra sola a más tardar').first().isVisible()), 'las ventas del periodo en curso esperan su cierre');
  await p.getByRole('radio', { name: /Diaria/ }).check();
  await p.getByRole('button', { name: 'Guardar' }).click();
  await p.getByText('Guardado.').waitFor();
  ok(true, 'el titular cambia la periodicidad a diaria');
  // «Pasa un día»: las tres ventas quedan en el día de ayer.
  sql(`UPDATE "Factura" SET creado = creado - interval '1 day' WHERE id IN ('${v1}','${v2}','${v3}')`);
  await p.goto(B + '/app');
  await p.goto(B + '/app/facturas/globales');
  const fila = p.getByRole('link', { name: /Global A-\d+ · .* · Diaria · 3 ventas|Global A-\d+ .*Diaria.*ventas/ }).first();
  ok(await fila.isVisible(), 'al cerrar el día, la global se timbró sola');
  await p.screenshot({ path: out + 'b7-globales.png', fullPage: true });
  await p.goto(B + `/app/facturas/${v1}`);
  const enGlobal = p.getByRole('link', { name: /factura global A-\d+/ });
  ok(await enGlobal.isVisible(), 'la venta dice en qué global va');
  const globalId = idDe(await enGlobal.getAttribute('href').then((h) => B + h));
  await enGlobal.click();
  await p.waitForURL(/\/globales\//);
  for (const v of [v1, v2, v3]) ok(await p.getByRole('link', { name: `Ticket ${ticket(v)}` }).isVisible(), `la global lista el ticket ${ticket(v)}`);
  await p.screenshot({ path: out + 'b7-global-detalle.png', fullPage: true });
  const xmlGlobal = (await descargar(p, `/app/facturas/globales/${globalId}/xml`)).cuerpo.toString('utf8');
  ok(xmlGlobal.includes('<cfdi:InformacionGlobal Periodicidad="01"') && xmlGlobal.includes('Rfc="XAXX010101000"'), 'el XML va a público en general con periodicidad diaria');
  ok(xmlGlobal.includes(`NoIdentificacion="${ticket(v1)}"`), 'cada venta va con su número de ticket');
  fs.writeFileSync(out + 'b7-global.xml', xmlGlobal);
  const pdfGlobal = await descargar(p, `/app/facturas/globales/${globalId}/pdf`);
  ok(pdfGlobal.tipo === 'application/pdf', 'la global se descarga en PDF');

  // Una venta de la global ya timbrada pide factura: global cancelada (04) y reexpedida sin ella.
  await p.goto(B + `/app/facturas/${v2}`);
  await p.getByLabel('¿A qué paciente?').selectOption({ label: 'CECILIA MIRANDA SANCHEZ' });
  await p.getByRole('button', { name: 'Facturársela' }).click();
  await p.getByRole('heading', { name: 'Factura timbrada' }).waitFor();
  ok(await p.getByRole('heading', { name: 'Factura timbrada' }).isVisible(), 'la venta se factura a nombre de la paciente');
  await p.goto(B + `/app/facturas/globales/${globalId}`);
  ok(await p.getByText('Una de sus ventas se facturó a nombre de un paciente').isVisible(), 'la global original queda cancelada con motivo 04');
  await p.getByRole('link', { name: /global A-\d+/ }).first().click();
  await p.waitForURL((u) => !u.pathname.endsWith(globalId));
  ok(await p.getByText('Reemplaza a la').isVisible(), 'y la reemplaza una nueva');
  ok((await p.getByRole('link', { name: /^Ticket / }).count()) >= 2 && !(await p.getByRole('link', { name: `Ticket ${ticket(v2)}` }).isVisible()), 'la nueva ya no incluye la venta facturada');
  const xmlNueva = (await descargar(p, `/app/facturas/globales/${idDe(p.url())}/xml`)).cuerpo.toString('utf8');
  ok(!xmlNueva.includes(`NoIdentificacion="${ticket(v2)}"`) && xmlNueva.includes(`NoIdentificacion="${ticket(v3)}"`), 'su XML tampoco');

  // Una venta que aún no entra en una global: simplemente sale de ella.
  sql(`UPDATE "Profesional" SET "periodicidadGlobal" = 'MENSUAL' WHERE id = (SELECT "profesionalId" FROM "Usuario" WHERE email = 'demo@fissa.local')`);
  const v4 = await ventaPublico(p, 'Efectivo');
  ok(await p.getByText(/Entra en tu global mensual/).isVisible(), 'una venta nueva dice en qué global entrará');
  await p.getByLabel('¿A qué paciente?').selectOption({ label: 'ESCUELA KEMPER URGATE' });
  await p.getByRole('button', { name: 'Facturársela' }).click();
  await p.getByRole('heading', { name: 'Factura timbrada' }).waitFor();
  ok(await p.getByRole('heading', { name: 'Factura timbrada' }).isVisible() && (await p.getByText('Retención de ISR').isVisible()), 'a una empresa se factura con sus retenciones');
  ok(sql(`SELECT "facturaGlobalId" IS NULL AND estado = 'TIMBRADA' FROM "Factura" WHERE id = '${v4}'`) === 't', 'y ya no queda para la global');

  // ── Recepción: puede registrar pagos pero no cancelar ni cambiar la periodicidad ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  const ppd2 = await timbrar(r, { paciente: 'Kemper', pago: 'Todavía no me paga' });
  ok(await r.getByRole('button', { name: 'Registrar pago' }).isVisible(), 'recepción registra pagos');
  ok(!(await r.getByText('Cancelar esta factura').isVisible()), 'recepción no ve «Cancelar esta factura»');
  await r.goto(B + '/app/facturas/globales');
  ok(await r.getByText('Solo el titular de la cuenta lo puede cambiar.').isVisible(), 'recepción ve la periodicidad sin poder cambiarla');
  void ppd2;

  // ── Celular ──
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'demo@fissa.local');
  await m.goto(B + `/app/facturas/${ppd2.id}`);
  const anchoM = await m.evaluate(() => document.documentElement.scrollWidth);
  ok(anchoM <= 390, `en celular la factura con pagos cabe sin scroll lateral (${anchoM}px)`);
  await m.screenshot({ path: out + 'b7-celular.png', fullPage: true });

  // ── Cron ──
  const sin = await fetch(B + '/api/cron/factura-global');
  ok(sin.status === 401, 'el cron pide su secreto');
  if (process.env.CRON_SECRET) {
    const con = await fetch(B + '/api/cron/factura-global', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    ok(con.status === 200 && 'timbradas' in (await con.json()), 'con su secreto, timbra las pendientes');
  }
  void correos;

  ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
