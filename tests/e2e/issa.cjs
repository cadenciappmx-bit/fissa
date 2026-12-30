/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta de Issa en el panel real (casos de 04-Pruebas.md del kit): burbuja en computadora,
// botón en la barra del celular, conversación que sobrevive a la navegación, cifras de la base con permisos,
// respuestas lentas, errores, «Nueva charla», movimiento reducido y cierre de sesión. Datos ficticios.
// Requiere la app corriendo y los datos de npm run db:sembrar.   node tests/e2e/issa.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const { boton, elegirConsultorio, vista } = require('./facturar-ui.cjs');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const DB = (process.env.DATABASE_URL ?? 'postgresql://fissa:fissa@localhost:5432/fissa').split('?')[0];
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const sql = (q) => execFileSync('psql', [DB, '-qAt', '-c', q], { encoding: 'utf8' }).trim();
const pesos = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);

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
  const issa = (p) => p.locator('fissa-issa');
  const burbuja = (p) => issa(p).locator('button.launch');
  const chat = (p) => issa(p).locator('dialog');
  const respuestas = (p) => issa(p).locator('.reply');
  const abierto = (p) => chat(p).evaluate((d) => d.open);
  const enFoco = (p) => p.evaluate(() => {
    const a = document.activeElement;
    return a?.tagName === 'FISSA-ISSA' ? 'issa:' + (a.shadowRoot.activeElement?.className ?? '') : a?.id || a?.textContent?.trim().slice(0, 20) || a?.tagName;
  });
  const preguntar = async (p, texto) => {
    const antes = await respuestas(p).count();
    await issa(p).locator('input').fill(texto);
    await issa(p).locator('input').press('Enter');
    await respuestas(p).nth(antes).waitFor();
    return respuestas(p).nth(antes);
  };
  // Hace lenta (o rompe) la siguiente llamada al servicio de Issa: una acción de servidor (POST con next-action).
  const intervenir = async (p, modo) => {
    let hecho = false;
    await p.route('**/*', async (route) => {
      const r = route.request();
      if (hecho || r.method() !== 'POST' || !r.headers()['next-action']) return route.continue();
      hecho = true;
      if (modo === 'error') return route.abort('connectionreset');
      await new Promise((res) => setTimeout(res, 1600));
      return route.continue().catch(() => {});
    });
  };
  const cruza = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  try {
    // ── Una factura de prueba para tener cifras reales (simulador) ──
    const p = await nueva();
    await entrar(p, 'demo@fissa.local');
    await p.goto(B + '/app/facturar');
    await elegirConsultorio(p);
    await p.getByRole('button', { name: /Cecilia/i }).first().click();
    await p.getByRole('radio', { name: 'Tarjeta de débito' }).click();
    await vista(p).getByRole('button', { name: 'Revisar factura' }).waitFor();
    await boton(p).click();
    await p.waitForURL(/\/app\/facturas\/[^/?]+\?nueva=1$/);
    await p.getByRole('heading', { name: 'Factura timbrada' }).waitFor();

    // ── Computadora: burbuja abajo a la derecha, una sola instancia ──
    await p.goto(B + '/app/facturas');
    await burbuja(p).waitFor();
    ok((await issa(p).count()) === 1, 'hay una sola Issa en el panel');
    const b = await burbuja(p).boundingBox();
    ok(Math.round(b.width) === 66 && Math.abs(1440 - (b.x + b.width) - 24) <= 1 && Math.abs(900 - (b.y + b.height) - 24) <= 1, 'la burbuja de 66 px queda a 24 px de la orilla derecha e inferior');
    ok(!(await p.locator('#issa-disparador').isVisible()), 'en computadora no se ve el botón de la barra del celular');
    // Nada importante debajo de la burbuja: filas, menús de fila e importes
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const tapados = [];
    for (const el of await p.locator('main tr, main [role=row], main button, main a, main .cifra').all()) if ((await el.isVisible()) && cruza(await el.boundingBox(), b)) tapados.push(await el.innerText());
    ok(tapados.length === 0, 'al final de la lista la burbuja no tapa filas, botones ni importes');
    await p.evaluate(() => window.scrollTo(0, 0));

    // ── Ayuda al pasar el cursor o llegar con el teclado ──
    const opacidadAyuda = () => burbuja(p).evaluate((el) => getComputedStyle(el, '::after').opacity);
    await burbuja(p).hover();
    await p.waitForTimeout(400);
    ok((await opacidadAyuda()) === '1', 'al pasar el cursor aparece «Pregúntale a Issa»');
    await p.mouse.move(10, 10);
    await p.waitForTimeout(400);
    ok((await opacidadAyuda()) === '0', 'y se esconde al quitarlo');
    await p.locator('main').click({ position: { x: 5, y: 5 } });
    let llego = false;
    for (let i = 0; i < 80 && !llego; i++) {
      await p.keyboard.press('Tab');
      llego = (await enFoco(p)) === 'issa:launch';
    }
    ok(llego, 'con el tabulador se llega a la burbuja');
    await p.waitForTimeout(400);
    ok((await opacidadAyuda()) === '1', 'y con el foco del teclado también aparece la ayuda');

    // ── Abrir encima de la burbuja, sugerencias de la pantalla ──
    await p.keyboard.press('Enter');
    await p.waitForTimeout(400);
    ok(await abierto(p), 'Enter abre el chat');
    const c = await chat(p).boundingBox();
    ok(c.y + c.height <= b.y && c.x + c.width <= 1440 - 23, 'el chat se abre encima de la burbuja');
    ok(c.width <= 400 && c.height <= 606, 'mide como máximo 400 × 606 px');
    ok((await burbuja(p).getAttribute('aria-expanded')) === 'true', 'la burbuja anuncia que el chat está abierto');
    const sugerencias = await issa(p).locator('.option').allInnerTexts();
    ok(sugerencias[0] === '¿Cuánto facturé este mes?' && sugerencias.includes('¿Cómo cancelo o corrijo una factura?'), 'en Mis facturas sugiere preguntas de facturas');
    ok((await issa(p).locator('.welcome p').innerText()) === 'Soy Issa, tu asistente en Fissa.', 'la bienvenida no presume IA');
    await p.screenshot({ path: out + 'issa-escritorio-abierto.png' });

    // ── Consulta con cifras reales: tres puntos mientras espera, luego el total de la base ──
    await intervenir(p, 'lento');
    await issa(p).locator('.option').first().click();
    await p.waitForTimeout(300);
    ok((await issa(p).locator('.state').innerText()) === 'Revisando…' && (await issa(p).locator('.wait').isVisible()), 'mientras consulta, Issa piensa y lo dice');
    ok(await issa(p).locator('.send').isDisabled(), 'y no deja mandar otra pregunta encima');
    await respuestas(p).first().waitFor();
    const total = Number(sql(`SELECT coalesce(sum(t),0) FROM (SELECT total t FROM "Factura" f JOIN "Usuario" u ON u."profesionalId" = f."profesionalId" WHERE u.email='demo@fissa.local' AND f.estado='TIMBRADA' AND f.timbrada >= date_trunc('month', now() - interval '6 hours') + interval '6 hours' UNION ALL SELECT g.total FROM "FacturaGlobal" g JOIN "Usuario" u ON u."profesionalId" = g."profesionalId" WHERE u.email='demo@fissa.local' AND g.estado='TIMBRADA' AND g.timbrada >= date_trunc('month', now() - interval '6 hours') + interval '6 hours') x`));
    const r1 = await respuestas(p).first().innerText();
    ok(total > 0 && r1.includes(pesos(total) + ' MXN'), `el total del mes sale de la base (${pesos(total)})`);
    ok(/No cuenta las canceladas/.test(r1), 'y explica qué incluye');
    ok((await issa(p).locator('.state').innerText()) === 'Listo', 'el gesto de logro llega con el resultado ya confirmado');
    await p.screenshot({ path: out + 'issa-escritorio-respuesta.png' });

    // ── Minimizar con la X, la burbuja o Escape, y conservar la conversación ──
    await issa(p).locator('.close').click();
    ok(!(await abierto(p)) && (await enFoco(p)) === 'issa:launch', 'la X minimiza y el foco vuelve a la burbuja');
    await burbuja(p).click();
    ok((await respuestas(p).count()) === 1, 'al volver a abrir sigue la conversación');
    await burbuja(p).click();
    ok(!(await abierto(p)), 'la burbuja también minimiza');
    await burbuja(p).click();
    await p.keyboard.press('Escape');
    ok(!(await abierto(p)) && (await enFoco(p)) === 'issa:launch', 'Escape minimiza y devuelve el foco a la burbuja');

    // ── La conversación sobrevive a la navegación; las sugerencias cambian con la pantalla ──
    await issa(p).evaluate((el) => (el.dataset.marca = 'misma'));
    await p.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Mis gastos' }).click();
    await p.waitForURL(B + '/app/gastos');
    ok((await issa(p).getAttribute('data-marca')) === 'misma', 'al navegar en el panel es la misma Issa (no se vuelve a montar)');
    await burbuja(p).click();
    ok((await respuestas(p).count()) === 1, 'y la conversación sigue ahí');
    await issa(p).locator('.again').click();
    ok((await issa(p).locator('.option').first().innerText()) === '¿Por qué me conviene subir mis gastos?', 'en Mis gastos sugiere preguntas de gastos');
    await burbuja(p).click();
    await p.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Mis facturas' }).click();
    await p.waitForURL(B + '/app/facturas');
    await burbuja(p).click();
    await issa(p).locator('.reply .act').first().click();
    await p.waitForURL(/\/app\/facturas\?ver=timbradas&mes=\d{4}-\d{2}$/);
    ok(!(await abierto(p)), '«Ver facturas del mes» cierra el chat y abre la lista del mes');

    // ── Dato pendiente: aviso ámbar con texto y una acción de Fissa ──
    await burbuja(p).click();
    const falta = await preguntar(p, 'Me falta el RFC');
    ok((await falta.getAttribute('class')).includes('alert') && (await falta.innerText()).startsWith('Issa · Atención'), '«Me falta el RFC» responde con el aviso ámbar y texto');
    ok((await issa(p).locator('.state').innerText()) === 'Revisa este dato', 'Issa pone su gesto de aviso');
    ok((await falta.locator('.act').innerText()).includes('Abrir nueva factura'), 'y ofrece abrir la factura, donde se piden los datos');

    // ── Sin fundamento fiscal: lo dice y manda con el contador ──
    const fiscal = await preguntar(p, '¿Puedo deducir la colegiatura de mi hijo?');
    ok(/contador/.test(await fiscal.innerText()) && !/\$\d/.test(await fiscal.innerText()), 'si no tiene fundamento fiscal lo dice y manda con el contador, sin cifras');

    // ── Datos personales: se quitan antes de buscar ──
    const rfc = await preguntar(p, 'el paciente GOMA800101AB1 no trae sus datos');
    ok((await rfc.innerText()).includes('No hace falta escribir datos personales') && !(await rfc.innerText()).includes('GOMA800101AB1'), 'si escriben un RFC, Issa lo quita y lo avisa');

    // ── «Nueva charla» mientras responde: no aparece la respuesta vieja ──
    await intervenir(p, 'lento');
    await issa(p).locator('input').fill('¿Cómo cancelo una factura?');
    await issa(p).locator('input').press('Enter');
    await p.waitForTimeout(250);
    await issa(p).locator('.clear').click();
    await p.waitForTimeout(2200);
    ok((await respuestas(p).count()) === 0 && (await issa(p).locator('.welcome').isVisible()), '«Nueva charla» vacía la conversación y descarta la respuesta pendiente');

    // ── Si el servicio falla, un mensaje de recuperación ──
    await intervenir(p, 'error');
    const caida = await preguntar(p, '¿Cómo cancelo una factura?');
    ok((await caida.innerText()).includes('No pude obtener la respuesta. Intenta de nuevo en un momento.'), 'si falla el servicio, Issa lo dice sin inventar');
    await p.unroute('**/*');

    // ── Cambiar el tamaño con el chat abierto: misma conversación y un solo disparador ──
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(500);
    ok(await abierto(p), 'al pasar a celular el chat sigue abierto');
    ok((await respuestas(p).count()) === 1, 'con la misma conversación');
    ok(!(await burbuja(p).isVisible()) && (await p.locator('#issa-disparador').isVisible()), 'y solo hay un disparador a la vista (el de la barra)');
    await p.keyboard.press('Escape');
    ok(!(await abierto(p)) && (await enFoco(p)) === 'issa-disparador', 'Escape cierra la hoja y el foco vuelve al botón Issa');
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.waitForTimeout(300);
    ok((await burbuja(p).isVisible()) && !(await p.locator('#issa-disparador').isVisible()), 'de vuelta en computadora regresa la burbuja');

    // ── Celular: Issa en el 4.º lugar de la barra, mismo orden de lectura y teclado ──
    const m = await nueva({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await entrar(m, 'demo@fissa.local');
    const barra = m.getByRole('navigation', { name: 'Accesos' });
    const textos = (await barra.locator(':scope > *').allInnerTexts()).map((t) => t.trim());
    ok(JSON.stringify(textos) === JSON.stringify(['Inicio', 'Facturar', 'Facturas', 'Issa', 'Más']), `la barra es Inicio, Facturar, Facturas, Issa, Más (${textos.join(', ')})`);
    ok((await burbuja(m).isHidden()), 'en el celular no hay burbuja flotante');
    await barra.getByRole('link', { name: 'Facturas' }).focus();
    await m.keyboard.press('Tab');
    ok((await enFoco(m)) === 'issa-disparador', 'con el tabulador, después de Facturas sigue Issa');
    await m.keyboard.press('Tab');
    ok((await enFoco(m)) === 'Más', 'y después Más');
    // Un formulario a medias, con scroll
    await m.goto(B + '/app/pacientes/nuevo');
    const nombre = m.getByLabel(/nombre/i).first();
    await nombre.fill('Paciente de prueba');
    await m.evaluate(() => window.scrollTo(0, 120));
    const scroll = await m.evaluate(() => window.scrollY);
    await m.locator('#issa-disparador').tap();
    await m.waitForTimeout(500);
    ok(await abierto(m), 'al tocar Issa se abre la hoja');
    const hoja = await chat(m).boundingBox();
    ok(Math.abs(hoja.y + hoja.height - 844) <= 1 && hoja.width === 390, 'la hoja sale desde abajo y ocupa el ancho');
    ok(await chat(m).evaluate((d) => d.matches(':modal')), 'es modal (el resto queda detrás)');
    ok((await enFoco(m)) === 'issa:control close', 'al abrir no se levanta el teclado: el foco va a cerrar');
    ok((await m.locator('#issa-disparador').getAttribute('aria-expanded')) === 'true', 'el botón Issa anuncia que está abierto');
    ok((await issa(m).locator('.option').first().innerText()) === '¿Cómo pido los datos del paciente?', 'en Pacientes sugiere cómo pedir los datos');
    await m.screenshot({ path: out + 'issa-celular-abierto.png' });
    const r2 = await preguntar(m, '¿Por qué mi consulta sale sin IVA?');
    ok((await r2.innerText()).includes('De la guía de Fissa'), 'contesta desde la guía de Fissa');
    await m.screenshot({ path: out + 'issa-celular-respuesta.png' });
    await issa(m).locator('.close').tap();
    ok(!(await abierto(m)) && (await enFoco(m)) === 'issa-disparador', 'la X cierra y el foco vuelve al botón Issa');
    ok(m.url() === B + '/app/pacientes/nuevo' && (await nombre.inputValue()) === 'Paciente de prueba' && (await m.evaluate(() => window.scrollY)) === scroll, 'al cerrar se conservan la ruta, el formulario y el scroll');
    await m.locator('#issa-disparador').tap();
    ok((await respuestas(m).count()) === 1, 'y la conversación');
    // Tocar fuera cierra
    await m.mouse.click(195, 40);
    await m.waitForTimeout(300);
    ok(!(await abierto(m)), 'tocar fuera de la hoja la cierra');

    // ── Recepción: sin importes ──
    const r = await nueva();
    await entrar(r, 'recepcion@fissa.local');
    await burbuja(r).click();
    const deRecepcion = await issa(r).locator('.option').allInnerTexts();
    ok(!deRecepcion.some((t) => /Cuánto facturé/.test(t)) && deRecepcion.length === 3, 'a recepción no le sugiere preguntas de dinero');
    const sinDinero = await preguntar(r, '¿Cuánto facturé este mes?');
    ok(!/\$/.test(await sinDinero.innerText()) && /no puede ver importes/.test(await sinDinero.innerText()), 'y si pregunta, le explica que su usuario no ve importes');

    // ── Movimiento reducido: poses fijas y el chat funciona ──
    const q = await nueva({ reducedMotion: 'reduce' });
    await entrar(q, 'demo@fissa.local');
    await burbuja(q).click();
    ok((await chat(q).evaluate((d) => getComputedStyle(d).animationName)) === 'none', 'con movimiento reducido el chat aparece sin animación');
    const dibujo = () => issa(q).locator('canvas.hero').evaluate((cv) => cv.toDataURL().length);
    const d1 = await dibujo();
    await q.waitForTimeout(700);
    ok(d1 === (await dibujo()), 'y el personaje queda quieto');
    ok((await (await preguntar(q, '¿Cómo cancelo una factura?')).innerText()).includes('De la guía de Fissa'), 'el chat sigue funcionando');

    // ── Al salir se borra la conversación; fuera del panel no hay Issa ──
    await p.goto(B + '/app');
    await burbuja(p).click();
    await preguntar(p, '¿Cómo facturo una consulta?');
    await issa(p).locator('.close').click();
    await p.getByRole('button', { name: /^Cuenta de/ }).click();
    await p.getByRole('dialog', { name: 'Menú de cuenta' }).getByRole('button', { name: 'Cerrar sesión' }).click();
    await p.waitForURL(B + '/');
    ok((await issa(p).count()) === 0, 'al cerrar sesión Issa desaparece');
    await entrar(p, 'demo@fissa.local');
    await burbuja(p).click();
    ok((await respuestas(p).count()) === 0, 'y al volver a entrar empieza una conversación nueva');

    ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
