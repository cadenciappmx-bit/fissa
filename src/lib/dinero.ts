export const formatoPesos = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

export function pesos(n: number | { toString(): string }): string {
  return formatoPesos.format(Number(n.toString()));
}
