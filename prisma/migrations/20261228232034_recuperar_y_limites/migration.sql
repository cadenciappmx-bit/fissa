-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "sesionVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "RecuperacionContrasena" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "vence" TIMESTAMP(3) NOT NULL,
    "usado" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecuperacionContrasena_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntentoAcceso" (
    "id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IntentoAcceso_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecuperacionContrasena_tokenHash_key" ON "RecuperacionContrasena"("tokenHash");

-- CreateIndex
CREATE INDEX "RecuperacionContrasena_usuarioId_idx" ON "RecuperacionContrasena"("usuarioId");

-- CreateIndex
CREATE INDEX "IntentoAcceso_tipo_clave_creado_idx" ON "IntentoAcceso"("tipo", "clave", "creado");

-- CreateIndex
CREATE INDEX "IntentoAcceso_creado_idx" ON "IntentoAcceso"("creado");

-- AddForeignKey
ALTER TABLE "RecuperacionContrasena" ADD CONSTRAINT "RecuperacionContrasena_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
