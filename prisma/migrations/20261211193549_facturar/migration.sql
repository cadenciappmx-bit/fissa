/*
  Warnings:

  - You are about to drop the column `precioUnitario` on the `ConceptoFactura` table. All the data in the column will be lost.
  - Added the required column `iva` to the `ConceptoFactura` table without a default value. This is not possible if the table is not empty.
  - Added the required column `precioCapturado` to the `ConceptoFactura` table without a default value. This is not possible if the table is not empty.
  - Added the required column `precioConIva` to the `ConceptoFactura` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tipo` to the `ConceptoFactura` table without a default value. This is not possible if the table is not empty.
  - Added the required column `valorUnitario` to the `ConceptoFactura` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ConceptoFactura" DROP COLUMN "precioUnitario",
ADD COLUMN     "isrRetenido" DECIMAL(18,6) NOT NULL DEFAULT 0,
ADD COLUMN     "iva" "IvaMaestro" NOT NULL,
ADD COLUMN     "ivaRetenido" DECIMAL(18,6) NOT NULL DEFAULT 0,
ADD COLUMN     "orden" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "precioCapturado" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "precioConIva" BOOLEAN NOT NULL,
ADD COLUMN     "tasaIsrRetenido" DECIMAL(8,6) NOT NULL DEFAULT 0,
ADD COLUMN     "tasaIvaRetenido" DECIMAL(8,6) NOT NULL DEFAULT 0,
ADD COLUMN     "tipo" "TipoConcepto" NOT NULL,
ADD COLUMN     "valorUnitario" DECIMAL(18,6) NOT NULL,
ALTER COLUMN "importe" SET DATA TYPE DECIMAL(18,6),
ALTER COLUMN "ivaImporte" SET DATA TYPE DECIMAL(18,6);

-- AlterTable
ALTER TABLE "Factura" ADD COLUMN     "cfdi" JSONB,
ADD COLUMN     "creadoPorId" TEXT,
ADD COLUMN     "emisorNombre" TEXT,
ADD COLUMN     "emisorRegimen" TEXT,
ADD COLUMN     "emisorRfc" TEXT,
ADD COLUMN     "error" TEXT,
ADD COLUMN     "lugarExpedicion" TEXT,
ADD COLUMN     "receptorCp" TEXT,
ADD COLUMN     "receptorNombre" TEXT,
ADD COLUMN     "receptorRegimen" TEXT,
ADD COLUMN     "receptorRfc" TEXT;
