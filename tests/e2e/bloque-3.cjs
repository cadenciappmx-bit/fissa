/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 3 (alta en tres pasos) con un navegador real.
// Requiere la app corriendo y los datos de npm run db:sembrar.
//   node tests/e2e/bloque-3.cjs
const { chromium } = require('playwright');
const path = require('path');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const sellos = (n) => path.join(__dirname, '..', 'fixtures', 'sellos', n);
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errores.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    p.on('dialog', (d) => d.accept());
    return p;
  };

  // Registro → paso 1
  const p = await nueva({ deviceScaleFactor: 2 });
  await p.goto(B + '/registro?profesion=podologia');
  await p.fill('input[name=nombre]', 'Carlos Podólogo');
  await p.fill('input[name=email]', `carlos${Date.now()}@ejemplo.mx`);
  await p.fill('input[name=contrasena]', 'contrasena-segura');
  await p.check('input[name=acepto]');
  await p.click('button[type=submit]');
  await p.waitForURL(B + '/app/alta/profesion');
  ok(true, 'al registrarse entra al paso 1 del alta');

  // Paso 1: profesión, título y servicios propuestos (sin productos)
  ok(await p.getByLabel('Precio de Consulta podológica').isVisible(), 'propone los servicios de podología');
  ok((await p.getByLabel(/Precio de Crema/).count()) === 0, 'los productos no se agregan solos');
  await p.selectOption('select[name=titulo]', 'OTRO');
  await p.getByRole('button', { name: 'Guardar profesión' }).click();
  await p.getByText(/no se borró nada/).waitFor();
  ok(true, 'guarda el título sin borrar nada');
  await p.click('text=Guardar y seguir');
  await p.getByText('Pon el precio de al menos uno de tus servicios').waitFor();
  ok(true, 'paso 1 exige precio de al menos un servicio');
  await p.getByLabel('Precio de Consulta podológica').fill('0');
  await p.click('text=Guardar y seguir');
  await p.getByText(/Revisa los campos marcados/).waitFor();
  ok(true, 'un precio de cero no se acepta');
  await p.getByLabel('Precio de Consulta podológica').fill('600');
  const curacion = p.locator('li', { has: p.locator('input[value="Curación de pie diabético"]') });
  await curacion.getByLabel('Lo ofrezco').uncheck();
  await p.click('text=Guardar y seguir');
  await p.getByText('Dinos si vendes productos.').waitFor();
  ok(true, 'pregunta si vende productos');
  await p.check('input[name=vendeProductos][value=si]');
  ok(await p.getByText(/podrás traerlos de tus compras/).isVisible(), 'si vende productos, le explica que los trae de sus compras');
  ok(await p.getByText('¿El servicio corresponde a la atención ordinaria descrita en tu perfil?').first().isVisible(), 'pregunta una vez por servicio, sin claves del SAT');
  ok((await p.getByText(/85121703|E48/).count()) === 0, 'no muestra claves del SAT');
  await p.screenshot({ path: out + 'alta-1.png', fullPage: true });
  const antes = await p.getByRole('button', { name: 'Sí, es mi atención ordinaria' }).count();
  await p.getByRole('button', { name: 'Sí, es mi atención ordinaria' }).first().click();
  await p.waitForFunction((n) => [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Sí, es mi atención ordinaria').length === n - 1, antes);
  ok(true, 'la respuesta se guarda una vez y esa pregunta ya no aparece');
  await p.check('input[name=vendeProductos][value=si]');
  await p.getByLabel('Precio de Consulta podológica').fill('600');
  await p.click('text=Guardar y seguir');
  await p.waitForURL(B + '/app/alta/consultorios');
  ok(true, 'paso 1 guardado, pasa a consultorios');

  // Paso 2: consultorio fronterizo
  await p.fill('input[name=nombre]', 'Consultorio Tijuana');
  await p.fill('input[name=codigoPostal]', '22000');
  await p.getByText('Tijuana, Baja California').waitFor();
  ok(true, 'el CP 22000 se detecta como Tijuana, Baja California');
  ok(await p.getByText('Este consultorio está en la región fronteriza norte').isVisible(), 'pregunta por el aviso fronterizo');
  await p.click('text=Guardar consultorio');
  await p.getByText('Dinos si ya presentaste el aviso').waitFor();
  ok(await p.locator('input[name=nombre]').inputValue() === 'Consultorio Tijuana', 'exige responder el aviso y conserva lo escrito');
  await p.check('input[name=aviso][value=si]');
  await p.fill('input[name=acuse]', 'ACUSE-PRUEBA-1');
  await p.screenshot({ path: out + 'alta-2-frontera.png', fullPage: true });
  await p.click('text=Guardar consultorio');
  await p.getByText('Con aviso y acuse: lo que va al 16% aquí se factura al 8%.').waitFor();
  ok(true, 'consultorio fronterizo con aviso: factura al 8%');

  // CP inexistente
  await p.click('text=+ Agregar consultorio');
  await p.fill('input[name=codigoPostal]', '00000');
  await p.getByText('Este código postal no está en el catálogo del SAT.').waitFor();
  ok(await p.locator('button:has-text("Guardar consultorio")').isDisabled(), 'un CP inexistente no deja guardar');

  // Serie repetida
  await p.fill('input[name=nombre]', 'Consultorio Culiacán');
  await p.fill('input[name=codigoPostal]', '80000');
  await p.getByText('Sinaloa').first().waitFor();
  ok(!(await p.getByText('Este consultorio está en').isVisible()), 'el CP 80000 no es fronterizo');
  await p.fill('input[name=serie]', 'A');
  await p.click('text=Guardar consultorio');
  await p.getByText('La serie A ya la usa «Consultorio Tijuana»').waitFor();
  ok(true, 'no permite repetir serie');
  await p.fill('input[name=serie]', 'B');
  await p.click('text=Guardar consultorio');
  await p.getByText('Serie B · siguiente folio 1').waitFor();
  ok(true, 'segundo consultorio guardado con serie B');
  await p.click('button:has-text("Seguir")');
  await p.waitForURL(B + '/app/alta/datos-fiscales');

  // Paso 3: errores y éxito
  const llenar = async (rfc, cer, key, pass) => {
    await p.fill('input[name=rfc]', rfc);
    await p.fill('input[name=cpFiscal]', '22000');
    await p.fill('input[name=razonSocial]', 'Carlos Podólogo de Prueba');
    await p.check('input[name=regimenFiscal][value="612"]');
    await p.setInputFiles('input[name=cer]', sellos(cer));
    await p.setInputFiles('input[name=key]', sellos(key));
    await p.fill('input[name=contrasena]', pass);
    await p.click('text=Guardar y terminar');
  };
  await llenar('CACX7605101P9', 'csd.cer', 'csd.key', '12345678a');
  await p.getByText('el último carácter no coincide').waitFor();
  ok(true, 'RFC mal escrito: error claro');
  await llenar('CACX7605101P8', 'csd.cer', 'csd.key', 'otra');
  await p.getByText('La contraseña de la llave privada no es correcta.').waitFor();
  ok(true, 'contraseña incorrecta: error en el campo');
  await llenar('CACX7605101P8', 'efirma.cer', 'efirma.key', '12345678a');
  await p.getByText('Subiste tu e.firma (FIEL)').waitFor();
  ok(true, 'e.firma subida por error: lo explica');
  await llenar('CACX7605101P8', 'otro.cer', 'otro.key', '12345678a');
  await p.getByText('Este sello es del RFC EKU9003173C9').waitFor();
  ok(true, 'sello de otro RFC: lo detecta');
  await llenar('CACX7605101P8', 'csd.cer', 'csd.key', '12345678a');
  await p.waitForURL(B + '/app?alta=lista');
  ok(await p.getByText('Tu cuenta está lista para facturar').isVisible(), 'alta terminada');
  ok(!(await p.getByText('Antes de tu primera factura').isVisible()), 'ya no muestra la lista de pasos');
  ok(await p.getByText('Aún no has facturado').isVisible(), 'el inicio invita a su primera factura');
  await p.goto(B + '/app/catalogo');
  ok(await p.locator('main input[name=precio][value="600"]').first().isVisible(), 'el catálogo guarda el precio');
  const quitado = p.locator('li', { has: p.locator('input[value="Curación de pie diabético"]') });
  ok(!(await quitado.locator('input[name=activo]').isChecked()), 'el servicio quitado queda como no ofrecido');
  ok(await p.getByText(/Listo para facturar · IVA 16%/).first().isVisible(), 'la consulta confirmada queda lista con su IVA');

  // Revisitar: se conserva todo
  await p.goto(B + '/app/alta/datos-fiscales');
  ok(await p.getByText('Sello vigente hasta').isVisible(), 'muestra la vigencia del sello');
  ok(await p.locator('input[name=razonSocial]').inputValue() === 'CARLOS PODÓLOGO DE PRUEBA', 'guarda el nombre en mayúsculas');
  await p.goto(B + '/app/alta/profesion');
  ok(await p.getByLabel('Precio de Consulta podológica').inputValue() === '600', 'conserva el precio');
  await p.screenshot({ path: out + 'alta-3.png' });

  // Recepción no entra al alta
  const r = await nueva();
  await r.goto(B + '/entrar');
  await r.fill('input[name=email]', 'recepcion@fissa.local');
  await r.fill('input[name=contrasena]', 'fissa1234');
  await r.click('button[type=submit]');
  await r.waitForURL(B + '/app');
  ok(!(await r.getByRole('link', { name: 'Editar catálogo' }).isVisible()), 'recepción no ve el botón para editar el catálogo');
  await r.goto(B + '/app/alta/consultorios');
  ok(r.url().includes('/app?sin-permiso=1'), 'recepción no entra al alta');

  console.log(errores.length ? 'ERRORES DE CONSOLA:\n' + errores.join('\n') : '✓ sin errores en la consola del navegador');
  await browser.close();
  if (errores.length) process.exit(1);
})().catch((e) => { console.error(e.message); process.exit(1); });
