import { db } from "./db.js";
import { fechaHoy } from "./fechas.js";

// Todos los cambios, del más antiguo al más reciente
export const listaSalarios = () => db.salarios.orderBy("desde").toArray();

// Guarda el salario desde hoy. Si ya lo cambiaste hoy, lo corrige.
export async function cambiarSalario(valor) {
  const hoy = fechaHoy();
  const existente = await db.salarios.where("desde").equals(hoy).first();
  if (existente) await db.salarios.update(existente.id, { valor });
  else await db.salarios.add({ desde: hoy, valor });
}

// Salario que regía en una fecha (lista ya ordenada). Antes del primero: 0
export function salarioDeDia(lista, fecha) {
  let valor = 0;
  for (const s of lista) if (s.desde <= fecha) valor = s.valor;
  return valor;
}
