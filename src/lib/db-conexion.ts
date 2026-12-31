/**
 * Supabase (al publicar) cifra la conexión con un certificado de su propia autoridad, que Node no trae: con TLS
 * estricto la conexión falla. Ahí se cifra sin verificar la cadena, salvo que la dirección diga su propio sslmode.
 * En tu computadora (localhost) no cambia nada.
 */
export function opcionesDeConexion(url: string): { connectionString: string; ssl?: { rejectUnauthorized: boolean } } {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    return { connectionString: url };
  }
  const deSupabase = host.endsWith(".supabase.com") || host.endsWith(".supabase.co");
  if (!deSupabase || /[?&]sslmode=/.test(url)) return { connectionString: url };
  return { connectionString: url, ssl: { rejectUnauthorized: false } };
}
