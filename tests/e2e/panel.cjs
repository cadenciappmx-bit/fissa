/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del panel rediseñado: bienvenida solo al entrar, menú de cuenta (teclado, Escape, foco,
// celular), foto de perfil, permisos de recepción, revisión antes de timbrar, doble clic sin duplicados, respuesta
// perdida que se verifica sin volver a emitir, confirmación solo con UUID y movimiento reducido.
// Requiere la app corriendo y los datos de npm run db:sembrar.
//   node tests/e2e/panel.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const { boton, elegirConsultorio, vista } = require('./facturar-ui.cjs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const DB = (process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa').split('?')[0];
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const sql = (q) => execFileSync('psql', [DB, '-qAt', '-c', q], { encoding: 'utf8' }).trim();

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(p.url() + ' → ' + e.message));
    p.on('console', (m) => m.type() === 'error' && !/Failed to fetch|ERR_FAILED|net::/.test(m.text()) && errores.push(p.url() + ' → ' + m.text()));
    return p;
  };
  const entrar = async (p, email) => {
    await p.goto(B + '/entrar');
    await p.fill('input[name=email]', email);
    await p.fill('input[name=contrasena]', 'fissa1234');
    await p.click('button[type=submit]');
    await p.waitForURL(B + '/app');
  };
  const facturas = () => Number(sql(`SELECT count(*) FROM "Factura" f JOIN "Usuario" u ON u."profesionalId" = f."profesionalId" WHERE u.email = 'demo@fissa.local' AND f.estado <> 'VENTA_PUBLICO'`));
  const avatar = (p) => p.getByRole('button', { name: /^Cuenta de/ });
  const menu = (p) => p.getByRole('dialog', { name: 'Menú de cuenta' });

  // ── Bienvenida: solo tras entrar, nunca al recargar ni al cambiar de sección ──
  let p = await nueva();
  await entrar(p, 'demo@fissa.local');
  ok(await p.getByTestId('bienvenida').count() === 1, 'al entrar aparece la bienvenida de fissa');
  await p.getByTestId('bienvenida').waitFor({ state: 'detached', timeout: 3000 });
  ok(true, 'y se va sola en menos de un segundo');
  await p.reload();
  ok(await p.getByTestId('bienvenida').count() === 0, 'al recargar no se repite');
  await p.getByRole('link', { name: 'Mis facturas' }).first().click();
  await p.waitForURL(B + '/app/facturas');
  ok(await p.getByTestId('bienvenida').count() === 0, 'ni al cambiar de sección');

  // ── Menú de cuenta: teclado, Escape, clic afuera y foco de regreso ──
  ok((await avatar(p).getAttribute('aria-expanded')) === 'false', 'el avatar anuncia que su menú está cerrado');
  await avatar(p).focus();
  await p.keyboard.press('Enter');
  await menu(p).waitFor();
  ok((await avatar(p).getAttribute('aria-expanded')) === 'true', 'con Enter se abre y lo anuncia');
  const textos = await menu(p).innerText();
  for (const t of ['Mi perfil', 'Plan y suscripción', 'Configuración', 'Ayuda', 'Cerrar sesión']) ok(textos.includes(t), `la titular ve «${t}»`);
  ok(await menu(p).evaluate((d) => d.contains(document.activeElement)), 'el foco entra al menú');
  await p.keyboard.press('Escape');
  await menu(p).waitFor({ state: 'hidden' });
  ok(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Cuenta de')), 'Escape lo cierra y el foco vuelve al avatar');
  await avatar(p).click();
  await menu(p).waitFor();
  const caja = await menu(p).boundingBox();
  ok(caja.width >= 290 && caja.width <= 320 && caja.y < 90, 'en escritorio es una tarjeta de ~302 px anclada al avatar');
  await p.mouse.click(400, 600);
  await menu(p).waitFor({ state: 'hidden' });
  ok(true, 'un clic afuera lo cierra');
  await avatar(p).click();
  await menu(p).getByRole('link', { name: 'Mi perfil' }).click();
  await p.waitForURL(/\/app\/configuracion#perfil$/);
  ok(await p.getByRole('heading', { name: 'Mi perfil' }).isVisible(), '«Mi perfil» lleva a su sección en Configuración');

  // ── Foto de perfil ──
  ok(await avatar(p).locator('img').count() === 0 && (await avatar(p).innerText()).includes('AD'), 'sin foto, el avatar muestra las iniciales');
  await p.locator('input[name=foto]').setInputFiles('tests/fixtures/logos/logo.png');
  await p.getByRole('button', { name: 'Guardar foto' }).click();
  await p.getByText('Listo: ya se ve tu foto.').waitFor();
  ok(true, 'la foto se guarda con un aviso breve');
  await avatar(p).locator('img').waitFor();
  const foto = await p.request.get(B + (await avatar(p).locator('img').getAttribute('src')));
  ok(foto.ok() && foto.headers()['content-type'].startsWith('image/') && foto.headers()['cache-control'].includes('private'), 'el avatar usa la foto, servida en privado');
  ok((await (await nueva()).request.get(B + '/cuenta/foto', { maxRedirects: 0 })).status() !== 200, 'sin sesión la foto no se sirve');
  await p.getByRole('button', { name: 'Quitar foto' }).click();
  await p.waitForFunction(() => !document.querySelector('header button[aria-label^="Cuenta de"] img'));
  ok(true, 'al quitarla vuelven las iniciales');
  await p.screenshot({ path: out + 'panel-perfil.png' });

  // ── Celular: el menú de cuenta sube desde abajo ──
  const m = await nueva({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await entrar(m, 'demo@fissa.local');
  await avatar(m).click();
  await menu(m).waitFor();
  await m.waitForTimeout(350); // termina de subir (200 ms)
  const hoja = await menu(m).boundingBox();
  console.log('  hoja:', JSON.stringify(hoja));
  ok(Math.abs(hoja.y + hoja.height - 844) < 2 && hoja.width >= 388, 'en el celular el menú es una hoja inferior a todo lo ancho');
  const salir = await menu(m).getByRole('button', { name: 'Cerrar sesión' }).boundingBox();
  ok(salir.height >= 44, 'con zonas de toque de 44 px');
  await m.screenshot({ path: out + 'panel-menu-movil.png' });
  await menu(m).getByRole('button', { name: 'Cerrar sesión' }).click();
  await m.waitForURL(B + '/');
  await m.goto(B + '/app');
  ok(m.url() === B + '/entrar', 'cerrar sesión desde el menú termina la sesión de verdad');

  // ── Recepción: sin dinero ni opciones de la titular ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  await avatar(r).click();
  const deRecepcion = await menu(r).innerText();
  ok(!deRecepcion.includes('Plan y suscripción') && !deRecepcion.includes('Consultorios'), 'recepción no ve el plan ni los consultorios en su menú');
  ok(deRecepcion.includes('Recepción'), 'su menú dice su rol');
  await r.keyboard.press('Escape');
  ok(!(await r.getByRole('link', { name: 'Resumen mensual' }).count()), 'y no ve Finanzas en la barra lateral');

  // ── Revisión antes de timbrar y doble clic ──
  await p.goto(B + '/app/facturar');
  await elegirConsultorio(p);
  await p.getByRole('button', { name: /Cecilia/i }).first().click();
  await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
  const antes = facturas();
  await vista(p).getByRole('button', { name: 'Revisar factura' }).click();
  const revision = p.getByRole('dialog', { name: 'Revisa antes de timbrar' });
  await revision.waitFor();
  ok(facturas() === antes, 'revisar no timbra nada');
  ok((await revision.innerText()).includes('$600.00'), 'la revisión muestra el total');
  await revision.getByRole('button', { name: 'Seguir editando' }).click();
  await revision.waitFor({ state: 'hidden' });
  await vista(p).getByRole('button', { name: 'Revisar factura' }).click();
  await revision.getByRole('button', { name: 'Timbrar factura' }).dblclick();
  await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/);
  await p.getByRole('heading', { name: 'Factura timbrada' }).waitFor();
  ok(facturas() === antes + 1, 'un doble clic timbra una sola factura');
  const id = p.url().split('/').pop().split('?')[0];
  ok(sql(`SELECT (uuid IS NOT NULL AND estado = 'TIMBRADA') FROM "Factura" WHERE id = '${id}'`) === 't', 'la palomita sale solo con la factura timbrada y su UUID');
  ok(await p.getByRole('status').filter({ hasText: 'Factura timbrada' }).count() === 1, 'la confirmación se anuncia como estado');
  await p.reload();
  ok(await p.locator('[data-visto] .fissa-sello').count() === 1, 'al recargar la palomita ya está dibujada, sin repetir la animación');
  await p.goto(B + `/app/facturas/${id}`);
  ok(await p.getByRole('heading', { name: 'Factura timbrada' }).count() === 0, 'al volver a abrir la factura no hay confirmación');

  // ── Respuesta perdida: se verifica la operación, nunca se vuelve a emitir ──
  await p.goto(B + '/app/facturar');
  await elegirConsultorio(p);
  await p.getByRole('button', { name: /Cecilia/i }).first().click();
  await p.getByRole('radio', { name: 'Transferencia' }).click();
  const antesPerdida = facturas();
  let cortada = false;
  await p.route('**/app/facturar', async (route) => {
    const req = route.request();
    if (!cortada && req.method() === 'POST' && req.postData()?.includes('operacionId')) {
      cortada = true;
      await route.fetch(); // el servidor sí la recibe y la timbra…
      return route.abort('connectionreset'); // …pero la respuesta no llega
    }
    return route.continue();
  });
  // Se vigila el aviso desde antes del clic (la navegación a la factura es del lado del cliente: la ventana sigue).
  await p.evaluate(() => {
    window.__vioVerificando = false;
    new MutationObserver(() => {
      if (document.body.innerText.includes('Estamos verificando el estado de tu factura')) window.__vioVerificando = true;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await boton(p).click();
  await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/, { timeout: 30000 });
  const vioVerificando = p.evaluate(() => window.__vioVerificando);
  ok(await vioVerificando, 'sin respuesta, dijo que estaba verificando (sin palomita)');
  ok(facturas() === antesPerdida + 1, 'encuentra la factura que ya existía y no emite otra');
  await p.unroute('**/app/facturar');

  // ── Si nunca llegó: lo dice y se puede reintentar con la misma operación ──
  await p.goto(B + '/app/facturar');
  await elegirConsultorio(p);
  await p.getByRole('button', { name: /Cecilia/i }).first().click();
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  const antesSinLlegar = facturas();
  let bloqueada = false;
  await p.route('**/app/facturar', (route) => {
    const req = route.request();
    if (!bloqueada && req.method() === 'POST' && req.postData()?.includes('operacionId')) {
      bloqueada = true;
      return route.abort('internetdisconnected');
    }
    return route.continue();
  });
  await boton(p).click();
  await p.getByText('No pudimos confirmar tu factura').waitFor({ timeout: 30000 });
  ok(facturas() === antesSinLlegar && !(await p.getByRole('heading', { name: 'Factura timbrada' }).count()), 'si no llegó, lo dice sin mostrar éxito');
  await boton(p).click();
  await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/);
  ok(facturas() === antesSinLlegar + 1, 'al reintentar se timbra una sola vez');
  await p.unroute('**/app/facturar');

  // ── Excel de Mis facturas: lo que se ve, con montos, solo para la titular ──
  const { unzipSync, strFromU8 } = require('fflate');
  await p.goto(B + '/app/facturas?ver=timbradas&q=cecilia');
  const enlaceExcel = p.getByRole('link', { name: 'Descargar en Excel' });
  ok((await enlaceExcel.getAttribute('href')) === '/app/facturas/excel?ver=timbradas&q=cecilia', 'el Excel baja la misma pestaña y búsqueda que se ven');
  const [descarga] = await Promise.all([p.waitForEvent('download'), enlaceExcel.click()]);
  ok(descarga.suggestedFilename() === 'facturas-timbradas.xlsx', 'se descarga como facturas-timbradas.xlsx');
  const hojaExcel = strFromU8(unzipSync(new Uint8Array(require('fs').readFileSync(await descarga.path())))['xl/worksheets/sheet1.xml']);
  const timbradasCecilia = Number(sql(`SELECT count(*) FROM "Factura" f JOIN "Usuario" u ON u."profesionalId" = f."profesionalId" WHERE u.email = 'demo@fissa.local' AND f.estado = 'TIMBRADA' AND f."receptorNombre" ILIKE '%cecilia%'`));
  ok((hojaExcel.match(/<row /g) ?? []).length === timbradasCecilia + 1, `trae un renglón por factura (${timbradasCecilia}) más los encabezados`);
  ok(hojaExcel.includes('Folio fiscal (UUID)') && hojaExcel.includes('CECILIA MIRANDA SANCHEZ') && /s="2"><v>600<\/v>/.test(hojaExcel), 'con paciente, UUID y el total como número en pesos');
  ok((await r.request.get(B + '/app/facturas/excel', { maxRedirects: 0 })).status() !== 200, 'recepción no puede bajar el Excel con montos');
  await r.goto(B + '/app/facturas');
  ok((await r.getByRole('link', { name: 'Descargar en Excel' }).count()) === 0, 'ni ve el botón');

  // ── Movimiento reducido ──
  const q = await nueva({ reducedMotion: 'reduce' });
  await entrar(q, 'demo@fissa.local');
  ok(!(await q.getByTestId('bienvenida').isVisible()), 'con movimiento reducido no hay bienvenida animada');
  await q.goto(B + `/app/facturas/${id}?nueva=1`);
  const anim = await q.locator('.fissa-sello svg').evaluate((e) => getComputedStyle(e).animationDuration);
  ok(parseFloat(anim) < 0.01, 'y el sello aparece sin animación');

  ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
  await browser.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
