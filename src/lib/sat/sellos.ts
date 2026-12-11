// Revisión de los sellos digitales (CSD) antes de mandarlos al proveedor de timbrado.
// Todo ocurre en memoria: Fissa nunca guarda el .key ni su contraseña.
import { createPrivateKey, createPublicKey, X509Certificate, type KeyObject } from "node:crypto";

export type DatosSellos = {
  rfc: string;
  nombre: string | null;
  noCertificado: string;
  desde: Date;
  vence: Date;
};

export class ErrorSellos extends Error {
  constructor(
    public codigo:
      | "cer-invalido"
      | "key-invalido"
      | "contrasena"
      | "no-coinciden"
      | "es-efirma"
      | "vencido"
      | "aun-no-vigente"
      | "otro-rfc",
    mensaje: string,
  ) {
    super(mensaje);
  }
}

const MAX_BYTES = 20_000;

/** Bits de «keyUsage» (OID 2.5.29.15) leídos del DER del certificado. */
function usoDeLlave(der: Buffer): number | null {
  const oid = Buffer.from([0x06, 0x03, 0x55, 0x1d, 0x0f]);
  let i = der.indexOf(oid);
  if (i < 0) return null;
  i += oid.length;
  if (der[i] === 0x01) i += 3; // critical BOOLEAN
  if (der[i] !== 0x04) return null; // OCTET STRING
  i += 2;
  if (der[i] !== 0x03) return null; // BIT STRING
  return der[i + 3] ?? null; // tag, largo, bits sin usar, primer byte
}

/** El número de certificado del SAT es el número de serie leído como texto ASCII. */
function numeroCertificado(serieHex: string): string {
  const hex = serieHex.length % 2 ? `0${serieHex}` : serieHex;
  const ascii = Buffer.from(hex, "hex").toString("latin1");
  return /^\d{20}$/.test(ascii) ? ascii : serieHex;
}

function campo(sujeto: string, nombre: string): string | null {
  const linea = sujeto.split("\n").find((l) => l.startsWith(`${nombre}=`));
  return linea ? linea.slice(nombre.length + 1).trim() : null;
}

export function leerCertificado(cer: Buffer): { certificado: X509Certificate; datos: DatosSellos } {
  if (cer.length === 0 || cer.length > MAX_BYTES) {
    throw new ErrorSellos("cer-invalido", "El archivo .cer no parece un certificado del SAT.");
  }
  let certificado: X509Certificate;
  try {
    certificado = new X509Certificate(cer);
  } catch {
    throw new ErrorSellos("cer-invalido", "No pudimos leer el archivo .cer. Asegúrate de subir el certificado de tu sello digital.");
  }
  const unico = campo(certificado.subject, "x500UniqueIdentifier") ?? "";
  const rfc = unico.split("/")[0].trim().toUpperCase();
  if (!rfc) throw new ErrorSellos("cer-invalido", "El certificado no trae un RFC. ¿Es un certificado del SAT?");

  const bits = usoDeLlave(certificado.raw);
  // La e.firma permite cifrar datos o acordar llaves; el sello digital (CSD) solo firma.
  if (bits !== null && (bits & 0x10 || bits & 0x08)) {
    throw new ErrorSellos(
      "es-efirma",
      "Subiste tu e.firma (FIEL). Para facturar se usa el Certificado de Sello Digital (CSD), que se tramita en el portal del SAT con tu e.firma.",
    );
  }
  return {
    certificado,
    datos: {
      rfc,
      nombre: campo(certificado.subject, "CN") ?? campo(certificado.subject, "name"),
      noCertificado: numeroCertificado(certificado.serialNumber),
      desde: new Date(certificado.validFrom),
      vence: new Date(certificado.validTo),
    },
  };
}

export function leerLlave(key: Buffer, contrasena: string): KeyObject {
  if (key.length === 0 || key.length > MAX_BYTES) {
    throw new ErrorSellos("key-invalido", "El archivo .key no parece una llave privada del SAT.");
  }
  try {
    return createPrivateKey({ key, format: "der", type: "pkcs8", passphrase: contrasena });
  } catch (e) {
    const msg = String((e as Error).message ?? "");
    if (/bad decrypt|passphrase|decrypt/i.test(msg)) {
      throw new ErrorSellos("contrasena", "La contraseña de la llave privada no es correcta.");
    }
    throw new ErrorSellos("key-invalido", "No pudimos leer el archivo .key. Asegúrate de subir la llave de tu sello digital.");
  }
}

/** Revisa .cer + .key + contraseña y que pertenezcan al RFC del profesional. */
export function revisarSellos(entrada: { cer: Buffer; key: Buffer; contrasena: string; rfc: string; ahora?: Date }): DatosSellos {
  const { certificado, datos } = leerCertificado(entrada.cer);
  const llave = leerLlave(entrada.key, entrada.contrasena);

  const publica = (k: KeyObject) => k.export({ type: "spki", format: "der" });
  if (!publica(createPublicKey(llave)).equals(publica(certificado.publicKey))) {
    throw new ErrorSellos("no-coinciden", "El .key no corresponde a este .cer. Sube los dos archivos del mismo sello digital.");
  }
  const ahora = entrada.ahora ?? new Date();
  if (datos.vence <= ahora) {
    throw new ErrorSellos(
      "vencido",
      `Este sello digital venció el ${datos.vence.toLocaleDateString("es-MX", { timeZone: "UTC" })}. Tramita uno nuevo en el portal del SAT.`,
    );
  }
  if (datos.desde > ahora) throw new ErrorSellos("aun-no-vigente", "Este sello digital todavía no entra en vigor.");
  if (datos.rfc !== entrada.rfc.toUpperCase()) {
    throw new ErrorSellos("otro-rfc", `Este sello es del RFC ${datos.rfc}, pero tu RFC es ${entrada.rfc}.`);
  }
  return datos;
}
