import { db } from "./db.js";

// Fecha LOCAL en formato YYYY-MM-DD
export function fechaHoy() {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

// cantidades: { [productoId]: cantidadInicial }
export function abrirJornada(cantidades) {
  return db.transaction("rw", db.jornadas, db.stockJornada, async () => {
    const abierta = await db.jornadas.where("estado").equals("abierta").first();
    if (abierta) throw new Error("Ya hay una jornada abierta");

    const jornadaId = await db.jornadas.add({
      fecha: fechaHoy(),
      estado: "abierta",
      abiertaEn: Date.now(),
    });
    await db.stockJornada.bulkAdd(
      Object.entries(cantidades).map(([productoId, cant]) => ({
        jornadaId,
        productoId: Number(productoId),
        cantidadInicial: cant,
        cantidadActual: cant,
      })),
    );
    return jornadaId;
  });
}

export function cerrarJornada(id) {
  return db.jornadas.update(id, { estado: "cerrada", cerradaEn: Date.now() });
}

export function agregarStock(jornadaId, productoId, cantidad) {
  return db.transaction("rw", db.stockJornada, async () => {
    const fila = await db.stockJornada
      .where("[jornadaId+productoId]")
      .equals([jornadaId, productoId])
      .first();

    if (fila) {
      await db.stockJornada.update(fila.id, {
        cantidadInicial: fila.cantidadInicial + cantidad,
        cantidadActual: fila.cantidadActual + cantidad,
      });
    } else {
      await db.stockJornada.add({
        jornadaId,
        productoId,
        cantidadInicial: cantidad,
        cantidadActual: cantidad,
      });
    }
  });
}
