// Genera constancias de situación fiscal FICTICIAS con el acomodo de la del SAT, para probar la lectura.
// Usan los RFC de prueba que publica el SAT. Correr: NODE_PATH=$(npm root -g) node tests/fixtures/constancias/generar.cjs
/* eslint-disable @typescript-eslint/no-require-imports */
const { chromium } = require("playwright");
const path = require("node:path");

const fila = (pares) =>
  `<tr>${pares.map(([k, v]) => `<td class="k">${k}</td><td>${v}</td>`).join("")}</tr>`;

function html({ rfc, nombreGrande, identificacion, cp, regimenes, estatus = "ACTIVO" }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font-family:Arial;font-size:10px;margin:30px} table{border-collapse:collapse;width:100%;margin:8px 0}
  td{border:1px solid #999;padding:3px} .k{font-weight:bold;width:22%} h1,h2{font-size:13px;text-align:center}
  .marca{color:#c00;text-align:center;font-weight:bold}</style></head><body>
  <p class="marca">DOCUMENTO FICTICIO PARA PRUEBAS DE SOFTWARE</p>
  <h1>CÉDULA DE IDENTIFICACIÓN FISCAL</h1>
  <table><tr><td><p>${rfc}</p><p>Registro Federal de Contribuyentes</p><p>${nombreGrande}</p>
  <p>Nombre, denominación o razón social</p><p>idCIF: 19010123456</p><p>VALIDA TU INFORMACIÓN FISCAL</p></td>
  <td><p>Lugar y Fecha de Emisión</p><p>CUAUHTEMOC , CIUDAD DE MEXICO A 10 DE DICIEMBRE DE 2026</p></td></tr></table>
  <h2>CONSTANCIA DE SITUACIÓN FISCAL</h2>
  <p><b>Datos de Identificación del Contribuyente:</b></p>
  <table>${identificacion.map((p) => fila([p])).join("")}
  ${fila([["Fecha inicio de operaciones:", "01 DE ENERO DE 2010"]])}
  ${fila([["Estatus en el padrón:", estatus]])}
  ${fila([["Fecha de último cambio de estado:", "01 DE ENERO DE 2010"]])}
  ${fila([["Nombre Comercial:", ""]])}</table>
  <p><b>Datos del domicilio registrado</b></p>
  <table>${fila([["Código Postal:", cp], ["Tipo de Vialidad:", "CALLE"]])}
  ${fila([["Nombre de Vialidad:", "HIDALGO"], ["Número Exterior:", "77"]])}
  ${fila([["Nombre de la Colonia:", "GUERRERO"], ["Nombre del Municipio o Demarcación Territorial:", "CUAUHTEMOC"]])}</table>
  <p><b>Actividades Económicas:</b></p>
  <table><tr><td>Orden</td><td>Actividad Económica</td><td>Porcentaje</td><td>Fecha Inicio</td><td>Fecha Fin</td></tr>
  <tr><td>1</td><td>Asalariado</td><td>100</td><td>01/01/2010</td><td></td></tr></table>
  <p><b>Regímenes:</b></p>
  <table><tr><td>Régimen</td><td>Fecha Inicio</td><td>Fecha Fin</td></tr>
  ${regimenes.map(([r, ini, fin]) => `<tr><td>${r}</td><td>${ini}</td><td>${fin ?? ""}</td></tr>`).join("")}</table>
  <p><b>Obligaciones:</b></p>
  <table><tr><td>Descripción de la Obligación</td><td>Descripción Vencimiento</td><td>Fecha Inicio</td><td>Fecha Fin</td></tr>
  <tr><td>Declaración anual de ISR del ejercicio Personas morales.</td><td>A más tardar el 31 de marzo.</td><td>01/01/2010</td><td></td></tr></table>
  <p>Sus datos personales son incorporados y protegidos en los sistemas del SAT.</p>
  </body></html>`;
}

const constancias = {
  "fisica.pdf": html({
    rfc: "CACX7605101P8",
    nombreGrande: "XOCHILT CASAS CHAVEZ",
    identificacion: [["RFC:", "CACX7605101P8"], ["CURP:", "CACX760510MGTSHC04"], ["Nombre (s):", "XOCHILT"], ["Primer Apellido:", "CASAS"], ["Segundo Apellido:", "CHAVEZ"]],
    cp: "06300",
    regimenes: [
      ["Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios", "01/01/2010"],
      ["Régimen de las Personas Físicas con Actividades Empresariales y Profesionales", "01/01/2012", "31/12/2020"],
    ],
  }),
  "moral.pdf": html({
    rfc: "EKU9003173C9",
    nombreGrande: "ESCUELA KEMPER URGATE",
    identificacion: [["RFC:", "EKU9003173C9"], ["Denominación/Razón Social:", "ESCUELA KEMPER URGATE"], ["Régimen Capital:", "SOCIEDAD ANONIMA DE CAPITAL VARIABLE"]],
    cp: "42501",
    regimenes: [["Régimen General de Ley Personas Morales", "17/03/1990"]],
  }),
  "otro.pdf": `<!doctype html><html><body><h1>Recibo de luz</h1><p>Periodo de consumo: noviembre y diciembre de 2026. Total a pagar $350.00. Fecha límite de pago: 20 de diciembre.</p></body></html>`,
};

(async () => {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage();
  for (const [archivo, contenido] of Object.entries(constancias)) {
    await pagina.setContent(contenido);
    await pagina.pdf({ path: path.join(__dirname, archivo), format: "Letter" });
  }
  await navegador.close();
  console.log("Listo:", Object.keys(constancias).join(", "));
})();
