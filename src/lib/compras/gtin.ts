// Códigos de barras GTIN-8, 12, 13 y 14. Se guardan como texto (con sus ceros iniciales).
// Un GTIN válido solo dice que el número está bien formado: no acredita qué producto es ni su clave.

export type ResultadoGtin = { valido: true; gtin: string } | { valido: false; error: string };

export function digitoGtin(sinDigito: string): number {
  const suma = [...sinDigito].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10;
}

export function validarGtin(entrada: string): ResultadoGtin {
  const gtin = entrada.trim();
  if (!/^\d+$/.test(gtin)) return { valido: false, error: "Solo lleva números." };
  if (![8, 12, 13, 14].includes(gtin.length)) return { valido: false, error: "Un código de barras tiene 8, 12, 13 o 14 dígitos." };
  if (/^0+$/.test(gtin)) return { valido: false, error: "El código no puede ser solo ceros." };
  if (digitoGtin(gtin.slice(0, -1)) !== Number(gtin.at(-1))) return { valido: false, error: "El dígito verificador no coincide: revisa que se haya leído completo." };
  return { valido: true, gtin };
}
