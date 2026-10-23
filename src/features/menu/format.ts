// Precios en CLP: enteros, formato chileno con separador de miles y sin decimales.
const formatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});
export function formatClp(amount: number): string {
  return formatter.format(amount);
}
