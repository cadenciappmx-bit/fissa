/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta de la captura rápida de ventas al público: varias ventas de una vez, cada una con su
// fecha, precio y forma de pago; revisión en pantalla y en el servidor; y su factura global al cerrar el periodo.
// Requiere la app corriendo y los datos de npm run db:sembrar. Usa psql para «adelantar el reloj».
//   node tests/e2e/ventas-rapidas.cjs
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const DB = (process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa').split('?')[0];
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const sql = (q) => execFileSync('psql', [DB, '-qAt', '-c', q], { encoding: 'utf8' }).trim();
const pesos = (t) => Number(t.replace(/[^\d.]/g, ''));
// Hoy y el día 1 del mes en la hora del centro de México (UTC−6)
const hoy = new Date(Date.now() - 6 * 3_600_000).toISOString().slice(0, 10);
const primero = hoy.slice(0, 8) + '01';
const mesPasado = (() => {
  const [a, m] = hoy.split('-').map(Number);
  return m === 1 ? `${a - 1}-12-15` : `${a}-${String(m - 1).padStart(2, '0')}-15`;
})();

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(p.url() + ' → ' + e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(p.url() + ' → ' + m.text()));
    return p;
  };
  const entrar = async (p, email) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
  };
  const demo = sql(`SELECT p.id FROM "Profesional" p JOIN "Usuario" u ON u."profesionalId" = p.id WHERE u.email = 'demo@fissa.local' LIMIT 1`);
  sql(`UPDATE "Profesional" SET "periodicidadGlobal" = 'MENSUAL' WHERE id = '${demo}'`);
  const sueltas = () => Number(sql(`SELECT count(*) FROM "Factura" WHERE "profesionalId" = '${demo}' AND estado = 'VENTA_PUBLICO' AND "facturaGlobalId" IS NULL`));
  const antes = sueltas();

  const p = await nueva();
  await entrar(p, 'demo@fissa.local');
  await p.goto(B + '/app/facturas/globales');
  await p.getByRole('link', { name: 'Registrar varias ventas' }).click();
  await p.waitForURL(B + '/app/facturas/globales/capturar');
  ok(await p.getByRole('heading', { name: 'Registrar ventas al público' }).isVisible(), 'desde Facturas globales se abre la captura rápida');
  ok(await p.getByText(/Tu factura global es mensual: ahora va la de \w+ \d{4}/).isVisible(), 'dice qué global está abierta y hasta cuándo se puede registrar');

  const venta = (n) => p.getByRole('listitem', { name: `Venta ${n}`, exact: true });
  ok((await p.getByLabel('Fecha de la venta 1').inputValue()) === hoy, 'la primera venta empieza con la fecha de hoy');
  ok((await p.getByLabel('Precio de la venta 1').inputValue()) !== '', 'trae el precio de lista del concepto');
  ok((await p.getByLabel('Fecha de la venta 1').getAttribute('min')) === primero, 'el calendario solo deja fechas del periodo abierto');

  // Tres ventas: la segunda repite lo de la primera y se cambia; la tercera, otro concepto con cantidad 2.
  await p.getByLabel('Cómo te pagó la venta 1').selectOption({ label: 'Efectivo' });
  await p.getByRole('button', { name: '+ Agregar otra venta' }).click();
  ok((await p.getByLabel('Cómo te pagó la venta 2').inputValue()) === '01', 'la venta nueva repite la forma de pago de la anterior');
  await p.getByLabel('Fecha de la venta 2').fill(primero);
  await p.getByLabel('Cómo te pagó la venta 2').selectOption({ label: 'Tarjeta de débito' });
  await p.getByLabel('Precio de la venta 2').fill('850');
  await p.getByRole('button', { name: '+ Agregar otra venta' }).click();
  const opciones = await p.getByLabel('Concepto de la venta 3').locator('option').allInnerTexts();
  ok(opciones.length >= 2, `se elige entre los conceptos del catálogo (${opciones.length})`);
  await p.getByLabel('Concepto de la venta 3').selectOption({ label: opciones[1] });
  ok((await p.getByLabel('Precio de la venta 3').inputValue()) !== '850', 'al cambiar de concepto se pone su precio');
  await p.getByLabel('Cantidad de la venta 3').fill('2');
  await p.getByLabel('Cómo te pagó la venta 3').selectOption({ label: 'Transferencia' });

  const totales = [];
  for (const n of [1, 2, 3]) totales.push(pesos(await venta(n).locator('p.font-semibold').innerText()));
  const suma = pesos(await p.locator('strong', { hasText: '$' }).last().innerText());
  ok(totales.every((t) => t > 0) && Math.abs(totales.reduce((a, b) => a + b, 0) - suma) < 0.005, `el total suma las tres ventas (${suma})`);
  ok(await p.getByRole('button', { name: 'Registrar 3 ventas' }).isEnabled(), 'el botón dice cuántas se registran');

  // Revisión en pantalla: fecha fuera del periodo y precio vacío.
  await p.getByLabel('Fecha de la venta 2').fill(mesPasado);
  ok(await venta(2).getByText(/La fecha tiene que ser de/).isVisible(), 'una fecha de un periodo ya cerrado se marca');
  ok(await p.getByRole('button', { name: 'Registrar 3 ventas' }).isDisabled() && (await p.getByText('Revisa la venta 2 para poder registrar.').isVisible()), 'con un error no se puede registrar');
  await p.getByLabel('Fecha de la venta 2').fill(primero);
  await p.getByLabel('Precio de la venta 1').fill('');
  ok(await venta(1).getByText(/Pon el precio/).isVisible(), 'sin precio pide el precio');
  const precio1 = '600';
  await p.getByLabel('Precio de la venta 1').fill(precio1);

  // Quitar y volver a poner una venta
  await p.getByRole('button', { name: '+ Agregar otra venta' }).click();
  await p.getByRole('button', { name: 'Quitar la venta 4' }).click();
  ok((await p.getByRole('listitem', { name: /^Venta \d$/ }).count()) === 3, 'una venta se quita con la ✕');
  await p.screenshot({ path: out + 'vr-captura.png', fullPage: true });

  // El servidor también revisa: una fecha fuera del periodo enviada a mano no se guarda (y no se guarda ninguna).
  await p.evaluate((dia) => {
    const campo = document.querySelector('input[name=datos]');
    const datos = JSON.parse(campo.value);
    datos.ventas[2].dia = dia;
    campo.value = JSON.stringify(datos);
    campo.setAttribute('value', campo.value);
    campo.form.requestSubmit();
  }, mesPasado);
  await p.getByRole('alert').filter({ hasText: 'Venta 3: la fecha tiene que ser de' }).waitFor();
  ok(sueltas() === antes, 'el servidor la rechaza y no guarda ninguna de las tres');

  await p.getByRole('button', { name: 'Registrar 3 ventas' }).click();
  await p.waitForURL(B + '/app/facturas/globales?capturadas=3');
  ok(await p.getByText('Registramos 3 ventas al público').isVisible(), 'al registrar, avisa cuántas se guardaron');
  ok(sueltas() === antes + 3, 'quedan tres ventas al público en curso, cada una por separado');
  await p.screenshot({ path: out + 'vr-registradas.png', fullPage: true });

  const nuevas = sql(
    `SELECT id || '|' || to_char(creado AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI') || '|' || "formaPago" || '|' || total FROM "Factura" WHERE "profesionalId" = '${demo}' AND estado = 'VENTA_PUBLICO' AND "facturaGlobalId" IS NULL ORDER BY creado DESC, id LIMIT 3`,
  ).split('\n').map((l) => l.split('|'));
  const delPrimero = nuevas.find((v) => v[1] === `${primero}T18:00`);
  ok(delPrimero && delPrimero[2] === '28' && Math.abs(Number(delPrimero[3]) - totales[1]) < 0.005, 'la del día 1 se guardó con su fecha, su forma de pago (débito) y su total');
  ok(nuevas.some((v) => v[2] === '03') && nuevas.some((v) => v[2] === '01'), 'cada venta conserva su forma de pago');
  const ids = sql(`SELECT id FROM "Factura" WHERE "profesionalId" = '${demo}' AND estado = 'VENTA_PUBLICO' AND "facturaGlobalId" IS NULL AND creado >= now() - interval '40 days' ORDER BY creado DESC LIMIT 3`).split('\n');

  // «Pasa el mes»: las ventas quedan en un periodo cerrado y la global se timbra sola, con un ticket por venta.
  sql(`UPDATE "Factura" SET creado = creado - interval '1 month' WHERE id IN (${ids.map((i) => `'${i}'`).join(',')})`);
  await p.goto(B + '/app/facturas/globales');
  const global = sql(`SELECT DISTINCT "facturaGlobalId" FROM "Factura" WHERE id IN (${ids.map((i) => `'${i}'`).join(',')})`);
  ok(global && !global.includes('\n'), 'al cerrar el periodo, las tres van en la misma factura global');
  ok(sql(`SELECT estado FROM "FacturaGlobal" WHERE id = '${global}'`) === 'TIMBRADA', 'la global se timbró sola (simulador)');
  await p.goto(B + `/app/facturas/globales/${global}`);
  for (const id of ids) ok(await p.getByRole('link', { name: `Ticket ${id.slice(-8).toUpperCase()}` }).isVisible(), `la global lista el ticket ${id.slice(-8).toUpperCase()}`);
  await p.screenshot({ path: out + 'vr-global.png', fullPage: true });

  // Recepción también puede registrar ventas; en el celular, cada venta se apila.
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'recepcion@fissa.local');
  await m.goto(B + '/app/facturas/globales/capturar');
  ok(await m.getByLabel('Concepto de la venta 1').isVisible(), 'recepción la usa y se ve bien en el celular');
  const ancho = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(ancho, 'en el celular no hay scroll de lado');
  await m.getByRole('button', { name: '+ Agregar otra venta' }).click();
  await m.screenshot({ path: out + 'vr-celular.png', fullPage: true });

  // Desde Facturar, «No quiere factura» lleva a la captura rápida
  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: 'No quiere factura' }).click();
  ok(await p.getByRole('link', { name: '¿Varias? Regístralas juntas' }).getAttribute('href') === '/app/facturas/globales/capturar', 'Facturar ofrece registrarlas juntas');

  ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  await browser.close();
  fs.writeFileSync(out + 'vr-ok.txt', 'ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
