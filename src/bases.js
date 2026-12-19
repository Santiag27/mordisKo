import { db } from "./db.js";

// Base de caja de un día (0 si no se escribió)
export async function baseDelDia(fecha) {
  return (await db.bases.get(fecha))?.valor ?? 0;
}

// Guarda o corrige la base de un día. Con 0 se borra el registro.
export async function guardarBase(fecha, valor) {
  if (valor === 0) await db.bases.delete(fecha);
  else await db.bases.put({ fecha, valor });
}

// Suma de las bases escritas entre dos fechas (inclusive)
export async function baseEnRango(desde, hasta) {
  const filas = await db.bases.where("fecha").between(desde, hasta, true, true).toArray();
  return filas.reduce((suma, b) => suma + b.valor, 0);
}
