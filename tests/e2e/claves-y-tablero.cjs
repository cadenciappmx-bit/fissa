/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta: productos sin saberse claves del SAT y el tablero de Inicio.
// Requiere la app corriendo y los datos de npm run db:sembrar (cuenta demo lista para facturar).
//   node tests/e2e/claves-y-tablero.cjs
const { chromium, devices } = require('playwright');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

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
  const total = (p) => p.getByTestId('total').innerText();
  const boton = (p) => p.getByRole('complementary', { name: 'Vista previa' }).locator('button[type=submit]');

  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');

  // ── Inicio: tablero ──
  ok(await p.getByText(/^Facturado en /).isVisible(), 'el inicio muestra lo facturado del mes');
  ok(await p.getByText('IVA que cobraste').isVisible() && (await p.getByText('Por cobrar').isVisible()), 'IVA cobrado y por cobrar');
  ok(await p.getByText('Lo que has facturado, últimos 6 meses').isVisible(), 'gráfica de los últimos meses');
  ok(!(await p.getByText('Tu catálogo').isVisible()), 'el catálogo ya no ocupa el inicio');
  await p.getByText('Ver como tabla').click();
  ok((await p.locator('figure table tbody tr').count()) === 6, 'la gráfica también se ve como tabla');
  await p.getByText('Ver como tabla').click();
  await p.locator('figure [tabindex="0"]').last().focus();
  ok(await p.locator('figure [role=tooltip]').last().isVisible(), 'cada mes muestra su cifra con el teclado');
  await p.locator('figure [tabindex="0"]').last().blur();
  ok(await p.getByRole('heading', { name: 'Pendientes' }).isVisible() && (await p.getByText('Últimas facturas').isVisible()), 'pendientes y últimas facturas');
  await p.screenshot({ path: out + 'inicio.png', fullPage: true });

  // ── Producto escrito por su nombre: preguntas del empaque, sin claves del SAT ──
  await p.goto(B + '/app/productos');
  await p.getByPlaceholder('Nombre del producto o código de barras').fill('Clotrimazol crema 1%');
  await p.getByRole('button', { name: 'Identificar' }).click();
  await p.waitForURL(/\/app\/productos\/\w+/);
  for (let i = 0; i < 8; i++) {
    const f = p.locator('form:has(input[name=articuloId]):has(button[name=valor])');
    if (!(await f.count())) break;
    const opciones = await f.locator('button[name=valor]').allInnerTexts();
    const k = Math.max(0, opciones.findIndex((t) => /Medicina|Clotrimazol|Sí lo trae|Pieza|Tubo/.test(t)));
    if (i === 0) ok(!(await p.getByText(/\b\d{8}\b/).count()), 'la pregunta no muestra claves del SAT');
    if (await f.locator('input[name=precio]').count()) await f.locator('input[name=precio]').fill('95');
    await f.locator('button[name=valor]').nth(k).click();
    await p.waitForTimeout(800);
  }
  ok(await p.getByText('Listo para facturar').isVisible(), 'el clotrimazol queda listo para facturar');
  await p.screenshot({ path: out + 'producto-escrito.png', fullPage: true });
  const precio = p.locator('form:has(input[name=presentacion]) input[name=precio]');
  if (!(await precio.inputValue())) {
    await precio.fill('95');
    await p.locator('form:has(input[name=presentacion])').getByRole('button', { name: 'Guardar' }).click();
    await p.waitForTimeout(600);
  }

  await p.goto(B + '/app/facturar');
  await p.getByRole('button', { name: /\+ Clotrimazol/ }).click();
  const renglon = p.locator('li', { has: p.getByLabel('Descripción de Clotrimazol crema 1%', { exact: true }) });
  ok(await renglon.getByText('IVA 0%').isVisible(), 'la medicina vendida aparte va al 0%');
  await p.getByLabel('Buscar paciente').fill('Cecilia');
  await p.getByRole('button', { name: /Cecilia/i }).first().click();
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  ok(await total(p) === '$695.00', 'consulta + medicina: $695.00');
  ok(await p.getByText(/Para que tu paciente deduzca/).isVisible(), 'el aviso de deducibilidad va aparte de los errores de emisión');
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('¡Factura timbrada!').isVisible(), 'se timbra sin haber tocado una clave');

  // ── Catálogo ──
  await p.goto(B + '/app/catalogo');
  ok(await p.locator('input[value="Clotrimazol crema 1%"]').isVisible(), 'el producto aparece en su catálogo');
  await p.getByText('Por qué se clasificó así').first().click();
  await p.getByRole('button', { name: 'Agregar variante con otro precio' }).first().click();
  ok(await p.getByLabel('Nombre de la variante').isVisible(), 'permite variantes con su propio precio');

  // ── Recepción: tablero sin montos ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  ok(!(await r.getByText(/^Facturado en /).isVisible()) && (await r.getByText(/^Facturas en /).isVisible()), 'recepción ve su tablero sin los totales de dinero');

  // ── Celular ──
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'demo@fissa.local');
  await m.screenshot({ path: out + 'inicio-movil.png', fullPage: true });
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'el tablero cabe en el celular');
  await m.goto(B + '/app/productos');
  await m.screenshot({ path: out + 'productos-movil.png', fullPage: true });
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'productos cabe en el celular');

  if (errores.length) throw new Error('ERRORES DE CONSOLA:\n' + errores.join('\n'));
  console.log('✓ sin errores en la consola del navegador');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
