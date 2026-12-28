-- CreateEnum
CREATE TYPE "EstadoMensaje" AS ENUM ('ABIERTO', 'RESPONDIDO');

-- AlterTable
ALTER TABLE "Profesional" ADD COLUMN     "notaAdmin" TEXT,
ADD COLUMN     "pruebaHasta" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Suscripcion" ADD COLUMN     "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "referencia" TEXT,
ADD COLUMN     "registradoPor" TEXT;

-- CreateTable
CREATE TABLE "InvitacionUsuario" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rol" "Rol" NOT NULL,
    "token" TEXT NOT NULL,
    "cifrado" TEXT NOT NULL,
    "vence" TIMESTAMP(3) NOT NULL,
    "usada" TIMESTAMP(3),
    "cancelada" TIMESTAMP(3),
    "invitadoPor" TEXT NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitacionUsuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MensajeAyuda" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "usuarioId" TEXT,
    "usuarioEmail" TEXT NOT NULL,
    "tema" TEXT NOT NULL DEFAULT 'ayuda',
    "asunto" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "pagina" TEXT,
    "datos" JSONB,
    "estado" "EstadoMensaje" NOT NULL DEFAULT 'ABIERTO',
    "respuesta" TEXT,
    "respondidoPor" TEXT,
    "respondido" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MensajeAyuda_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InvitacionUsuario_token_key" ON "InvitacionUsuario"("token");

-- CreateIndex
CREATE INDEX "InvitacionUsuario_profesionalId_idx" ON "InvitacionUsuario"("profesionalId");

-- CreateIndex
CREATE INDEX "MensajeAyuda_estado_creado_idx" ON "MensajeAyuda"("estado", "creado");

-- CreateIndex
CREATE INDEX "MensajeAyuda_profesionalId_idx" ON "MensajeAyuda"("profesionalId");

-- AddForeignKey
ALTER TABLE "InvitacionUsuario" ADD CONSTRAINT "InvitacionUsuario_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MensajeAyuda" ADD CONSTRAINT "MensajeAyuda_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Las cuentas que ya existían tienen su prueba: 30 días desde el registro, hasta el fin de ese mes (hora del centro de México)
UPDATE "Profesional"
SET "pruebaHasta" = date_trunc('month', "creado" - INTERVAL '6 hours' + INTERVAL '30 days') + INTERVAL '1 month' + INTERVAL '6 hours'
WHERE "pruebaHasta" IS NULL;
