/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta de la prueba gratis: registro sin tarjeta con correo de bienvenida, aviso de días restantes
// en el panel, correos de la tarea diaria (7 días, último día, terminó) sin repetirse, cuenta que se queda al terminar,
// botón «Probar el correo» de administración y pago que la reactiva.
// Requiere la app corriendo (npm run start), los datos de npm run db:sembrar, Mailpit y la base local.
//   CRON_SECRET=... ADMIN_PASS=... node tests/e2e/prueba-gratis.cjs
const { chromium, devices } = require('playwright');
const { Client } = require('pg');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const SELLO = Date.now().toString(36);
const CORREO = `paula-${SELLO}@consultorio.test`;
const NOMBRE = `Paula Prueba ${SELLO}`;

const correos = async (para, asunto) => {
  const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
  return ((await r.json()).messages ?? []).filter((x) => x.Subject.includes(asunto));
};
const esperarCorreo = async (para, asunto) => {
  for (let i = 0; i < 40; i++) {
    const [m] = await correos(para, asunto);
    if (m) return (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json();
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
};
// La animación de bienvenida al entrar: esperar a que aparezca y se vaya antes de mirar la pantalla
const sinBienvenida = async (p) => {
  await p.getByTestId('bienvenida').waitFor({ state: 'attached', timeout: 2500 }).catch(() => undefined);
  await p.getByTestId('bienvenida').waitFor({ state: 'detached', timeout: 5000 });
};
const cron = (secreto = process.env.CRON_SECRET) => fetch(B + '/api/cron/prueba', { headers: { authorization: `Bearer ${secreto}` } });

(async () => {
  const sql = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa' });
  await sql.connect();
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errores.push(`${p.url()}: ${m.text()}`));
    return p;
  };
  const fijarPrueba = (expresion) => sql.query(`UPDATE "Profesional" SET "pruebaHasta" = ${expresion} WHERE nombre = $1`, [NOMBRE]);

  try {
    // ── 1. Registro: sin tarjeta, 30 días y correo de bienvenida ──
    const p = await nueva();
    await p.goto(B + '/registro?profesion=nutricion');
    await p.fill('input[name=nombre]', NOMBRE);
    await p.fill('input[name=email]', CORREO);
    await p.fill('input[name=contrasena]', 'contrasena-segura');
    await p.check('input[name=acepto]');
    ok((await p.locator('input[name*=tarjeta], input[autocomplete^=cc-]').count()) === 0, 'el registro no pide tarjeta');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app/alta/profesion');
    const bienvenida = await esperarCorreo(CORREO, 'Tu prueba gratis de fissa ya empezó');
    ok(!!bienvenida, 'al registrarse le llega el correo de bienvenida');
    ok(/dura 30 días, hasta el \d+ de \w+/.test(bienvenida.Text) && /\/app\/alta/.test(bienvenida.Text), 'dice que dura 30 días, hasta qué fecha, y lleva a terminar el alta');
    ok(!/IVA/.test(bienvenida.Text) && /\$199 al mes/.test(bienvenida.Text), 'solo dice el costo del plan, sin IVA');
    const registro = (await sql.query(`SELECT "pruebaHasta", creado FROM "Profesional" WHERE nombre = $1`, [NOMBRE])).rows[0];
    const dias = (registro.pruebaHasta - registro.creado) / 86_400_000;
    ok(dias > 29 && dias <= 30, `la prueba acaba a los 30 días, a medianoche (${dias.toFixed(2)} días)`);

    await p.goto(B + '/app');
    await sinBienvenida(p);
    const aviso = p.getByRole('status').filter({ hasText: /^Te quedan 30 días de prueba gratis/ });
    ok(await aviso.isVisible(), 'el panel dice cuántos días de prueba quedan');
    ok(/hasta el \d+ de \w+\), sin tarjeta/.test(await aviso.innerText()), 'y hasta qué fecha');
    await p.screenshot({ path: out + 'prueba-30-dias.png' });
    await p.goto(B + '/app/catalogo');
    ok(await p.getByRole('status').filter({ hasText: /^Te quedan 30 días/ }).isVisible(), 'el aviso sale en todas las pantallas');
    await p.goto(B + '/app/configuracion');
    ok(await p.getByText('Prueba gratis hasta el').isVisible() && (await p.getByText('En prueba').isVisible()), 'Configuración dice hasta cuándo es la prueba');

    // ── 2. Tarea diaria: sin la llave no corre ──
    ok((await cron('otra')).status === 401, 'la tarea de los correos pide su llave');

    // ── 3. Última semana: aviso en ámbar y un solo correo ──
    await fijarPrueba(`now() + interval '3 days 2 hours'`);
    await p.goto(B + '/app');
    ok(await p.getByText('Te quedan 4 días de prueba gratis').isVisible(), 'la última semana el aviso es más visible');
    ok(await p.getByRole('link', { name: 'Ver cómo pagar' }).first().isVisible(), 'y lleva a cómo pagar');
    await p.screenshot({ path: out + 'prueba-4-dias.png' });
    const r1 = await (await cron()).json();
    ok(r1.enviados >= 1 && r1.errores === 0, 'la tarea manda los recordatorios');
    const semana = await esperarCorreo(CORREO, 'Te quedan 4 días de prueba gratis en fissa');
    ok(!!semana && /\$199 al mes/.test(semana.Text) && /\/app\/configuracion#plan/.test(semana.Text), 'le llega el correo de la última semana con el costo y cómo pagar');
    await cron();
    ok((await correos(CORREO, 'de prueba gratis en fissa')).length === 1, 'si la tarea corre otra vez no repite el correo');

    // ── 4. Último día ──
    await fijarPrueba(`now() + interval '5 hours'`);
    await p.goto(B + '/app');
    ok(await p.getByText('Hoy es tu último día de prueba gratis').isVisible(), 'el último día lo dice así');
    await cron();
    ok(!!(await esperarCorreo(CORREO, 'Hoy es tu último día de prueba gratis')), 'y le llega el correo del último día');

    // ── 5. Terminó: no se borra nada, pero ya no hay facturas nuevas ──
    await fijarPrueba(`now() - interval '1 hour'`);
    await p.goto(B + '/app');
    ok(await p.getByText('Tu prueba gratis terminó').isVisible(), 'al terminar avisa que la prueba terminó');
    ok(await p.getByText(/tu cuenta y tus datos se quedan/).isVisible(), 'y que su cuenta y sus datos se quedan');
    await p.screenshot({ path: out + 'prueba-terminada.png' });
    await p.goto(B + '/app/facturas');
    ok(await p.getByRole('heading', { name: 'Mis facturas' }).isVisible(), 'puede seguir entrando a sus facturas');
    await p.goto(B + '/app/configuracion');
    ok(await p.getByText('La prueba terminó el').isVisible() && (await p.getByText('Prueba terminada').isVisible()), 'Configuración dice cuándo terminó');
    ok(await p.getByText(/paga tu primer mes/i).first().isVisible(), 'y que pague su primer mes para volver a facturar');
    await cron();
    const fin = await esperarCorreo(CORREO, 'Tu prueba gratis de fissa terminó');
    ok(!!fin && /no borramos nada/.test(fin.Text), 'le llega el correo de que terminó, sin borrar nada');

    // ── 6. Administración: la ve terminada, prueba el correo y registra el pago ──
    const a = await nueva();
    await a.goto(B + '/entrar');
    await a.fill('input[name=email]', 'admin@fissa.local');
    await a.fill('input[name=contrasena]', process.env.ADMIN_PASS);
    await a.click('button[type=submit]');
    await a.waitForURL(B + '/admin');
    await sinBienvenida(a);
    ok(await a.getByRole('row', { name: new RegExp(NOMBRE) }).getByText('Prueba terminada').isVisible(), 'administración ve la prueba terminada');

    await a.goto(B + '/admin/cuenta');
    ok(await a.getByRole('heading', { name: 'Probar el correo' }).isVisible(), 'administración tiene «Probar el correo»');
    ok(await a.getByText(/todavía no está configurado/).isVisible(), 'dice que el correo real no está configurado en local');
    await a.getByLabel('Mándalo a').fill(`prueba-${SELLO}@fissa.local`);
    await a.getByRole('button', { name: 'Mandar correo de prueba' }).click();
    await a.getByText(/Se mandó a la bandeja local de prueba/).waitFor();
    ok(!!(await esperarCorreo(`prueba-${SELLO}@fissa.local`, 'Correo de prueba de fissa')), 'el correo de prueba llega');
    await a.screenshot({ path: out + 'admin-probar-correo.png', fullPage: true });

    await a.goto(B + '/admin');
    await a.getByRole('link', { name: NOMBRE }).click();
    await a.waitForURL(/\/admin\/clientes\//);
    await a.getByRole('button', { name: 'Registrar pago' }).click();
    await a.getByText(/registrado\.$/).waitFor();
    await a.screenshot({ path: out + 'admin-cliente-prueba.png', fullPage: true });

    await p.goto(B + '/app/configuracion');
    ok(await p.getByText('Al corriente').isVisible() && (await p.getByText('Pagado hasta el').isVisible()), 'con el pago vuelve a estar al corriente');
    const pago = await p.getByRole('list', { name: 'Pagos registrados' }).innerText();
    ok(/\d+ \w{3}( \d{4})? – \d+ \w{3} \d{4}|[A-Z][a-z]+ \d{4}/.test(pago), 'el mes pagado dice sus fechas (empieza el día en que terminó la prueba)');
    await p.goto(B + '/app');
    ok((await p.getByText('Tu prueba gratis terminó').count()) === 0, 'y ya no sale el aviso');

    // ── 7. Celular ──
    await fijarPrueba(`now() + interval '20 days'`);
    await sql.query(`DELETE FROM "Suscripcion" WHERE "profesionalId" = (SELECT id FROM "Profesional" WHERE nombre = $1)`, [NOMBRE]);
    const m = await nueva({ ...devices['iPhone 13'] });
    await m.goto(B + '/entrar');
    await m.fill('input[name=email]', CORREO);
    await m.fill('input[name=contrasena]', 'contrasena-segura');
    await m.click('button[type=submit]');
    await m.waitForURL(/\/app/);
    await sinBienvenida(m);
    await m.goto(B + '/app');
    ok(await m.getByRole('status').filter({ hasText: /^Te quedan 2\d días de prueba gratis/ }).isVisible(), 'en el celular también sale el aviso');
    ok((await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, 'y cabe sin moverse de lado');
    await m.screenshot({ path: out + 'prueba-movil.png' });

    ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  } finally {
    await sql.end();
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
