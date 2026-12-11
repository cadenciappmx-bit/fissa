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

  // ── Facturar: un concepto general se precisa en palabras ──
  await p.getByRole('link', { name: 'Facturar', exact: true }).last().click();
  await p.waitForURL(B + '/app/facturar');
  await p.getByRole('button', { name: /\+ Medicina de patente/ }).click();
  const medicina = p.getByRole('group', { name: '¿Qué medicina es?' });
  ok(await medicina.isVisible(), 'pregunta «¿Qué medicina es?»');
  ok(await medicina.getByRole('button', { name: /Clotrimazol/ }).isVisible(), 'ofrece medicinas comunes');
  ok(!(await p.getByText(/clave del SAT/i).isVisible()), 'no se habla de claves del SAT');
  await medicina.getByLabel(/Escribe qué es/).fill('ketoconazol');
  await medicina.getByRole('button', { name: /Ketoconazol/ }).waitFor();
  ok(await medicina.getByText('Así lo registra el SAT: Ketoconazol').isVisible(), 'encuentra una medicina que no estaba en la lista');
  await p.screenshot({ path: out + 'facturar-que-medicina.png' });
  await medicina.getByRole('button', { name: /Ketoconazol/ }).click();
  await medicina.waitFor({ state: 'detached' });
  const renglon = p.locator('li', { has: p.getByLabel('Descripción de Ketoconazol', { exact: true }) });
  ok(await renglon.getByText('IVA 0%').isVisible(), 'queda como Ketoconazol con IVA 0%');
  ok(await p.getByRole('button', { name: /^\+ Ketoconazol/ }).isVisible(), 'y ya sale como botón para la próxima');

  // ── Facturar: producto nuevo por su nombre ──
  await p.getByRole('button', { name: '+ Otro producto' }).click();
  const nuevo = p.getByRole('group', { name: 'Producto nuevo' });
  await nuevo.getByLabel('Nombre del producto').fill('avena');
  await nuevo.getByText('¿Cuál se parece más?').waitFor();
  ok(await nuevo.getByRole('radio', { name: /Alimento sin preparar/ }).getAttribute('aria-checked') === 'true', 'la avena se propone como alimento (0%)');
  await nuevo.getByLabel('Nombre del producto').fill('Tobillera');
  await nuevo.getByRole('radio', { name: /tobillo/i }).first().waitFor();
  await p.waitForFunction(() => document.querySelector('[aria-label="Tipo de producto"] [aria-checked="true"]')?.textContent?.includes('Otro producto'));
  ok(await nuevo.getByRole('radio', { name: /tobillo/i }).first().getAttribute('aria-checked') === 'true', 'propone cómo lo registra el SAT');
  ok(await nuevo.getByRole('radio', { name: /^Medicina/ }).isDisabled(), 'una tobillera no puede ir al 0%');
  await nuevo.getByLabel('Precio del producto nuevo').fill('350');
  await p.screenshot({ path: out + 'facturar-producto-nuevo.png' });
  await nuevo.getByRole('button', { name: 'Agregar' }).click();
  await nuevo.waitFor({ state: 'detached' });
  const tobillera = p.locator('li', { has: p.getByLabel('Descripción de Tobillera', { exact: true }) });
  ok(await tobillera.getByText('IVA 16%').isVisible(), 'la tobillera entra a la factura con IVA 16%');

  await p.getByLabel('Buscar paciente').fill('Cecilia');
  await p.getByRole('button', { name: /Cecilia/i }).first().click();
  await p.getByRole('radio', { name: 'Efectivo' }).click();
  ok(await total(p) === '$1,130.00', 'consulta + medicina + tobillera: $1,130.00');
  await boton(p).click();
  await p.waitForURL(/\?nueva=1$/);
  ok(await p.getByText('¡Factura timbrada!').isVisible(), 'se timbra sin haber tocado una clave');

  // ── Catálogo ──
  await p.goto(B + '/app/catalogo');
  const tarjeta = p.locator('section[id]', { has: p.locator('input[value="Tobillera"]') });
  ok(await tarjeta.getByText('Así lo registra el SAT:').isVisible(), 'el catálogo dice en palabras cómo lo registra el SAT');
  ok(await p.getByRole('button', { name: 'Agregar un producto' }).isVisible(), 'el catálogo permite agregar productos');
  await p.getByRole('button', { name: 'Agregar un producto' }).click();
  ok(await p.getByRole('group', { name: 'Producto nuevo' }).isVisible(), 'con el mismo asistente');
  await p.getByRole('button', { name: 'Cancelar' }).click();

  // ── Recepción: tablero sin montos ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  ok(!(await r.getByText(/^Facturado en /).isVisible()) && (await r.getByText(/^Facturas en /).isVisible()), 'recepción ve su tablero sin los totales de dinero');

  // ── Celular ──
  const m = await nueva({ ...devices['iPhone 13'] });
  await entrar(m, 'demo@fissa.local');
  await m.screenshot({ path: out + 'inicio-movil.png', fullPage: true });
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'el tablero cabe en el celular');
  await m.goto(B + '/app/facturar');
  await m.getByRole('button', { name: '+ Otro producto' }).click();
  await m.getByLabel('Nombre del producto').fill('plantillas');
  await m.getByText('¿Cuál se parece más?').waitFor();
  await m.screenshot({ path: out + 'producto-nuevo-movil.png', fullPage: true });
  ok(await m.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'agregar producto cabe en el celular');

  if (errores.length) throw new Error('ERRORES DE CONSOLA:\n' + errores.join('\n'));
  console.log('✓ sin errores en la consola del navegador');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
