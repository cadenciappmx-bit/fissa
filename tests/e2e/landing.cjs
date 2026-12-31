/* eslint-disable @typescript-eslint/no-require-imports */
// Landing pública: personalización por profesión, selector, demo (sin actividad fiscal ni correos), diálogos,
// teclado, preguntas, calculadora, registro y entrar reales, y que no se desborde en ninguna anchura.
// Requiere la app corriendo y Mailpit.   node tests/e2e/landing.cjs
const { chromium } = require('playwright');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const correos = async () => (await (await fetch(`${MAILPIT}/api/v1/messages?limit=1`)).json()).messages_count ?? 0;

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (w = 1440, h = 900) => {
    const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
    p.on('pageerror', (e) => errores.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errores.push(`${p.url()}: ${m.text()}`));
    return p;
  };
  const texto = (p, sel) => p.locator(sel).first().innerText();

  try {
    // ── Portada sin parámetros ──
    const p = await nueva();
    await p.goto(B + '/', { waitUntil: 'networkidle' });
    ok((await p.title()) === 'Fissa · Facturación para profesionales de la salud', 'título del diseño');
    ok((await texto(p, '#eyebrow')) === 'FACTURACIÓN PARA LA SALUD', 'sin parámetro: «Facturación para la salud»');
    ok((await texto(p, '#concept')) === 'Consulta nutricional' && (await texto(p, '#amount')) === '$750.00', 'sin parámetro: el ejemplo es de Nutrición');
    ok((await p.locator('.tabs button[aria-pressed=true]').innerText()) === 'Nutrición', 'el selector marca Nutrición');
    // Recorre la página para que carguen las imágenes diferidas (el logo del cuadro cerrado no se descarga aún).
    for (let y = 0; y < 5000; y += 600) { await p.mouse.wheel(0, 600); await p.waitForTimeout(80); }
    await p.waitForLoadState('networkidle');
    const rotas = await p.evaluate(() => [...document.images].filter((i) => !i.closest('dialog') && (!i.complete || i.naturalWidth === 0)).map((i) => i.src));
    ok(rotas.length === 0, 'todas las imágenes cargan: ' + rotas.join(' '));
    await p.evaluate(() => window.scrollTo(0, 0));
    ok(await p.evaluate(() => [...document.fonts].some((f) => f.family.includes('soraLanding') && f.status === 'loaded')), 'la fuente Sora del diseño se carga');
    ok((await p.locator('.phone-hardware').count()) === 1 && (await p.locator('.phone-hardware rect').count()) > 10, 'el celular lleva su marco SVG completo');
    const tel = await p.locator('.stage .phone').boundingBox();
    ok(Math.abs(tel.height / tel.width - 2) < 0.01, 'el celular conserva la proporción 1:2');

    // ── Demo: cuatro pasos, sin peticiones al servidor ni correos ──
    const antes = await correos();
    const peticiones = [];
    p.on('request', (r) => { if (!/\/_next\/(static|image)|\.(webp|png|woff2?)(\?|$)/.test(r.url())) peticiones.push(r.method() + ' ' + r.url()); });
    const pantalla = p.locator('#flow');
    ok((await pantalla.locator('h3').innerText()) === 'Nueva factura' && (await pantalla.innerText()).includes('Andrés M.'), 'demo, paso 1: paciente ficticio con sus datos');
    await pantalla.getByRole('button', { name: 'Consulta nutricional' }).click();
    ok((await pantalla.locator('h3').innerText()) === 'Forma de pago', 'paso 2: forma de pago');
    await pantalla.getByRole('button', { name: 'Tarjeta' }).click();
    ok((await pantalla.locator('[aria-pressed=true]').innerText()) === 'Tarjeta', 'elige Tarjeta');
    await pantalla.getByRole('button', { name: 'Revisar factura' }).click();
    ok((await pantalla.innerText()).includes('Tarjeta') && (await p.locator('#steps .active strong').innerText()) === 'Revisa y envía', 'paso 3: revisión con el pago elegido, y el paso 3 marcado al lado');
    await pantalla.getByRole('button', { name: 'Volver' }).click();
    ok((await pantalla.locator('h3').innerText()) === 'Forma de pago', '«Volver» regresa al paso anterior');
    await pantalla.getByRole('button', { name: 'Revisar factura' }).click();
    await pantalla.getByRole('button', { name: 'Simular envío' }).click();
    ok((await pantalla.innerText()).includes('¡Factura enviada!'), 'paso 4: envío simulado');
    await p.locator('.stage').screenshot({ path: out + 'landing-demo-enviada.png' });
    await pantalla.getByRole('button', { name: 'Repetir demo' }).click();
    ok((await pantalla.locator('h3').innerText()) === 'Nueva factura', '«Repetir demo» vuelve a empezar');
    ok((await p.locator('.stage > small').innerText()) === 'Datos ficticios · Sin timbrado ni envío real', 'conserva el aviso de simulación');
    await p.waitForTimeout(800);
    ok(peticiones.length === 0, 'la demo no hace ninguna petición al servidor (ni SAT, ni timbrado, ni guardado): ' + peticiones.join(' | '));
    ok((await correos()) === antes, 'la demo no manda correos');

    // ── Selector de profesiones ──
    await p.locator('.tabs button', { hasText: 'Psicología' }).click();
    await p.waitForFunction(() => location.search === '?profesion=psicologia' && location.hash === '#demo');
    ok(true, 'elegir Psicología deja ?profesion=psicologia#demo en la dirección');
    ok((await texto(p, '#concept')) === 'Sesión de terapia' && (await texto(p, '#pick')) === 'Psicología', 'cambia el concepto de la tarjeta y la demo');
    ok((await texto(p, '#question')) === '¿La consulta psicológica lleva IVA?', 'cambia el bloque fiscal');
    ok((await texto(p, '#eyebrow')) === 'FACTURACIÓN PARA PSICOLOGÍA', 'y el encabezado de la portada');
    ok((await p.locator('#heroPic').getAttribute('src')).includes('psicologia'), 'y la foto');

    // ── Diálogos y teclado ──
    await p.locator('#sourceBtn').click();
    ok(await p.locator('dialog[open]').getByRole('link', { name: /LIVA · Art. 1/ }).isVisible(), 'fundamento fiscal con sus fuentes');
    await p.keyboard.press('Escape');
    ok((await p.locator('dialog[open]').count()) === 0, 'Escape cierra el cuadro');
    await p.locator('nav button', { hasText: 'Profesiones' }).focus();
    await p.keyboard.press('Enter');
    ok((await p.locator('dialog[open] .all button').count()) === 18, 'con el teclado se abre la lista de las 18 profesiones');
    await p.locator('dialog[open] .all button', { hasText: 'Audiología' }).click();
    ok((await p.locator('dialog[open]').count()) === 0, 'elegir una profesión cierra el cuadro');
    ok((await texto(p, '#question')) === '¿Cómo reviso el IVA en mi factura?' && (await texto(p, '#condition')).includes('por confirmar'), 'perfil genérico: texto fiscal general');
    ok((await p.locator('.tabs button').nth(5).innerText()) === 'Audiología', 'la elegida aparece en el selector');

    // ── Preguntas y calculadora ──
    const pregunta = p.locator('#faq details').first();
    await pregunta.locator('summary').click();
    ok(await pregunta.evaluate((d) => d.open), 'las preguntas se abren');
    ok(!(await texto(p, '.micro')).includes('IVA') && !(await texto(p, '.plan')).includes('IVA'), 'el precio va solo con su costo, sin mencionar el IVA');
    ok((await texto(p, '.micro')).includes('30 días gratis, sin tarjeta') && (await texto(p, '.plan')).includes('30 días gratis, sin tarjeta'), 'dice que hay 30 días gratis sin tarjeta');
    ok((await pregunta.innerText()).includes('¿Hay prueba gratis?'), 'y la primera pregunta explica la prueba gratis');
    ok((await texto(p, '#total')) === '$199 MXN' && (await p.locator('#minus').isDisabled()), 'calculadora: 1 profesional, $199');
    await p.locator('#plus').click();
    ok((await texto(p, '#total')) === '$298 MXN', '2 profesionales, $298');
    await p.locator('#plus').click();
    ok((await texto(p, '#total')) === '$397 MXN', '3 profesionales, $397');

    // ── Registro real con la profesión elegida ──
    await p.goto(B + '/?profesion=psicologia');
    await p.locator('.tools .btn').click();
    ok((await p.locator('#profSelect').inputValue()) === 'psicologia', 'el registro propone la profesión de la portada');
    ok(!(await p.locator('dialog[open]').innerText()).includes('Vista previa'), 'sin el aviso de la maqueta');
    await p.locator('#continue').click();
    await p.waitForURL(B + '/registro?profesion=PSI');
    ok((await p.locator('select[name=profesion]').inputValue()) === 'PSI', '«Continuar» lleva al registro real con Psicología preseleccionada');
    await p.goto(B + '/?profesion=nutricion');
    await p.locator('.plan .btn').click();
    await p.locator('#profSelect').selectOption('fisioterapia');
    await p.locator('#continue').click();
    await p.waitForURL(B + '/registro?profesion=FIS');
    ok(true, '«Crear mi cuenta» del plan, cambiando la profesión en el cuadro');

    // ── Veterinaria (no está en el catálogo de Fissa), desconocida y campaña ──
    await p.goto(B + '/?profesion=veterinaria');
    ok((await texto(p, '#pitch')).startsWith('Tu cliente') && (await texto(p, '#amount')) === '$500.00', 'Veterinaria: «Tu cliente» y su precio de ejemplo');
    await p.locator('.close .btn').click();
    ok((await p.locator('#profSelect').inputValue()) === '' && !(await p.locator('#profSelect option', { hasText: 'Veterinaria' }).count()), 'al registrarse no se ofrece Veterinaria, porque Fissa no la activa');
    await p.locator('#continue').click();
    await p.waitForURL(B + '/registro');
    await p.goto(B + '/?profesion=dentista');
    ok((await texto(p, '#eyebrow')) === 'FACTURACIÓN PARA LA SALUD' && (await texto(p, '#concept')) === 'Consulta nutricional', 'profesión desconocida: portada general');
    await p.goto(B + '/?profesion=nutricion#demo');
    await p.waitForTimeout(600);
    ok((await p.locator('#demo').boundingBox()).y < 200, 'el enlace de campaña ?profesion=nutricion#demo abre en la demo');

    // ── Entrar ──
    await p.goto(B + '/');
    await p.locator('.tools a', { hasText: 'Entrar' }).click();
    await p.waitForURL(B + '/entrar');
    ok(true, '«Entrar» lleva al inicio de sesión real');
    await p.goBack();
    await p.waitForURL(B + '/');
    ok(await p.locator('#flow h3').isVisible(), 'y al regresar la landing sigue funcionando');

    // ── Celular: menú y sin desbordes ──
    const m = await nueva(390, 844);
    await m.goto(B + '/');
    ok(!(await m.locator('header nav').isVisible()) && (await m.locator('.mobile').isVisible()), 'en celular, el menú se cambia por el botón');
    await m.locator('.mobile').click();
    await m.locator('dialog[open]').getByRole('link', { name: 'Precio' }).click();
    await m.waitForTimeout(700);
    ok((await m.locator('dialog[open]').count()) === 0 && (await m.locator('#precio').boundingBox()).y < 120, 'menú: un enlace cierra el cuadro y lleva a la sección');
    await m.locator('.mobile').click();
    await m.locator('dialog[open]').getByRole('link', { name: 'Entrar' }).click();
    await m.waitForURL(B + '/entrar');
    ok(true, 'menú: «Entrar» lleva al inicio de sesión');
    for (const w of [320, 390, 768, 1024, 1440]) {
      await m.setViewportSize({ width: w, height: 900 });
      await m.goto(B + '/?profesion=rehabilitacion-y-ortopedia');
      const ancho = await m.evaluate(() => document.documentElement.scrollWidth);
      ok(ancho <= w, `${w}px: sin desborde horizontal (${ancho})`);
    }

    ok(errores.length === 0, 'sin errores en la consola: ' + errores.join(' | '));
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
