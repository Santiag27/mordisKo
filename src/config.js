// Desde esta cantidad hacia abajo se avisa "Stock bajo"
export const STOCK_BAJO = 5;

// Grupos de la pantalla Vender, en el orden en que aparecen los botones.
// Para agregar o quitar un grupo, edita esta lista.
export const GRUPOS = [
  "Empanadas",
  "Perro",
  "Picada",
  "Bebidas",
  "Combos",
  "Adicionales",
];
export const GRUPO_COMBOS = "Combos";
export const SIN_GRUPO = "Otros";

// Los que se eligen a mano: "Combos" se asigna solo a los productos combo
export const GRUPOS_ELEGIBLES = GRUPOS.filter((g) => g !== GRUPO_COMBOS);

// En qué grupo está un producto
export function grupoDe(p) {
  if (p.esCombo === 1) return GRUPO_COMBOS;
  return GRUPOS_ELEGIBLES.includes(p.grupo) ? p.grupo : SIN_GRUPO;
}
