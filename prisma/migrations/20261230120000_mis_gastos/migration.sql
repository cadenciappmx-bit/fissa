-- CreateEnum
CREATE TYPE "OrigenCompra" AS ENUM ('PRODUCTOS', 'GASTO');

-- AlterTable
ALTER TABLE "CompraXml" ADD COLUMN     "categoria" TEXT,
ADD COLUMN     "excluida" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "formaPago" TEXT,
ADD COLUMN     "metodoPago" TEXT,
ADD COLUMN     "origen" "OrigenCompra" NOT NULL DEFAULT 'PRODUCTOS',
ADD COLUMN     "pagada" TIMESTAMP(3),
ADD COLUMN     "usoCfdi" TEXT;

