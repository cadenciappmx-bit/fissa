-- AlterTable
ALTER TABLE "Factura" ADD COLUMN     "operacionId" TEXT;

-- CreateTable
CREATE TABLE "FotoUsuario" (
    "usuarioId" TEXT NOT NULL,
    "datos" BYTEA NOT NULL,
    "tipo" TEXT NOT NULL,
    "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FotoUsuario_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Factura_operacionId_key" ON "Factura"("operacionId");

-- AddForeignKey
ALTER TABLE "FotoUsuario" ADD CONSTRAINT "FotoUsuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

