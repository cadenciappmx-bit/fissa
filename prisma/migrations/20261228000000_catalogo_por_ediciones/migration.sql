-- CreateEnum
CREATE TYPE "EstadoEdicion" AS ENUM ('IMPORTADA', 'PUBLICADA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "TituloProfesional" AS ENUM ('MEDICO', 'CIRUJANO_DENTISTA', 'OTRO', 'SIN_TITULO');

-- CreateEnum
CREATE TYPE "EstadoArticulo" AS ENUM ('PREGUNTA', 'BORRADOR', 'IDENTIFICADO', 'REVISION', 'USO_INTERNO', 'DESCARTADO');

-- CreateEnum
CREATE TYPE "FuenteClave" AS ENUM ('XML_PROVEEDOR', 'RESPUESTA', 'GTIN', 'REVISION', 'PERFIL');

-- CreateEnum
CREATE TYPE "VerificacionCfdi" AS ENUM ('VERIFICADA', 'NO_DISPONIBLE', 'RECHAZADA');

-- CreateEnum
CREATE TYPE "DecisionCompra" AS ENUM ('PENDIENTE', 'VENTA', 'CAMBIO_PRESENTACION', 'TRANSFORMACION', 'USO_INTERNO', 'DESCARTADO', 'SERVICIO_GASTO');

-- CreateEnum
CREATE TYPE "TipoSolicitud" AS ENUM ('CONCEPTO_NUEVO', 'ARTICULO', 'RECLASIFICAR', 'EXENCION', 'ALCANCE');

-- CreateEnum
CREATE TYPE "EstadoSolicitud" AS ENUM ('ABIERTA', 'RESUELTA', 'RECHAZADA');

-- Concepto pasa a ser ConceptoPersonal (se renombra: no se pierde ningún dato)
ALTER TABLE "Concepto" DROP CONSTRAINT "Concepto_maestroId_fkey";
ALTER TABLE "Concepto" DROP CONSTRAINT "Concepto_profesionalId_fkey";
ALTER TABLE "Concepto" RENAME TO "ConceptoPersonal";
ALTER TABLE "ConceptoPersonal" RENAME CONSTRAINT "Concepto_pkey" TO "ConceptoPersonal_pkey";
DROP INDEX "Concepto_profesionalId_idx";
ALTER TABLE "ConceptoPersonal" ADD COLUMN "conceptoId" TEXT,
ADD COLUMN "favorito" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "supuesto" JSONB,
ADD COLUMN "confirmacion" JSONB,
ADD COLUMN "articuloId" TEXT,
ADD COLUMN "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "actualizado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "ConceptoPersonal" ALTER COLUMN "precio" DROP NOT NULL, ALTER COLUMN "precio" DROP DEFAULT;

-- DropForeignKey
ALTER TABLE "ConceptoFactura" DROP CONSTRAINT "ConceptoFactura_conceptoId_fkey";

-- AlterTable
ALTER TABLE "ConceptoFactura" ADD COLUMN     "conceptoRef" TEXT,
ADD COLUMN     "control" TEXT,
ADD COLUMN     "decision" JSONB,
ADD COLUMN     "edicion" TEXT,
ADD COLUMN     "perfilId" TEXT,
ADD COLUMN     "reglas" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "Consultorio" ADD COLUMN     "acuseEstimulo" TEXT;

-- AlterTable
ALTER TABLE "Profesional" ADD COLUMN     "cedula" TEXT,
ADD COLUMN     "titulo" "TituloProfesional",
ADD COLUMN     "vendeProductos" BOOLEAN;


-- CreateTable
CREATE TABLE "EdicionCatalogo" (
    "id" TEXT NOT NULL,
    "edicion" TEXT NOT NULL,
    "versionEsquema" INTEGER NOT NULL,
    "revisionOrigen" TEXT NOT NULL,
    "publicacionOrigen" TEXT NOT NULL,
    "huella" TEXT NOT NULL,
    "conteos" JSONB NOT NULL,
    "archivo" TEXT,
    "estado" "EstadoEdicion" NOT NULL DEFAULT 'IMPORTADA',
    "vigenteDesde" TIMESTAMP(3),
    "aprobadaPor" TEXT,
    "publicadaEn" TIMESTAMP(3),
    "notaPublicacion" TEXT,
    "importada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EdicionCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatFuente" (
    "edicionId" TEXT NOT NULL,
    "fuenteId" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "url" TEXT,

    CONSTRAINT "CatFuente_pkey" PRIMARY KEY ("edicionId","fuenteId")
);

-- CreateTable
CREATE TABLE "CatProfesion" (
    "edicionId" TEXT NOT NULL,
    "profesionId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "CatProfesion_pkey" PRIMARY KEY ("edicionId","profesionId")
);

-- CreateTable
CREATE TABLE "CatPerfil" (
    "edicionId" TEXT NOT NULL,
    "perfilId" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "claveSat" TEXT,
    "unidadBase" TEXT,
    "factorBase" TEXT,
    "tasaBase" DECIMAL(8,6),
    "control" TEXT NOT NULL,
    "descripcionSat" TEXT,

    CONSTRAINT "CatPerfil_pkey" PRIMARY KEY ("edicionId","perfilId")
);

-- CreateTable
CREATE TABLE "CatConcepto" (
    "edicionId" TEXT NOT NULL,
    "conceptoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "perfilId" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "grupoOrigen" TEXT,
    "filaOrigen" INTEGER,
    "confianzaOrigen" TEXT,
    "fundamento" TEXT,
    "fuenteId" TEXT,
    "baseId" TEXT,
    "notaId" TEXT,
    "satId" TEXT,
    "nota" TEXT,

    CONSTRAINT "CatConcepto_pkey" PRIMARY KEY ("edicionId","conceptoId")
);

-- CreateTable
CREATE TABLE "CatProducto" (
    "edicionId" TEXT NOT NULL,
    "conceptoId" TEXT NOT NULL,
    "pregunta" TEXT NOT NULL,
    "datosRequeridos" TEXT NOT NULL,
    "criterio" TEXT NOT NULL,

    CONSTRAINT "CatProducto_pkey" PRIMARY KEY ("edicionId","conceptoId")
);

-- CreateTable
CREATE TABLE "CatOpcion" (
    "edicionId" TEXT NOT NULL,
    "conceptoId" TEXT NOT NULL,
    "claveSat" TEXT NOT NULL,
    "descripcionSat" TEXT NOT NULL,
    "uso" TEXT NOT NULL,

    CONSTRAINT "CatOpcion_pkey" PRIMARY KEY ("edicionId","conceptoId","claveSat")
);

-- CreateTable
CREATE TABLE "CatPlantilla" (
    "edicionId" TEXT NOT NULL,
    "profesionId" TEXT NOT NULL,
    "conceptoId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "origen" TEXT NOT NULL,

    CONSTRAINT "CatPlantilla_pkey" PRIMARY KEY ("edicionId","profesionId","conceptoId")
);

-- CreateTable
CREATE TABLE "CatInsumo" (
    "edicionId" TEXT NOT NULL,
    "insumoId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "ambito" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "condicion" TEXT NOT NULL,
    "filaOrigen" INTEGER,
    "confianzaOrigen" TEXT,
    "fundamento" TEXT,
    "fuenteId" TEXT,
    "baseId" TEXT,
    "notaId" TEXT,
    "satId" TEXT,
    "nota" TEXT,
    "ivaOrigen" TEXT,

    CONSTRAINT "CatInsumo_pkey" PRIMARY KEY ("edicionId","insumoId")
);

-- CreateTable
CREATE TABLE "CatRegla" (
    "edicionId" TEXT NOT NULL,
    "reglaId" TEXT NOT NULL,
    "tema" TEXT NOT NULL,
    "situacion" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "fundamento" TEXT,
    "confianzaOrigen" TEXT,
    "filaOrigen" INTEGER,
    "fuenteId" TEXT,
    "baseId" TEXT,
    "detalleId" TEXT,

    CONSTRAINT "CatRegla_pkey" PRIMARY KEY ("edicionId","reglaId")
);

-- CreateTable
CREATE TABLE "ResolucionFiscal" (
    "id" TEXT NOT NULL,
    "conceptoId" TEXT NOT NULL,
    "supuesto" TEXT NOT NULL,
    "profesionalId" TEXT,
    "claveSat" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "factor" TEXT NOT NULL,
    "tasa" DECIMAL(8,6),
    "fundamento" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "aprobadaPor" TEXT NOT NULL,
    "vigenteDesde" TIMESTAMP(3) NOT NULL,
    "vigenteHasta" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResolucionFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BitacoraCatalogo" (
    "id" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "edicion" TEXT,
    "entidad" TEXT,
    "entidadId" TEXT,
    "detalle" JSONB,

    CONSTRAINT "BitacoraCatalogo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Articulo" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "conceptoId" TEXT,
    "nombre" TEXT NOT NULL,
    "presentacion" TEXT,
    "unidadVenta" TEXT,
    "claveSat" TEXT,
    "fuenteClave" "FuenteClave",
    "gtin" TEXT,
    "estado" "EstadoArticulo" NOT NULL DEFAULT 'PREGUNTA',
    "motivo" TEXT,
    "pregunta" JSONB,
    "respuestas" JSONB NOT NULL DEFAULT '{}',
    "evidencia" JSONB NOT NULL DEFAULT '[]',
    "alcance" TEXT,
    "edicion" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "decididoEn" TIMESTAMP(3),
    "decididoPor" TEXT,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Articulo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArticuloProveedor" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "articuloId" TEXT NOT NULL,
    "llave" TEXT NOT NULL,
    "rfcProveedor" TEXT NOT NULL,
    "nombreProveedor" TEXT,
    "sku" TEXT,
    "descripcion" TEXT NOT NULL,
    "claveProveedor" TEXT,
    "unidadCompra" TEXT,
    "primeraCompra" TIMESTAMP(3) NOT NULL,
    "ultimaCompra" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArticuloProveedor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompraXml" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "uuid" TEXT NOT NULL,
    "emisorRfc" TEXT NOT NULL,
    "emisorNombre" TEXT,
    "receptorRfc" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "huella" TEXT NOT NULL,
    "verificacion" "VerificacionCfdi" NOT NULL,
    "verificadaEn" TIMESTAMP(3),
    "resumen" JSONB NOT NULL DEFAULT '{}',
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompraXml_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RenglonCompra" (
    "id" TEXT NOT NULL,
    "compraId" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "indice" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "claveProdServ" TEXT NOT NULL,
    "claveUnidad" TEXT NOT NULL,
    "unidad" TEXT,
    "noIdentificacion" TEXT,
    "cantidad" DECIMAL(14,4) NOT NULL,
    "costoUnitario" DECIMAL(18,6) NOT NULL,
    "lote" TEXT NOT NULL,
    "decision" "DecisionCompra" NOT NULL DEFAULT 'PENDIENTE',
    "articuloId" TEXT,

    CONSTRAINT "RenglonCompra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SolicitudRevision" (
    "id" TEXT NOT NULL,
    "profesionalId" TEXT NOT NULL,
    "conceptoPersonalId" TEXT,
    "articuloId" TEXT,
    "conceptoId" TEXT,
    "tipo" "TipoSolicitud" NOT NULL,
    "descripcion" TEXT NOT NULL,
    "motivo" TEXT,
    "evidencia" JSONB NOT NULL DEFAULT '[]',
    "fuentes" JSONB NOT NULL DEFAULT '[]',
    "responsable" TEXT,
    "datos" JSONB,
    "estado" "EstadoSolicitud" NOT NULL DEFAULT 'ABIERTA',
    "respuesta" TEXT,
    "decision" JSONB,
    "notificadaEn" TIMESTAMP(3),
    "resueltaPor" TEXT,
    "resueltaEn" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SolicitudRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EdicionCatalogo_edicion_key" ON "EdicionCatalogo"("edicion");

-- CreateIndex
CREATE UNIQUE INDEX "CatPlantilla_edicionId_profesionId_orden_key" ON "CatPlantilla"("edicionId", "profesionId", "orden");

-- CreateIndex
CREATE INDEX "ResolucionFiscal_conceptoId_supuesto_idx" ON "ResolucionFiscal"("conceptoId", "supuesto");

-- CreateIndex
CREATE INDEX "BitacoraCatalogo_fecha_idx" ON "BitacoraCatalogo"("fecha");

-- CreateIndex
CREATE INDEX "ConceptoPersonal_profesionalId_idx" ON "ConceptoPersonal"("profesionalId");

-- CreateIndex
CREATE INDEX "ConceptoPersonal_profesionalId_conceptoId_idx" ON "ConceptoPersonal"("profesionalId", "conceptoId");

-- CreateIndex
CREATE INDEX "ConceptoPersonal_articuloId_idx" ON "ConceptoPersonal"("articuloId");

-- CreateIndex
CREATE INDEX "Articulo_profesionalId_estado_idx" ON "Articulo"("profesionalId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "Articulo_profesionalId_gtin_key" ON "Articulo"("profesionalId", "gtin");

-- CreateIndex
CREATE INDEX "ArticuloProveedor_articuloId_idx" ON "ArticuloProveedor"("articuloId");

-- CreateIndex
CREATE UNIQUE INDEX "ArticuloProveedor_profesionalId_llave_key" ON "ArticuloProveedor"("profesionalId", "llave");

-- CreateIndex
CREATE UNIQUE INDEX "CompraXml_profesionalId_uuid_key" ON "CompraXml"("profesionalId", "uuid");

-- CreateIndex
CREATE INDEX "RenglonCompra_profesionalId_lote_idx" ON "RenglonCompra"("profesionalId", "lote");

-- CreateIndex
CREATE UNIQUE INDEX "RenglonCompra_compraId_indice_key" ON "RenglonCompra"("compraId", "indice");

-- CreateIndex
CREATE INDEX "SolicitudRevision_profesionalId_idx" ON "SolicitudRevision"("profesionalId");

-- CreateIndex
CREATE INDEX "SolicitudRevision_estado_idx" ON "SolicitudRevision"("estado");

-- AddForeignKey
ALTER TABLE "CatFuente" ADD CONSTRAINT "CatFuente_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatProfesion" ADD CONSTRAINT "CatProfesion_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatPerfil" ADD CONSTRAINT "CatPerfil_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatConcepto" ADD CONSTRAINT "CatConcepto_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatConcepto" ADD CONSTRAINT "CatConcepto_edicionId_perfilId_fkey" FOREIGN KEY ("edicionId", "perfilId") REFERENCES "CatPerfil"("edicionId", "perfilId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatProducto" ADD CONSTRAINT "CatProducto_edicionId_conceptoId_fkey" FOREIGN KEY ("edicionId", "conceptoId") REFERENCES "CatConcepto"("edicionId", "conceptoId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatOpcion" ADD CONSTRAINT "CatOpcion_edicionId_conceptoId_fkey" FOREIGN KEY ("edicionId", "conceptoId") REFERENCES "CatConcepto"("edicionId", "conceptoId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatPlantilla" ADD CONSTRAINT "CatPlantilla_edicionId_profesionId_fkey" FOREIGN KEY ("edicionId", "profesionId") REFERENCES "CatProfesion"("edicionId", "profesionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatPlantilla" ADD CONSTRAINT "CatPlantilla_edicionId_conceptoId_fkey" FOREIGN KEY ("edicionId", "conceptoId") REFERENCES "CatConcepto"("edicionId", "conceptoId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatInsumo" ADD CONSTRAINT "CatInsumo_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CatRegla" ADD CONSTRAINT "CatRegla_edicionId_fkey" FOREIGN KEY ("edicionId") REFERENCES "EdicionCatalogo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoPersonal" ADD CONSTRAINT "ConceptoPersonal_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoPersonal" ADD CONSTRAINT "ConceptoPersonal_articuloId_fkey" FOREIGN KEY ("articuloId") REFERENCES "Articulo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoPersonal" ADD CONSTRAINT "ConceptoPersonal_maestroId_fkey" FOREIGN KEY ("maestroId") REFERENCES "ConceptoMaestro"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Articulo" ADD CONSTRAINT "Articulo_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticuloProveedor" ADD CONSTRAINT "ArticuloProveedor_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticuloProveedor" ADD CONSTRAINT "ArticuloProveedor_articuloId_fkey" FOREIGN KEY ("articuloId") REFERENCES "Articulo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompraXml" ADD CONSTRAINT "CompraXml_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenglonCompra" ADD CONSTRAINT "RenglonCompra_compraId_fkey" FOREIGN KEY ("compraId") REFERENCES "CompraXml"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RenglonCompra" ADD CONSTRAINT "RenglonCompra_articuloId_fkey" FOREIGN KEY ("articuloId") REFERENCES "Articulo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudRevision" ADD CONSTRAINT "SolicitudRevision_profesionalId_fkey" FOREIGN KEY ("profesionalId") REFERENCES "Profesional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudRevision" ADD CONSTRAINT "SolicitudRevision_conceptoPersonalId_fkey" FOREIGN KEY ("conceptoPersonalId") REFERENCES "ConceptoPersonal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SolicitudRevision" ADD CONSTRAINT "SolicitudRevision_articuloId_fkey" FOREIGN KEY ("articuloId") REFERENCES "Articulo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConceptoFactura" ADD CONSTRAINT "ConceptoFactura_conceptoId_fkey" FOREIGN KEY ("conceptoId") REFERENCES "ConceptoPersonal"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ───────── Datos: del catálogo anterior al catálogo por ediciones ─────────

-- Profesión: de la clave anterior al profesion_id del catálogo
UPDATE "Profesional" SET "profesion" = CASE "profesion"
  WHEN 'podologia' THEN 'POD' WHEN 'nutricion' THEN 'NUT' WHEN 'psicologia' THEN 'PSI'
  WHEN 'psiquiatria' THEN 'PSQ' WHEN 'fisioterapia' THEN 'FIS' WHEN 'terapia-ocupacional' THEN 'TOC'
  WHEN 'terapia-lenguaje' THEN 'TLG' WHEN 'medicina-general' THEN 'MGE' WHEN 'medico-especialista' THEN 'MES'
  WHEN 'oftalmologia' THEN 'OFT' WHEN 'odontologia' THEN 'ODO' WHEN 'optometria' THEN 'OPT'
  WHEN 'enfermeria' THEN 'ENF' WHEN 'laboratorio' THEN 'LAB' WHEN 'imagenologia' THEN 'IMG'
  WHEN 'audiologia' THEN 'AUD' ELSE "profesion" END;

-- Cada concepto de la cuenta apunta al ID estable: la fila de la hoja anterior es la fila de origen (C002 = fila 2)
UPDATE "ConceptoPersonal" c SET "conceptoId" = 'C' || lpad(m."fila"::text, 3, '0')
FROM "ConceptoMaestro" m WHERE c."maestroId" = m."id";
UPDATE "ConceptoFactura" r SET "conceptoRef" = 'C' || lpad(m."fila"::text, 3, '0')
FROM "ConceptoPersonal" c JOIN "ConceptoMaestro" m ON c."maestroId" = m."id" WHERE r."conceptoId" = c."id";

-- Lo que iba «dentro del servicio» ahora son insumos, no conceptos
UPDATE "ConceptoPersonal" SET "conceptoId" = NULL, "activo" = false WHERE "tipo" = 'PARTE_DEL_SERVICIO';

UPDATE "ConceptoPersonal" SET "favorito" = "frecuente";
-- Antes 0 quería decir «sin precio»
UPDATE "ConceptoPersonal" SET "precio" = NULL WHERE "precio" = 0;

-- Productos concretos del catálogo anterior (clave elegida por nombre): pasan a ser artículos que se
-- confirman con una pregunta; no se dan por identificados.
INSERT INTO "Articulo" ("id", "profesionalId", "conceptoId", "nombre", "unidadVenta", "claveSat", "estado", "motivo", "evidencia", "actualizado")
SELECT 'mig' || c."id", c."profesionalId", c."conceptoId", c."nombre", c."unidad", c."claveSat", 'PREGUNTA',
       'Viene del catálogo anterior: confirma qué es para poder facturarlo.',
       jsonb_build_array(jsonb_build_object('tipo', 'CATALOGO_ANTERIOR', 'detalle', 'clave elegida por nombre: ' || c."claveSat")), CURRENT_TIMESTAMP
FROM "ConceptoPersonal" c
WHERE c."tipo" = 'PRODUCTO' AND c."claveSat" IS NOT NULL;
UPDATE "ConceptoPersonal" SET "articuloId" = 'mig' || "id" WHERE "tipo" = 'PRODUCTO' AND "claveSat" IS NOT NULL;

-- Productos propios sin concepto del catálogo: expediente para clasificarlos; no se facturan mientras tanto
INSERT INTO "SolicitudRevision" ("id", "profesionalId", "conceptoPersonalId", "articuloId", "tipo", "descripcion", "motivo", "datos")
SELECT 'mig' || c."id", c."profesionalId", c."id", c."articuloId", 'CONCEPTO_NUEVO', c."nombre",
       'Producto agregado antes del catálogo por ediciones, sin familia del catálogo.',
       jsonb_build_object('tipo', c."tipo", 'claveSat', c."claveSat", 'unidad', c."unidad", 'ivaAnterior', c."iva")
FROM "ConceptoPersonal" c WHERE c."conceptoId" IS NULL AND c."tipo" <> 'PARTE_DEL_SERVICIO';
UPDATE "Articulo" a SET "estado" = 'REVISION', "motivo" = 'Sin familia del catálogo: lo revisa Fissa.' WHERE a."conceptoId" IS NULL;

-- Lo fiscal sale del catálogo vigente y del artículo; el concepto de la cuenta solo conserva la unidad de venta
UPDATE "ConceptoPersonal" SET "claveSat" = NULL, "unidad" = NULL WHERE "tipo" = 'SERVICIO';
UPDATE "ConceptoPersonal" SET "claveSat" = NULL WHERE "tipo" = 'PRODUCTO';

ALTER TABLE "ConceptoPersonal" DROP COLUMN "tipo", DROP COLUMN "iva", DROP COLUMN "frecuente";
