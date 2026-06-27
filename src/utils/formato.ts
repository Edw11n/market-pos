/** Formato colombiano: 1234567 → "1.234.567" */
export const fmtCOP = (n: number): string =>
  Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Con símbolo: "$ 1.234.567" */
export const fmtCOPSimbolo = (n: number): string => `$ ${fmtCOP(n)}`;

/** Porcentaje con 1 decimal: 23.4567 → "23.5%" */
export const fmtPct = (n: number): string => `${n.toFixed(1)}%`;
