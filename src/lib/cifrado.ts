import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Cifra con AES-256-GCM las llaves de FacturAPI de cada profesional antes de guardarlas.
// Formato: v1:<iv>:<tag>:<datos>, todo en base64.

function llave(): Buffer {
  const b64 = process.env.CIFRADO_LLAVE;
  const k = b64 ? Buffer.from(b64, "base64") : Buffer.alloc(0);
  if (k.length !== 32) throw new Error("CIFRADO_LLAVE debe ser de 32 bytes en base64 (openssl rand -base64 32)");
  return k;
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", llave(), iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), datos.toString("base64")].join(":");
}

export function descifrar(cifrado: string): string {
  const [v, iv, tag, datos] = cifrado.split(":");
  if (v !== "v1" || !iv || !tag || !datos) throw new Error("Formato de cifrado desconocido");
  const d = createDecipheriv("aes-256-gcm", llave(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(datos, "base64")), d.final()]).toString("utf8");
}
