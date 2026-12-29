/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta de los bloques 1 y 2 con un navegador real.
// Requiere la app corriendo (npm run build && npm start) y los datos de npm run db:sembrar.
//   ADMIN_PASS=<contraseña del admin> node tests/e2e/bloques-1-2.cjs
// Necesita Playwright instalado (npm i -D playwright && npx playwright install chromium).
const { chromium } = require('playwright');
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const ok = (c, m) => { if (!c) { throw new Error('FALLÓ: ' + m); } console.log('✓ ' + m); };
(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = {}) => { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts }); const p = await ctx.newPage(); p.on('pageerror', e => errores.push(e.message)); p.on('console', m => m.type()==='error' && errores.push(m.text())); return p; };

  // Landing
  let p = await nueva({ deviceScaleFactor: 2 });
  await p.goto(B + '/');
  ok(await p.getByText('Factura antes de').first().isVisible(), 'landing muestra la promesa');
  await p.screenshot({ path: out + 'landing.png', fullPage: true });

  // Registro con errores
  await p.goto(B + '/registro?profesion=nutricion');
  ok(await p.locator('select[name=profesion]').inputValue() === 'NUT', 'registro preselecciona la profesión del enlace (también con el nombre anterior)');
  await p.fill('input[name=nombre]', 'Laura Nutrióloga');
  await p.fill('input[name=email]', 'demo@fissa.local');
  await p.fill('input[name=contrasena]', 'contrasena-segura');
  await p.check('input[name=acepto]');
  await p.click('button[type=submit]');
  await p.getByText('Ya hay una cuenta con este correo').waitFor();
  ok(true, 'registro rechaza correo repetido y conserva lo escrito');
  ok(await p.locator('input[name=nombre]').inputValue() === 'Laura Nutrióloga', 'conserva el nombre tras el error');
  ok(await p.locator('input[name=acepto]').isChecked(), 'y la aceptación del aviso y los términos');

  // Registro correcto
  const email = `laura${Date.now()}@ejemplo.mx`;
  await p.fill('input[name=email]', email);
  await p.fill('input[name=contrasena]', 'contrasena-segura');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app/alta/profesion');
  await p.goto(B + '/app');
  ok(await p.getByText('Hola, Laura').isVisible(), 'registro entra a la app');
  ok(await p.getByText('Antes de tu primera factura').isVisible(), 'el inicio le muestra sus pasos de alta');
  await p.goto(B + '/app/catalogo');
  const concepto = (nombre) => p.locator(`main input[name=nombre][value="${nombre}"]`);
  ok(await concepto('Consulta de nutrición').isVisible(), 'sus servicios de nutrición vienen propuestos');
  ok((await concepto('Suplemento alimenticio').count()) === 0, 'los productos no se agregan solos: solo si los vende');
  ok((await concepto('Consulta podológica').count()) === 0, 'no incluye conceptos de otra profesión');
  ok(await p.getByText('Sin precio').first().isVisible() || (await p.locator('main input[name=precio]').first().inputValue()) === '', 'los servicios llegan sin precio: nunca $0');
  ok((await p.locator('main input[name=nombre]').first().inputValue()) === 'Consulta de nutrición', 'primero va su servicio principal');
  ok(await p.getByText(/Tráelos de tus compras/).isVisible(), 'productos: invita a traerlos de sus compras');
  await p.screenshot({ path: out + 'app-nutricion.png', fullPage: true });
  await p.goto(B + '/admin');
  ok(p.url() === B + '/app', 'un profesional no entra a /admin');
  await p.getByRole('button', { name: /^Cuenta de/ }).click();
  await p.getByRole('button', { name: 'Cerrar sesión' }).click();
  await p.waitForURL(B + '/');
  await p.goto(B + '/app'); ok(p.url() === B + '/entrar', 'tras salir, /app pide entrar');

  // Entrar con contraseña mala y buena
  await p.fill('input[name=email]', email);
  await p.fill('input[name=contrasena]', 'mala-mala');
  await p.click('button[type=submit]');
  await p.getByText('El correo o la contraseña no coinciden.').waitFor();
  ok(true, 'contraseña incorrecta muestra error genérico');
  await p.fill('input[name=contrasena]', 'contrasena-segura');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app'); ok(true, 'entrar con datos correctos');

  // Recepción: ve Facturar y Configuración (solo su contraseña), no el Resumen
  p = await nueva();
  await p.goto(B + '/entrar');
  await p.fill('input[name=email]', 'recepcion@fissa.local');
  await p.fill('input[name=contrasena]', 'fissa1234');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app');
  const nav = await p.locator('nav[aria-label=Secciones]').innerText();
  ok(nav.includes('Nueva factura') && !nav.includes('Resumen'), 'recepción ve solo sus secciones');
  ok(await p.getByText(/^Podología ·/).isVisible() && (await p.getByText(/^Facturas en /).isVisible()), 'recepción entra al tablero de su profesional (podología), sin montos');

  // Admin
  p = await nueva({ deviceScaleFactor: 2 });
  await p.goto(B + '/entrar');
  await p.fill('input[name=email]', 'admin@fissa.local');
  await p.fill('input[name=contrasena]', process.env.ADMIN_PASS);
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/admin');
  ok(await p.getByText(email).isVisible(), 'admin ve al cliente recién registrado');
  await p.goto(B + '/admin/catalogo');
  ok(await p.getByText('Vigente').first().isVisible(), 'admin ve la edición vigente del catálogo');
  ok(await p.getByText('Consulta de nutrición').first().isVisible(), 'y sus conceptos');
  await p.screenshot({ path: out + 'admin-catalogo.png' });
  await p.goto(B + '/admin/reglas');
  ok(await p.getByText(/Las 19 reglas/).isVisible(), 'admin ve las 19 reglas con su cobertura');
  await p.goto(B + '/app'); ok(p.url() === B + '/entrar' || p.url() === B + '/admin', 'admin no entra a /app de profesional');

  // Móvil
  p = await nueva({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto(B + '/entrar');
  await p.fill('input[name=email]', 'demo@fissa.local');
  await p.fill('input[name=contrasena]', 'fissa1234');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app');
  await p.screenshot({ path: out + 'app-movil.png' });

  console.log(errores.length ? 'ERRORES DE CONSOLA:\n' + errores.join('\n') : '✓ sin errores en la consola del navegador');
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
