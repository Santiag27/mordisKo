import { db } from "./db.js";

// Registro de salidas, de la más reciente a la más antigua
export const listaSalidas = () =>
  db.salidas.orderBy("fecha").reverse().toArray();

// Dinero total generado (efectivo + transferencia, sin ventas anuladas) menos
// lo retirado (sin salidas anuladas). Las salidas no tocan la ganancia neta.
export async function dineroDisponible() {
  const ventas = await db.ventas.toArray();
  const salidas = await db.salidas.toArray();
  const generado = ventas
    .filter((v) => !v.anulada)
    .reduce((suma, v) => suma + v.total, 0);
  const retirado = salidas
    .filter((s) => !s.anulada)
    .reduce((suma, s) => suma + s.monto, 0);
  return { generado, retirado, disponible: generado - retirado };
}

export async function registrarSalida(monto, motivo) {
  if (!Number.isInteger(monto) || monto <= 0)
    throw new Error("El monto debe ser un número mayor a 0");
  if (!motivo || !motivo.trim()) throw new Error("Escribe para qué es");
  return db.salidas.add({
    fecha: Date.now(),
    monto,
    motivo: motivo.trim(),
    anulada: 0,
  });
}

// No se borra: queda en el registro marcada como anulada
export const anularSalida = (id) => db.salidas.update(id, { anulada: 1 });
