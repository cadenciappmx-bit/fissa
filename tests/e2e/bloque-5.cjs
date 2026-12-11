/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 5 (facturar con el motor de reglas y el simulador de timbrado).
// Requiere la app corriendo y los datos de npm run db:sembrar (cuenta demo lista para facturar).
//   node tests/e2e/bloque-5.cjs
const { chromium, devices } = require('playwright');
const path = require('path');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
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
  const total = (p) => p.getByTestId('total').innerText();
  const elegirPaciente = async (p, texto) => {
    await p.getByLabel('Buscar paciente').fill(texto);
    await p.getByRole('button', { name: new RegExp(texto, 'i') }).first().click();
  };
  const boton = (p) => p.getByRole('complementary', { name: 'Vista previa' }).locator('button[type=submit]');

  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');
  ok(await p.getByText('Factura tu consulta en dos clics').isVisible(), 'el inicio invita a facturar');
  await p.getByRole('link', { name: 'Facturar', exact: true }).last().click();
  await p.waitForURL(B + '/app/facturar');

  // ── Persona física, tarjeta: 16% con IVA incluido ──
  ok(await p.getByLabel('Descripción de Consulta podológica').inputValue() === 'Consulta podológica', 'la consulta frecuente ya viene puesta');
  ok(await boton(p).isDisabled(), 'sin paciente no se puede timbrar');
  await elegirPaciente(p, 'Cecilia');
  ok(await boton(p).isDisabled(), 'sin forma de pago no se puede timbrar');
  await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
  ok(await total(p) === '$600.00', 'el total es lo que paga el paciente: $600.00');
  ok(await p.getByText('$517.24 + IVA $82.76').isVisible(), 'desglosa la base y el IVA del 16%');
  ok(await p.getByLabel('Uso de la factura').inputValue() === 'D01', 'el uso viene del paciente: gastos médicos');
  ok(await p.getByText('Por verificar:').first().isVisible(), 'muestra la nota del concepto por verificar');
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  ok(await p.getByText('no podrá deducirla').isVisible(), 'en efectivo avisa que no es deducible');
  await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
  ok(!(await p.getByText('no podrá deducirla').isVisible()), 'con tarjeta el aviso desaparece');
  const folio = (await p.getByRole('complementary', { name: 'Vista previa' }).innerText()).match(/Serie A, folio (\d+)/)[1];
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: out + 'facturar.png', fullPage: true });
  await boton(p).click();
  await p.waitForURL(/\/app\/facturas\/[^/]+\?nueva=1$/);
  ok(await p.getByRole('heading', { name: `Factura A-${folio}` }).isVisible(), `se timbra con la serie y el folio del consultorio (A-${folio})`);
  ok(await p.getByText('¡Factura timbrada!').isVisible(), 'confirma el timbrado');
  ok(/Folio fiscal: [0-9A-F-]{36}/.test(await p.locator('main').innerText()), 'tiene folio fiscal (UUID)');
  ok(await p.getByText('Pagada · Tarjeta de débito').isVisible(), 'guarda la forma de pago');
  await p.screenshot({ path: out + 'factura-timbrada.png', fullPage: true });

  // ── Frontera con aviso: 8% ──
  await p.goto(B + '/app/facturar');
  await p.getByRole('radio', { name: /Consultorio Tijuana/ }).click();
  await elegirPaciente(p, 'Cecilia');
  await p.getByRole('radio', { name: 'Transferencia' }).click();
  ok(await p.getByText('IVA 8%', { exact: true }).isVisible(), 'en Tijuana con aviso el concepto va al 8%');
  ok(await p.getByText('$555.56 + IVA $44.44').isVisible() && (await total(p)) === '$600.00', 'mismo precio, IVA del 8%');

  // ── Empresa: retenciones ──
  await p.goto(B + '/app/facturar');
  await elegirPaciente(p, 'Kemper');
  await p.getByRole('radio', { name: 'Transferencia' }).click();
  ok(await p.getByLabel('Uso de la factura').inputValue() === 'G03', 'a una empresa le propone gastos en general');
  ok(await p.getByText('Retención de ISR').isVisible() && (await p.getByText('Retención de IVA').isVisible()), 'a una empresa le aplica retenciones');
  ok(await total(p) === '$493.11', 'total con retenciones: $493.11');
  ok(await p.getByText('te retiene 10% de ISR').isVisible(), 'explica la retención');
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('¡Factura timbrada!').isVisible() && (await p.getByText('Retención de ISR').isVisible()), 'la factura timbrada guarda las retenciones');

  // ── Concepto sin clave del SAT → catálogo ──
  // (Para poder repetir la prueba, primero se le quita la clave a las plantillas.)
  await p.goto(B + '/app/catalogo');
  const sinClave = p.locator('section[id]', { has: p.locator('input[value="Plantillas u órtesis"]') });
  await sinClave.getByLabel('Clave del SAT').fill('');
  await sinClave.getByRole('button', { name: 'Guardar' }).click();
  await sinClave.getByText('Guardado').waitFor();
  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: /\+ Plantillas u órtesis/ }).click();
  ok(await p.getByText('no tiene clave del SAT').isVisible(), 'un concepto sin clave bloquea el timbrado');
  await p.getByRole('link', { name: 'Ir a mi catálogo' }).click();
  await p.waitForURL(/\/app\/catalogo#/);
  const tarjeta = p.locator('section[id]', { has: p.locator('input[value="Plantillas u órtesis"]') });
  await tarjeta.getByLabel(/Buscar clave del SAT/).fill('plantillas zapatos');
  await tarjeta.getByRole('button', { name: /46182208/ }).click();
  ok(await tarjeta.getByText('Plantillas para zapatos').isVisible(), 'el catálogo busca la clave por palabra');
  await tarjeta.getByLabel('Se vende por').selectOption('PR');
  await tarjeta.getByRole('button', { name: 'Guardar' }).click();
  await tarjeta.getByText('Guardado').waitFor();
  ok(true, 'guarda la clave y la unidad del producto');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: out + 'catalogo.png', fullPage: true });

  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: /\+ Plantillas u órtesis/ }).click();
  await elegirPaciente(p, 'Cecilia');
  await p.getByRole('radio', { name: 'Todavía no me paga' }).click();
  ok(!(await p.getByText('no tiene clave del SAT').isVisible()), 'con clave ya se puede facturar');
  ok(await p.getByText('complemento de pago').isVisible(), 'pago pendiente: avisa del complemento');
  ok(await total(p) === '$1,800.00', 'servicio y producto: $1,800.00');
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('Pago pendiente (en parcialidades o diferido)').isVisible(), 'se timbra como pago pendiente');

  // ── Paciente sin datos: se guarda, se le manda el link y se timbra sola ──
  const nombre = `Rosa ${String(Date.now()).slice(-5)}`;
  await p.goto(B + '/app/pacientes/nuevo');
  await p.fill('input[name=nombre]', nombre);
  await p.click('text=Crear link');
  await p.waitForURL(/\?link=nuevo$/);
  await p.getByRole('link', { name: 'Facturarle' }).click();
  await p.waitForURL(/\/app\/facturar\?paciente=/);
  ok(await p.getByText('Faltan sus datos fiscales').isVisible(), 'Facturar sabe que le faltan datos');
  await p.getByRole('radio', { name: 'Transferencia' }).click();
  ok(await boton(p).innerText() === 'Guardar y pedirle sus datos', 'ofrece guardar y pedirle sus datos');
  await boton(p).click();
  await p.waitForURL(/\/app\/facturas\/[^/]+\?link=nuevo$/);
  const borradorUrl = p.url().split('?')[0];
  ok(await p.getByText(`Esperando los datos de ${nombre}`).isVisible(), 'la factura espera los datos del paciente');
  const link = await p.getByLabel('Link para el paciente').inputValue();
  const c = await nueva({ ...devices['iPhone 13'] });
  await c.goto(link);
  await c.setInputFiles('input[name=constancia]', path.join(__dirname, '..', 'fixtures', 'constancias', 'fisica.pdf'));
  await c.click('text=Leer mi constancia');
  await c.getByText('Revisa tus datos').waitFor();
  await c.click('text=Confirmar mis datos');
  await c.getByText('Tu factura ya está hecha').waitFor();
  ok(true, 'al confirmar sus datos, el paciente sabe que su factura ya está hecha');
  await p.goto(borradorUrl);
  ok(await p.getByText('Timbrada', { exact: true }).isVisible(), 'la factura se timbró sola');
  ok(await p.getByText('XOCHILT CASAS CHAVEZ').isVisible(), 'con los datos de la constancia');

  // ── Venta al público ──
  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: 'No quiere factura' }).click();
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  ok(await p.getByText('se junta en tu factura global').first().isVisible(), 'sin factura va a la global');
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('Venta registrada').isVisible(), 'registra la venta al público');

  // ── Listado ──
  await p.goto(B + '/app/facturas');
  ok(await p.getByText(`Factura A-${folio}`).isVisible(), 'el listado muestra las facturas');
  await p.getByRole('link', { name: 'Ventas al público' }).click();
  await p.waitForURL(/ver=publico/);
  ok(!(await p.getByText(`Factura A-${folio}`).isVisible()), 'filtra por estado');
  await p.goto(B + '/app/facturas');
  await p.screenshot({ path: out + 'facturas.png' });

  // ── Recepción factura pero no edita el catálogo ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  await r.goto(B + '/app/facturar');
  ok(await r.getByRole('heading', { name: 'Facturar' }).isVisible(), 'recepción puede facturar');
  await r.goto(B + '/app/catalogo');
  ok(r.url().includes('sin-permiso=1'), 'recepción no edita el catálogo');

  // ── Celular ──
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'demo@fissa.local');
  await m.goto(B + '/app/facturar');
  await elegirPaciente(m, 'Cecilia');
  await m.getByRole('radio', { name: 'Tarjeta de crédito' }).click();
  await m.evaluate(() => window.scrollTo(0, 0));
  await m.screenshot({ path: out + 'facturar-movil.png', fullPage: true });
  ok(await total(m) === '$600.00', 'también funciona en el celular');
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'en el celular no se sale de la pantalla');

  console.log(errores.length ? 'ERRORES DE CONSOLA:\n' + errores.join('\n') : '✓ sin errores en la consola del navegador');
  await browser.close();
  if (errores.length) process.exit(1);
})().catch((e) => { console.error(e.message); process.exit(1); });
