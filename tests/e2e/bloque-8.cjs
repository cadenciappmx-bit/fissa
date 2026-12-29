/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 8: resumen del mes (cuánto apartar) y deducibles del paciente.
// Requiere la app corriendo, los datos de npm run db:sembrar y Mailpit.
//   node tests/e2e/bloque-8.cjs
const { chromium, devices } = require('playwright');
const { boton } = require('./facturar-ui.cjs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const dinero = (t) => Number(String(t).replace(/[^0-9.-]/g, ''));
const ANIO = new Date(Date.now() - 6 * 3600_000).getUTCFullYear();

const esperarCorreo = async (para, asunto) => {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent('to:' + para)}`);
    const m = ((await r.json()).messages ?? []).find((x) => x.Subject.includes(asunto));
    if (m) return m;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
};

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errores.push(`${p.url()}: ${m.text()}`));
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
  const dato = async (p, etiqueta) => dinero(await p.locator('section div', { has: p.getByText(etiqueta, { exact: true }) }).first().locator('p').nth(1).innerText());
  const facturar = async (p, paciente, forma) => {
    await p.goto(B + '/app/facturar');
    await p.getByLabel('Buscar paciente').fill(paciente);
    await p.getByRole('button', { name: new RegExp(paciente, 'i') }).first().click();
    await p.getByRole('radio', { name: forma }).click();
    await boton(p).click();
    await p.waitForURL(/\?nueva=1$/);
  };

  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');

  // ── Resumen antes de facturar ──
  await p.goto(B + '/app/resumen');
  ok(await p.getByRole('heading', { name: /Resumen de/ }).isVisible(), 'el resumen del mes abre');
  const antes = { pagaron: await dato(p, 'Te pagaron'), iva: await dato(p, 'IVA que cobraste'), apartar: dinero(await p.getByTestId('apartar').innerText()) };

  // ── Tres facturas: tarjeta, efectivo y una empresa ──
  await facturar(p, 'Cecilia', 'Tarjeta de débito');
  await facturar(p, 'Cecilia', 'Efectivo');
  await facturar(p, 'Kemper', 'Transferencia');
  ok(true, 'facturas con tarjeta, en efectivo y a una empresa');

  await p.goto(B + '/app/resumen');
  const pagaron = await dato(p, 'Te pagaron');
  ok(Math.abs(pagaron - antes.pagaron - 1693.11) < 0.01, `«Te pagaron» suma lo cobrado: +$1,693.11 (${pagaron})`);
  ok(Math.abs((await dato(p, 'IVA que cobraste')) - antes.iva - 248.28) < 0.01, 'el IVA cobrado suma el de las tres facturas: +$248.28');
  const apartar = dinero(await p.getByTestId('apartar').innerText());
  ok(apartar > antes.apartar, `cuánto apartar sube con lo cobrado (${apartar})`);
  ok(await p.getByText('ISR estimado').isVisible() && (await p.getByText(/Del 1 (de enero )?al \d+ de \w+ de \d{4} te pagaron/).isVisible()), 'explica el ISR del régimen 612 en palabras');
  ok(await p.getByText(/Menos lo que te retuvieron empresas/).first().isVisible(), 'resta lo que retuvo la empresa');
  ok(await p.getByText(/se declara en \w+: a más tardar el 17 de \w+ de \d{4}/).isVisible(), 'dice hasta cuándo se declara');
  ok(await p.getByText(/Y la declaración anual, en abril de \d{4}/).isVisible(), 'aclara que lo del mes es un pago provisional y la anual es en abril');
  ok(await p.getByText(/no sustituye a tu contador/).isVisible(), 'aclara que es un estimado');
  const efectivo = p.locator('section', { has: p.getByRole('heading', { name: 'Pagos en efectivo' }) });
  ok(await efectivo.getByText(/CECILIA MIRANDA SANCHEZ/).first().isVisible(), 'lista los pagos en efectivo');
  ok(await efectivo.getByText('Tus pacientes no pueden deducir lo que pagan en efectivo', { exact: false }).isVisible(), 'avisa que el efectivo no es deducible para el paciente');
  ok(!(await p.getByText(/\b8512\d{4}\b/).count()), 'sin claves del SAT');

  // Gastos del mes: bajan lo que hay que apartar
  await p.getByLabel('Otros gastos con factura, sin IVA').fill('1000');
  await p.getByLabel('IVA de esos gastos').fill('1200');
  await p.getByRole('button', { name: 'Guardar gastos' }).click();
  await p.getByText('El IVA no puede ser mayor que el gasto.').waitFor();
  ok(true, 'revisa que el IVA no sea mayor que el gasto');
  await p.getByLabel('IVA de esos gastos').fill('160');
  await p.getByRole('button', { name: 'Guardar gastos' }).click();
  await p.getByText('Gastos guardados').waitFor();
  await p.waitForFunction((a) => Number(document.querySelector('[data-testid=apartar]').textContent.replace(/[^0-9.-]/g, '')) < a, apartar);
  const conGastos = dinero(await p.getByTestId('apartar').innerText());
  ok(conGastos < apartar, `los gastos bajan lo que hay que apartar (${apartar} → ${conGastos})`);
  await p.reload();
  ok((await p.getByLabel('Otros gastos con factura, sin IVA').inputValue()) === '1000.00', 'los gastos quedan guardados');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: out + 'resumen.png', fullPage: true });
  ok(await p.getByRole('link', { name: 'Descargar el mes (ZIP)' }).isVisible(), 'descarga del mes para el contador');

  await p.getByRole('navigation', { name: 'Cambiar de mes' }).getByRole('link').first().click();
  await p.waitForURL(/\/app\/resumen\?mes=\d{4}-\d{2}$/);
  ok(await p.getByRole('heading', { name: /Resumen de/ }).isVisible(), 'se puede ver otro mes');

  // ── Inicio ──
  await p.goto(B + '/app');
  ok(await p.getByRole('link', { name: /Para apartar/ }).isVisible(), 'el inicio muestra cuánto apartar y lleva al resumen');
  ok(await p.getByRole('link', { name: 'Resumen mensual' }).isVisible() && (await p.getByRole('link', { name: 'Deducibles' }).isVisible()), 'menú con Resumen del mes y Deducibles');

  // ── Deducibles ──
  await p.goto(B + `/app/deducibles?anio=${ANIO}`);
  ok(await p.getByRole('heading', { name: 'Deducibles de tus pacientes' }).isVisible(), 'lista de deducibles del año');
  const fila = p.getByRole('link', { name: /CECILIA MIRANDA SANCHEZ/ });
  ok(await fila.isVisible(), 'Cecilia aparece con sus facturas para deducir');
  ok(!(await p.getByRole('link', { name: /KEMPER/ }).count()), 'una empresa no aparece: no hace declaración de persona física');
  await p.screenshot({ path: out + 'deducibles.png', fullPage: true });
  await fila.click();
  await p.waitForURL(/\/app\/deducibles\/[^/?]+\?anio=/);
  ok(await p.getByText('Pagada en efectivo: no se puede deducir.').first().isVisible(), 'la de efectivo dice por qué no es deducible');
  ok((await p.getByText('Deducible', { exact: true }).count()) >= 2, 'la de tarjeta es deducible');
  const deducible = dinero(await p.locator('section[aria-label=Totales] div').first().locator('p').nth(1).innerText());
  ok(deducible >= 600, `total deducible (${deducible})`);
  ok((await p.getByLabel('Correo del paciente').inputValue()) === 'cecilia@paciente.test', 'propone el correo del paciente');
  await p.getByRole('button', { name: 'Mandar por correo' }).click();
  await p.getByText('Listo: se lo mandamos a cecilia@paciente.test.').waitFor();
  ok(true, 'manda la lista por correo');
  const correo = await esperarCorreo('cecilia@paciente.test', `Tus facturas deducibles de ${ANIO}`);
  ok(correo, 'el correo llega a la bandeja de prueba');
  const mensaje = await (await fetch(`${MAILPIT}/api/v1/message/${correo.ID}`)).json();
  ok(mensaje.Attachments.some((a) => a.FileName === `deducibles-${ANIO}.pdf`), 'lleva el resumen en PDF');
  ok(mensaje.HTML.includes('Ver y descargar mis facturas') && mensaje.ReplyTo?.some((r) => r.Address === 'demo@fissa.local'), 'con el link y respuesta al profesional');
  ok(await p.getByRole('link', { name: 'Compartir por WhatsApp' }).getAttribute('href').then((h) => h.startsWith('https://wa.me/525512345678?text=')), 'WhatsApp al celular del paciente');
  const link = await p.getByLabel('Link para el paciente').inputValue();
  ok(/\/d\/[A-Za-z0-9_-]{43}$/.test(link), 'link largo para el paciente');
  const pdf = await p.request.get(B + (await p.getByRole('link', { name: 'Descargar resumen (PDF)' }).getAttribute('href')));
  ok(pdf.ok() && (await pdf.body()).subarray(0, 4).toString() === '%PDF', 'el profesional descarga el resumen en PDF');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: out + 'deducibles-paciente.png', fullPage: true });

  // ── El paciente, sin cuenta ──
  const c = await nueva({ ...devices['iPhone 13'] });
  await c.goto(link);
  ok(await c.getByRole('heading', { name: `Tus facturas deducibles de ${ANIO}` }).isVisible(), 'el paciente abre su lista sin cuenta');
  ok(await c.getByText('Puedes deducir').isVisible(), 've cuánto puede deducir');
  await c.screenshot({ path: out + 'deducibles-publico.png', fullPage: true });
  const zip = await c.request.get(link + '/zip');
  ok(zip.ok() && (await zip.body()).subarray(0, 2).toString() === 'PK', 'descarga todo en un ZIP');
  const pdfPublico = await c.request.get(link + '/pdf');
  ok(pdfPublico.ok() && (await pdfPublico.body()).subarray(0, 4).toString() === '%PDF', 'y el resumen en PDF');
  ok(await c.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'cabe en el celular');

  // ── Link nuevo: el anterior deja de servir ──
  await p.getByRole('button', { name: 'Crear link nuevo' }).click();
  await p.getByText('Link nuevo listo').waitFor();
  await c.goto(link);
  ok(await c.getByRole('heading', { name: 'Este link no existe' }).isVisible(), 'el link anterior ya no sirve');
  ok((await c.request.get(link + '/zip')).status() === 404, 'ni para descargar');

  await p.goto(B + `/app/deducibles?anio=${ANIO}`);
  ok(await p.getByText(/Enviado el/).first().isVisible(), 'la lista marca a quién ya se le mandó');

  // ── Recepción: deducibles sí, resumen de impuestos no ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  ok(!(await r.getByRole('link', { name: 'Resumen mensual' }).count()), 'recepción no ve el resumen en el menú');
  await r.goto(B + '/app/resumen');
  ok(r.url().includes('sin-permiso=1'), 'recepción no entra al resumen de impuestos');
  await r.goto(B + `/app/deducibles?anio=${ANIO}`);
  ok(await r.getByRole('heading', { name: 'Deducibles de tus pacientes' }).isVisible(), 'recepción sí puede mandar deducibles');

  // ── Celular ──
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'demo@fissa.local');
  await m.goto(B + '/app/resumen');
  await m.screenshot({ path: out + 'resumen-movil.png', fullPage: true });
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'el resumen cabe en el celular');

  if (errores.length) throw new Error('ERRORES DE CONSOLA:\n' + errores.join('\n'));
  console.log('✓ sin errores en la consola del navegador');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
