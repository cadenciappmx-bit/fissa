import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { verificadorSimulado } from "@/lib/compras/cfdi-compra";
import { importarCompras } from "@/lib/compras/servicio";
import { importarGastos } from "@/lib/gastos/importar";
import { datosDelAnio } from "@/lib/resumen/datos";
import { indice } from "./ayuda/catalogo";
import { xmlCompra } from "./ayuda/compra";
import { clientePruebas, crearProfesional, hayDb, vaciar } from "./ayuda/db";

const db = clientePruebas();
afterAll(() => db.$disconnect());
const RFC = "CACX7605101P8";
const uuid = (n: number) => `5A1B2C3D-0000-4000-8000-${String(n).padStart(12, "0")}`;
const renta = { desc: "Renta consultorio", clave: "80131502", unidad: "E48" };

describe.skipIf(!hayDb)("Mis gastos en PostgreSQL", () => {
  let pro: { id: string };
  beforeEach(async () => {
    await vaciar(db);
    pro = await crearProfesional(db);
    await db.profesional.update({ where: { id: pro.id }, data: { rfc: RFC } });
  });
  const subir = (archivos: { nombre: string; contenido: string }[]) => importarGastos(db, { profesionalId: pro.id, rfc: RFC, verificador: verificadorSimulado, archivos });

  it("suma cada factura una sola vez y solo lo que se deduce llega al Resumen", async () => {
    const r = await subir([
      { nombre: "renta.xml", contenido: xmlCompra({ uuid: uuid(1), receptor: RFC, formaPago: "03", metodoPago: "PUE", usoCfdi: "G03", subtotal: 8000, lineas: [renta] }) },
      { nombre: "renta-otra-vez.xml", contenido: xmlCompra({ uuid: uuid(1), receptor: RFC, formaPago: "03", metodoPago: "PUE", usoCfdi: "G03", subtotal: 8000, lineas: [renta] }) },
      { nombre: "efectivo.xml", contenido: xmlCompra({ uuid: uuid(2), receptor: RFC, formaPago: "01", metodoPago: "PUE", usoCfdi: "G03", subtotal: 3000, lineas: [renta] }) },
      { nombre: "credito.xml", contenido: xmlCompra({ uuid: uuid(3), receptor: RFC, formaPago: "99", metodoPago: "PPD", usoCfdi: "G03", subtotal: 1000, lineas: [renta] }) },
      { nombre: "ajena.xml", contenido: xmlCompra({ uuid: uuid(4), receptor: "EKU9003173C9", lineas: [renta] }) },
    ]);
    expect(r.map((x) => x.resultado)).toEqual(["sumada", "repetida", "sumada", "sumada", "rechazada"]);
    expect(r[4]).toMatchObject({ error: "Está a nombre de otro RFC: solo cuentan tus gastos a tu nombre." });
    expect(r[0]).toMatchObject({ categoria: "Renta del consultorio", total: 9280 });

    let { meses } = await datosDelAnio(db, pro.id, 2026);
    expect(meses[11].gastosCompras).toMatchObject({ subtotal: 8000, iva: 1280 });

    // La de crédito se paga en enero: cuenta en enero, no en diciembre.
    await db.compraXml.update({ where: { profesionalId_uuid: { profesionalId: pro.id, uuid: uuid(3) } }, data: { pagada: new Date("2027-01-08T18:00:00Z") } });
    expect((await datosDelAnio(db, pro.id, 2027)).meses[0].gastosCompras).toMatchObject({ subtotal: 1000, iva: 160 });

    // Excluir la renta la saca de la suma
    await db.compraXml.update({ where: { profesionalId_uuid: { profesionalId: pro.id, uuid: uuid(1) } }, data: { excluida: true } });
    ({ meses } = await datosDelAnio(db, pro.id, 2026));
    expect(meses[11].gastosCompras).toMatchObject({ subtotal: 0, iva: 0 });
  });

  it("una compra subida como gasto se puede subir luego en Mis productos sin duplicarse", async () => {
    const xml = xmlCompra({ uuid: uuid(9), receptor: RFC, formaPago: "04", metodoPago: "PUE", usoCfdi: "G01", lineas: [{ desc: "Gasa", clave: "42311505", unidad: "XBX" }] });
    await subir([{ nombre: "gasa.xml", contenido: xml }]);
    const r = await importarCompras(db, { profesionalId: pro.id, rfc: RFC, indice, verificador: verificadorSimulado, archivos: [{ nombre: "gasa.xml", contenido: xml }] });
    expect(r.archivos[0].resultado).toBe("importada");
    const compras = await db.compraXml.findMany({ where: { profesionalId: pro.id } });
    expect(compras).toHaveLength(1);
    expect(compras[0]).toMatchObject({ origen: "PRODUCTOS", formaPago: "04", categoria: "material" });
    // Y en Mis gastos ya cuenta como repetida
    expect((await subir([{ nombre: "gasa.xml", contenido: xml }]))[0].resultado).toBe("repetida");
  });
});
