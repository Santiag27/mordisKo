import Dexie from "dexie";

export const db = new Dexie("mordisko");

db.version(1).stores({
  productos: "++id, nombre, activo",
  componentesCombo: "++id, comboId, productoId",
  jornadas: "++id, fecha, estado",
  stockJornada: "++id, jornadaId, productoId, [jornadaId+productoId]",
  ventas: "++id, jornadaId, fecha, metodoPago, anulada",
  itemsVenta: "++id, ventaId, productoId",
});
