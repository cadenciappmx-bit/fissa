/* eslint-disable @typescript-eslint/no-require-imports */
// Prueba de punta a punta de Mis gastos: XML sueltos y ZIP del SAT, repetidas, RFC ajeno, lo que no se deduce,
// compras a crédito, sacar un gasto de la suma y que el Resumen use lo mismo. Datos ficticios.
// Requiere la app corriendo y los datos de npm run db:sembrar.   node tests/e2e/mis-gastos.cjs
const { chromium, devices } = require('playwright');
const { strToU8, zipSync } = require('fflate');
const B = process.env.BASE_URL ?? 'http://localhost:3000';
const out = process.env.CAPTURAS ?? require('os').tmpdir() + '/';
const ok = (c, m) => { if (!c) throw new Error('FALLÓ: ' + m); console.log('✓ ' + m); };
const RFC = 'CACX7605101P8';

// Este mes en el centro de México
const local = new Date(Date.now() - 6 * 3600_000);
const MES = `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, '0')}`;
const DIA = `${MES}-${String(Math.max(1, local.getUTCDate() - 1)).padStart(2, '0')}`;

function xml({ n, emisor = 'EKU9003173C9', nombre, receptor = RFC, forma, metodo = 'PUE', uso = 'G03', sub, clave = '80131502', desc = 'Renta' }) {
  const iva = Math.round(sub * 16) / 100;
  return `<?xml version="1.0" encoding="UTF-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="4.0" Fecha="${DIA}T10:00:00" Sello="U0VMTE8=" FormaPago="${forma}" MetodoPago="${metodo}" SubTotal="${sub}" Moneda="MXN" Total="${sub + iva}" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="06700">
  <cfdi:Emisor Rfc="${emisor}" Nombre="${nombre}" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="${receptor}" Nombre="JUANA PEREZ GOMEZ" DomicilioFiscalReceptor="06700" RegimenFiscalReceptor="612" UsoCFDI="${uso}"/>
  <cfdi:Conceptos><cfdi:Concepto ClaveProdServ="${clave}" Cantidad="1" ClaveUnidad="E48" Descripcion="${desc}" ValorUnitario="${sub}" Importe="${sub}" ObjetoImp="02"/></cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="${iva}"><cfdi:Traslados><cfdi:Traslado Base="${sub}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${iva}"/></cfdi:Traslados></cfdi:Impuestos>
  <cfdi:Complemento><tfd:TimbreFiscalDigital Version="1.1" UUID="7E1B2C3D-0000-4000-8000-${String(n).padStart(12, '0')}" FechaTimbrado="${DIA}T10:01:00" SelloCFD="U0VMTE8=" NoCertificadoSAT="00001000000500000000" SelloSAT="U0FU"/></cfdi:Complemento>
</cfdi:Comprobante>`;
}
const archivo = (name, texto, mimeType = 'text/xml') => ({ name, mimeType, buffer: Buffer.from(texto) });

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  const nueva = async (opts = { viewport: { width: 1440, height: 900 } }) => {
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
  const estado = (p) => p.getByRole('status').filter({ hasText: /sumad|ninguna/ });
  const subir = async (p, archivos) => {
    await p.getByLabel('XML de tus gastos o ZIP del SAT').setInputFiles(archivos);
    await p.getByRole('button', { name: 'Sumar mis gastos' }).click();
    await estado(p).waitFor();
    return estado(p).innerText();
  };
  const dato = (p, etiqueta) => p.getByRole('region', { name: 'Totales del mes' }).locator('div,section,a').filter({ hasText: etiqueta }).last().innerText();
  const gasto = (p, proveedor) => p.getByRole('list', { name: /^Gastos de/ }).getByRole('listitem').filter({ hasText: proveedor });

  try {
    const p = await nueva();
    await entrar(p, 'demo@fissa.local');
    await p.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Mis gastos' }).click();
    await p.waitForURL(/\/app\/gastos/);
    ok(await p.getByRole('heading', { level: 1, name: /Gastos de/ }).isVisible(), 'Mis gastos está en el menú, en Finanzas');
    ok(await p.getByText(/Sin gastos en/).isVisible(), 'sin gastos se ve el estado vacío');
    ok(await p.getByText('Aquí no facturas nada').isVisible() && (await p.getByText(/pagas sobre \$20,000/).isVisible()), 'sin gastos se abre la explicación de para qué sirve');

    // 1) XML sueltos: renta, la misma renta repetida, efectivo de más de $2,000 y una a nombre de otro RFC
    const renta = xml({ n: 1, nombre: 'INMOBILIARIA FICTICIA ROMA', forma: '03', sub: 8000 });
    let t = await subir(p, [
      archivo('renta.xml', renta),
      archivo('renta-copia.xml', renta),
      archivo('mueble.xml', xml({ n: 2, nombre: 'MUEBLES EN EFECTIVO', forma: '01', sub: 3000, clave: '56101500', desc: 'Silla' })),
      archivo('ajena.xml', xml({ n: 3, nombre: 'OTRA PERSONA', receptor: 'EKU9003173C9', emisor: 'XAXX010101000', forma: '03', sub: 100 })),
      archivo('foto.jpg', 'no soy xml', 'image/jpeg'),
    ]);
    ok(/2 facturas sumadas/.test(t) && /1 ya estaba subida/.test(t), 'suma 2 facturas y no cuenta dos veces la repetida');
    ok(/ajena\.xml: Está a nombre de otro RFC/.test(t), 'avisa de la factura a nombre de otro RFC');
    ok(/foto\.jpg: Sube archivos \.xml o un \.zip/.test(t), 'rechaza lo que no es XML ni ZIP');
    ok((await gasto(p, 'INMOBILIARIA FICTICIA ROMA').innerText()).includes('Deducible'), 'la renta pagada con transferencia es deducible');
    const mueble = await gasto(p, 'MUEBLES EN EFECTIVO').innerText();
    ok(/No deducible/.test(mueble) && /efectivo y pasa de \$2,000/.test(mueble), 'el pago en efectivo de más de $2,000 dice por qué no se deduce');
    ok((await dato(p, 'Gastos que cuentan')).includes('$8,000.00'), 'gastos que cuentan: solo la renta, sin IVA');
    ok((await dato(p, 'IVA que se resta')).includes('$1,280.00'), 'IVA que se resta: solo el de la renta');

    // 2) ZIP del SAT con luz, una a crédito, una deducción personal y otra vez la renta
    const zip = zipSync({
      'Recibidas/luz.xml': strToU8(xml({ n: 4, nombre: 'LUZ FICTICIA', forma: '03', sub: 500, clave: '83101801', desc: 'Energía' })),
      'Recibidas/laboratorio.xml': strToU8(xml({ n: 5, nombre: 'LABORATORIO A CREDITO', forma: '99', metodo: 'PPD', sub: 1000, clave: '42311505', desc: 'Gasas' })),
      'Recibidas/dentista.xml': strToU8(xml({ n: 6, nombre: 'DENTISTA PERSONAL', forma: '04', uso: 'D01', sub: 900, clave: '85121800', desc: 'Limpieza' })),
      'Recibidas/renta.xml': strToU8(renta),
      'Recibidas/leeme.txt': strToU8('hola'),
    });
    await p.reload();
    ok(!(await p.getByText('Aquí no facturas nada').isVisible()), 'con gastos la explicación queda cerrada');
    await p.getByText('¿Para qué sirve subir tus gastos?').click();
    ok(await p.getByText(/pagas \$3,200/).isVisible(), 'y se abre con un clic');
    await p.getByText('¿Para qué sirve subir tus gastos?').click();
    t = await subir(p, [{ name: 'recibidas-sat.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) }]);
    ok(/3 facturas sumadas/.test(t) && /1 ya estaba subida/.test(t), 'el ZIP del SAT suma sus XML y no repite la renta');
    ok((await gasto(p, 'LUZ FICTICIA').innerText()).includes('Luz, agua y gas'), 'reconoce de qué es el gasto (luz)');
    ok((await gasto(p, 'DENTISTA PERSONAL').innerText()).includes('Deducción personal'), 'la de uso D01 va a la anual, no al consultorio');
    ok((await gasto(p, 'LABORATORIO A CREDITO').innerText()).includes('A crédito'), 'la compra a crédito espera a que se pague');
    ok((await dato(p, 'Por pagar')).includes('$1,160.00'), 'por pagar muestra la compra a crédito');
    ok((await dato(p, 'Gastos que cuentan')).includes('$8,500.00'), 'gastos que cuentan: renta + luz');

    // 3) Marcar la de crédito como pagada
    await gasto(p, 'LABORATORIO A CREDITO').getByRole('button', { name: /Acciones del gasto/ }).click();
    await p.getByRole('menuitem', { name: 'Ya la pagué' }).click();
    await p.getByText('Listo: cuenta en este mes.').waitFor();
    await p.waitForFunction(() => document.body.innerText.includes('$9,500.00'));
    ok((await gasto(p, 'LABORATORIO A CREDITO').innerText()).includes('Pagada'), 'al marcarla pagada cuenta en este mes');

    // 4) Sacar la luz de la suma y volverla a meter; quitar el mueble
    await gasto(p, 'LUZ FICTICIA').getByRole('button', { name: /Acciones del gasto/ }).click();
    await p.getByRole('menuitem', { name: 'No es del consultorio' }).click();
    await p.waitForFunction(() => document.body.innerText.includes('$9,000.00'));
    ok((await gasto(p, 'LUZ FICTICIA').innerText()).includes('No es del consultorio'), '«No es del consultorio» la saca de la suma');
    await gasto(p, 'LUZ FICTICIA').getByRole('button', { name: /Acciones del gasto/ }).click();
    await p.getByRole('menuitem', { name: 'Sí es del consultorio' }).click();
    await p.waitForFunction(() => document.body.innerText.includes('$9,500.00'));
    ok(true, 'y se puede volver a sumar');
    await gasto(p, 'MUEBLES EN EFECTIVO').getByRole('button', { name: /Acciones del gasto/ }).click();
    await p.getByRole('menuitem', { name: 'Quitar' }).click();
    await gasto(p, 'MUEBLES EN EFECTIVO').waitFor({ state: 'detached' });
    ok(true, 'quitar borra la factura de Mis gastos');
    await p.keyboard.press('Escape');
    await p.screenshot({ path: out + 'mis-gastos-escritorio.png' });

    // 5) El Resumen usa lo mismo
    await p.goto(`${B}/app/resumen?mes=${MES}`);
    const linea = p.getByText(/Gastos con XML que cuentan/);
    ok((await linea.innerText()).includes('$9,500.00') && (await linea.innerText()).includes('$1,520.00'), 'el Resumen suma solo lo deducible: $9,500 + $1,520 de IVA');
    await linea.getByRole('link', { name: 'Ver o subir en Mis gastos' }).click();
    await p.waitForURL(new RegExp(`/app/gastos\\?mes=${MES}`));
    ok(true, 'el Resumen lleva a Mis gastos del mismo mes');

    // 6) Recepción no ve Mis gastos
    const r = await nueva();
    await entrar(r, 'recepcion@fissa.local');
    ok((await r.getByRole('link', { name: 'Mis gastos' }).count()) === 0, 'recepción no ve Mis gastos en el menú');
    await r.goto(B + '/app/gastos');
    ok(!(await r.getByRole('heading', { level: 1, name: /Gastos de/ }).count()), 'ni puede abrirlo por la dirección');

    // 7) Celular
    const m = await nueva({ ...devices['iPhone 13'] });
    await entrar(m, 'demo@fissa.local');
    await m.goto(B + '/app/gastos');
    const ancho = await m.evaluate(() => document.documentElement.scrollWidth);
    ok(ancho <= 390, `en el celular no hay desplazamiento lateral (${ancho}px)`);
    await m.screenshot({ path: out + 'mis-gastos-celular.png', fullPage: true });

    ok(errores.length === 0, 'sin errores en la consola' + (errores.length ? ': ' + errores.join(' | ') : ''));
  } catch (e) {
    console.error(e.message);
    console.error('errores:', errores.join('\n'));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
