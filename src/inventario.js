import { db } from "./db.js";

// Suma unidades al inventario de un producto simple
export async function agregarInventario(productoId, cantidad) {
  if (!Number.isInteger(cantidad) || cantidad <= 0)
    throw new Error("La cantidad debe ser un número entero mayor a 0");
  return db.transaction("rw", db.productos, db.movimientos, async () => {
    const p = await db.productos.get(productoId);
    if (!p) throw new Error("El producto no existe");
    if (p.esCombo) throw new Error("Los combos no llevan inventario propio");

    await db.productos.update(productoId, { stock: (p.stock ?? 0) + cantidad });
    await db.movimientos.add({
      productoId,
      tipo: "entrada",
      cantidad,
      fecha: Date.now(),
    });
  });
}

// Corrige el inventario a una cantidad exacta (conteo físico, daños, etc.)
export async function corregirInventario(productoId, nuevaCantidad) {
  if (!(nuevaCantidad >= 0) || !Number.isInteger(nuevaCantidad))
    throw new Error("La cantidad debe ser un número entero de 0 o más");
  return db.transaction("rw", db.productos, db.movimientos, async () => {
    const p = await db.productos.get(productoId);
    if (!p) throw new Error("El producto no existe");
    const antes = p.stock ?? 0;
    if (antes === nuevaCantidad) return;

    await db.productos.update(productoId, { stock: nuevaCantidad });
    await db.movimientos.add({
      productoId,
      tipo: "correccion",
      cantidad: nuevaCantidad - antes, // positiva o negativa
      fecha: Date.now(),
    });
  });
}
