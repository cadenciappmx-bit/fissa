/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta del bloque 4 (pacientes y link) con un navegador real.
// Requiere la app corriendo y los datos de npm run db:sembrar.
//   node tests/e2e/bloque-4.cjs
const { chromium, devices } = require('playwright');
const path = require('path');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const constancia = (n) => path.join(__dirname, '..', 'fixtures', 'constancias', n);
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
  const sufijo = String(Date.now()).slice(-5);

  // ── El profesional crea un paciente con link ──
  const p = await nueva({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await entrar(p, 'demo@fissa.local');
  await p.getByRole('link', { name: 'Pacientes' }).click();
  await p.waitForURL(B + '/app/pacientes');
  ok(true, 'la sección Pacientes ya está en el menú');
  await p.click('text=Nuevo paciente');
  await p.waitForURL(B + '/app/pacientes/nuevo');
  await p.click('text=Crear link');
  await p.getByText('Escribe el nombre.').waitFor();
  ok(true, 'pedir datos por link exige el nombre');
  await p.fill('input[name=nombre]', `Lucía ${sufijo}`);
  await p.fill('input[name=telefono]', '55 1234 5678');
  await p.click('text=Crear link');
  await p.waitForURL(/\/app\/pacientes\/[^/]+\?link=nuevo$/);
  const pacienteUrl = p.url().split('?')[0];
  await p.getByText('Link listo').waitFor();
  const link = await p.getByLabel('Link para el paciente').inputValue();
  ok(/\/datos\/[A-Za-z0-9_-]{43}$/.test(link), 'el link lleva un token largo (256 bits)');
  const wa = await p.getByRole('link', { name: 'Compartir por WhatsApp' }).getAttribute('href');
  ok(wa.startsWith('https://wa.me/525512345678?text=') && decodeURIComponent(wa).includes(link), 'WhatsApp se abre con su número y el link');
  ok(await p.locator('figure svg').count() === 1, 'muestra el código QR');
  await p.screenshot({ path: out + 'pacientes-link.png' });

  // ── El paciente abre el link en su celular y sube su constancia ──
  const c = await nueva({ ...devices['iPhone 13'] });
  await c.goto(link);
  ok(await c.getByText('te pide tus datos fiscales').isVisible(), 'el paciente ve quién le pide sus datos');
  ok(await c.getByText('Aviso de privacidad.').isVisible(), 'el link muestra el aviso de privacidad corto');
  const robots = await c.locator('meta[name=robots]').getAttribute('content');
  ok(robots.includes('noindex'), 'la página del link no se indexa');
  await c.setInputFiles('input[name=constancia]', constancia('fisica.pdf'));
  await c.click('text=Leer mi constancia');
  await c.getByText('Revisa tus datos').waitFor();
  ok(await c.locator('input[name=rfc]').inputValue() === 'CACX7605101P8', 'lee el RFC de la constancia');
  ok(await c.locator('input[name=nombre]').inputValue() === 'XOCHILT CASAS CHAVEZ', 'lee el nombre completo');
  ok(await c.locator('input[name=codigoPostal]').inputValue() === '06300', 'lee el código postal');
  const regimenes = await c.locator('select[name=regimenFiscal] option').allTextContents();
  ok(regimenes.length === 2 && regimenes[1].includes('(605)'), 'solo ofrece el régimen vigente de su constancia');
  ok(await c.locator('input[name=usoCfdi][value=D01]').isChecked(), 'propone deducir la consulta (D01)');
  await c.screenshot({ path: out + 'pacientes-constancia.png', fullPage: true });
  await c.click('text=Confirmar mis datos');
  await c.getByText('¡Listo, gracias!').waitFor();
  ok(true, 'el paciente confirma sus datos');
  await c.reload();
  ok(await c.getByText('Ya recibimos tus datos').isVisible(), 'el link sirve una sola vez');

  // ── Los datos llegan al profesional ──
  await p.goto(pacienteUrl);
  ok(await p.getByRole('heading', { name: 'XOCHILT CASAS CHAVEZ' }).isVisible(), 'el nombre se cambia por el de la constancia');
  ok(await p.getByText('Listo para facturar').first().isVisible(), 'queda listo para facturar');
  ok(await p.getByText('leídos de su constancia').isVisible(), 'dice que los confirmó el paciente desde su constancia');
  ok(await p.locator('input[name=telefono]').inputValue() === '5512345678', 'conserva el celular que puso el profesional');

  // ── Link para actualizar: PDF equivocado y captura a mano ──
  await p.click('text=Pedirle que actualice sus datos');
  await p.getByLabel('Link para el paciente').waitFor();
  const link2 = await p.getByLabel('Link para el paciente').inputValue();
  ok(link2 !== link, 'el link nuevo es distinto');
  await c.goto(link2);
  await c.setInputFiles('input[name=constancia]', constancia('otro.pdf'));
  await c.click('text=Leer mi constancia');
  await c.getByText('no parece una constancia').waitFor();
  ok(await c.getByRole('heading', { name: 'Escribe tus datos' }).isVisible(), 'si el PDF no es constancia, puede escribir sus datos');
  await c.fill('input[name=rfc]', 'cacx7605101p8');
  await c.fill('input[name=nombre]', 'Xochilt Casas Chavez');
  await c.fill('input[name=codigoPostal]', '06300');
  await c.selectOption('select[name=regimenFiscal]', '626');
  ok(await c.locator('input[name=usoCfdi][value=D01]').count() === 0, 'en RESICO no ofrece deducir (D01)');
  ok(await c.getByText('En el RESICO no se aplican deducciones personales').isVisible(), 'explica por qué en RESICO');
  ok(await c.locator('input[name=usoCfdi][value=G03]').isChecked(), 'propone gastos en general en RESICO');
  await c.fill('input[name=codigoPostal]', '00000');
  await c.click('text=Confirmar mis datos');
  await c.getByText('no está en el catálogo del SAT').waitFor();
  ok(await c.locator('input[name=nombre]').inputValue() === 'Xochilt Casas Chavez', 'con un error conserva lo escrito');
  await c.fill('input[name=codigoPostal]', '06300');
  await c.click('text=Confirmar mis datos');
  await c.getByText('¡Listo, gracias!').waitFor({ timeout: 8000 }).catch(async (e) => {
    await c.screenshot({ path: out + 'falla.png', fullPage: true });
    console.log(await c.locator('main').innerText());
    throw e;
  });
  ok(true, 'confirma sus datos escritos a mano');
  await p.reload();
  ok(await p.locator('select[name=regimenFiscal]').inputValue() === '626', 'el profesional ve el régimen actualizado');
  ok(!(await p.getByText('leídos de su constancia').isVisible()), 'ya no dice que vinieron de la constancia');

  // ── Cancelar un link y links que no existen ──
  await p.click('text=Pedirle que actualice sus datos');
  await p.getByLabel('Link para el paciente').waitFor();
  const link3 = await p.getByLabel('Link para el paciente').inputValue();
  await p.click('text=Cancelar link');
  await p.getByText('Pedirle que actualice sus datos').waitFor();
  await c.goto(link3);
  ok(await c.getByText('Este link ya venció').isVisible(), 'un link cancelado ya no abre');
  await c.goto(link3.slice(0, -1) + (link3.endsWith('A') ? 'B' : 'A'));
  ok(await c.getByText('Este link no existe').isVisible(), 'un token alterado no abre nada');

  // ── Captura del profesional ──
  await p.goto(B + '/app/pacientes/nuevo');
  await p.check('input[name=modo] >> nth=1');
  await p.fill('input[name=rfc]', 'CACX7605101P8');
  await p.fill('input[name=nombre]', 'Otra persona');
  await p.fill('input[name=codigoPostal]', '06300');
  await p.selectOption('select[name=regimenFiscal]', '605');
  ok(await p.locator('select[name=usoCfdi]').inputValue() === 'D01', 'al elegir régimen propone el uso');
  ok(await p.locator('select[name=regimenFiscal] option[value="601"]').count() === 0, 'con RFC de persona no ofrece regímenes de empresa');
  await p.click('text=Guardar paciente');
  await p.getByText('con este RFC').waitFor();
  ok(true, 'no deja repetir el RFC de otro paciente');
  await p.fill('input[name=rfc]', 'LOPM850312AB2');
  await p.click('text=Guardar paciente');
  await p.waitForURL(/\?guardado=1$/);
  const capturadoUrl = p.url().split('?')[0];
  ok(await p.getByRole('heading', { name: 'OTRA PERSONA' }).isVisible(), 'guarda al paciente capturado por el profesional');
  await p.screenshot({ path: out + 'pacientes-ficha.png', fullPage: true });

  // ── El paciente le mandó su constancia al profesional: se sube desde el panel ──
  await p.goto(B + '/app/pacientes/nuevo?modo=captura');
  ok(await p.locator('input[name=modo] >> nth=1').isChecked(), 'el acceso rápido abre directo «Capturar yo sus datos»');
  const lector = p.getByLabel('Constancia de situación fiscal del paciente (PDF)');
  await lector.setInputFiles(constancia('otro.pdf'));
  await p.getByText('no parece una constancia de situación fiscal').waitFor();
  ok(true, 'un PDF que no es constancia se explica sin llenar nada');
  await lector.setInputFiles(constancia('moral.pdf'));
  await p.getByText(/Leímos moral\.pdf/).waitFor();
  ok(await p.locator('input[name=rfc]').inputValue() === 'EKU9003173C9', 'al elegir el PDF se lee solo y llena el RFC');
  ok(await p.locator('input[name=nombre]').inputValue() === 'ESCUELA KEMPER URGATE', 'y el nombre de su constancia');
  ok(await p.locator('input[name=codigoPostal]').inputValue() !== '', 'y su código postal');
  ok(await p.locator('select[name=regimenFiscal]').inputValue() === '601', 'con un solo régimen en la constancia, lo deja elegido');
  await p.screenshot({ path: out + 'pacientes-constancia-panel.png', fullPage: true });
  await p.click('text=Guardar paciente');
  await p.getByText('Ya tienes a ESCUELA KEMPER URGATE con este RFC').waitFor();
  ok(true, 'si ese paciente ya existe, lo dice en lugar de duplicarlo');
  await p.goto(B + '/app/pacientes?q=kemper');
  await p.getByRole('link', { name: /ESCUELA KEMPER URGATE/ }).first().click();
  await p.waitForURL(/\/app\/pacientes\/[^/]+$/);
  await p.getByLabel('Constancia de situación fiscal del paciente (PDF)').setInputFiles(constancia('moral.pdf'));
  await p.getByText(/Leímos moral\.pdf/).waitFor();
  await p.click('text=Guardar cambios');
  await p.getByText('Datos guardados.').waitFor();
  await p.reload();
  ok(await p.getByText('Datos leídos de su constancia').isVisible(), 'en un paciente que ya existe actualiza sus datos y anota que vienen de su constancia');

  // ── Directorio y búsqueda ──
  await p.goto(B + '/app/pacientes?q=xochilt');
  ok(await p.getByRole('link', { name: /XOCHILT CASAS CHAVEZ/ }).first().isVisible(), 'busca por nombre');
  await p.goto(B + '/app/pacientes?q=lopm850312');
  ok(await p.getByRole('link', { name: /OTRA PERSONA/ }).isVisible(), 'busca por RFC');
  await p.goto(B + '/app/pacientes');
  await p.screenshot({ path: out + 'pacientes-lista.png' });

  // ── Recepción también maneja pacientes; otra cuenta no los ve ──
  const r = await nueva();
  await entrar(r, 'recepcion@fissa.local');
  await r.goto(capturadoUrl);
  ok(await r.getByRole('heading', { name: 'OTRA PERSONA' }).isVisible(), 'recepción ve la ficha del paciente');
  const ajena = await nueva();
  await ajena.goto(B + '/registro?profesion=psicologia');
  await ajena.fill('input[name=nombre]', 'Otra Cuenta');
  await ajena.fill('input[name=email]', `otra${Date.now()}@ejemplo.mx`);
  await ajena.fill('input[name=contrasena]', 'contrasena-segura');
  await ajena.check('input[name=acepto]');
  await ajena.click('button[type=submit]');
  await ajena.waitForURL(B + '/app/alta/profesion');
  const antes = errores.length;
  const resp = await ajena.goto(capturadoUrl);
  ok(resp.status() === 404, 'otra cuenta no puede abrir el paciente');
  errores.splice(antes, errores.length - antes, ...errores.slice(antes).filter((e) => !e.includes('status of 404'))); // el 404 es lo esperado

  // ── Borrar ──
  await p.goto(capturadoUrl);
  await p.click('text=Borrar paciente');
  await p.waitForURL(B + '/app/pacientes?borrado=1');
  ok(await p.getByText('Paciente borrado.').isVisible(), 'borra un paciente sin facturas');

  console.log(errores.length ? 'ERRORES DE CONSOLA:\n' + errores.join('\n') : '✓ sin errores en la consola del navegador');
  await browser.close();
  if (errores.length) process.exit(1);
})().catch((e) => { console.error(e.message); process.exit(1); });
