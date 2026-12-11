import { db } from "./db.js";

export async function guardarProducto(datos, componentes = []) {
  // El inventario solo se cambia desde la sección Inventario, nunca desde aquí
  const resto = { ...datos };
  delete resto.stock;
  await db.transaction("rw", db.productos, db.componentesCombo, async () => {
    let id = resto.id;
    if (id) {
      await db.productos.update(id, resto);
    } else {
      id = await db.productos.add({ ...resto, stock: 0 });
    }
    // Se reemplazan los componentes completos: más simple que compararlos uno a uno
    await db.componentesCombo.where("comboId").equals(id).delete();
    if (datos.esCombo) {
      await db.componentesCombo.bulkAdd(
        componentes.map((c) => ({
          comboId: id,
          productoId: c.productoId,
          cantidad: c.cantidad,
        })),
      );
    }
  });
}

export function cambiarActivo(id, activo) {
  return db.productos.update(id, { activo });
}

export function eliminarProducto(id) {
  return db.transaction(
    "rw",
    db.productos,
    db.componentesCombo,
    db.movimientos,
    db.itemsVenta,
    db.ventas,
    async () => {
      const p = await db.productos.get(id);
      if (!p) return { ok: true };

      // 1. ¿Forma parte de algún combo?
      const enCombos = await db.componentesCombo
        .where("productoId")
        .equals(id)
        .toArray();
      if (enCombos.length) {
        const combos = await db.productos.bulkGet([
          ...new Set(enCombos.map((c) => c.comboId)),
        ]);
        return {
          ok: false,
          motivo: "combo",
          combos: combos.filter(Boolean).map((c) => c.nombre),
        };
      }

      // 2. ¿Tiene ventas? Directas, o consumidas dentro de un combo
      const vendidoDirecto = await db.itemsVenta
        .where("productoId")
        .equals(id)
        .count();
      const ventas = await db.ventas.toArray();
      const vendidoEnCombo = ventas.some((v) =>
        v.consumo?.some((c) => c.productoId === id),
      );
      if (vendidoDirecto > 0 || vendidoEnCombo)
        return { ok: false, motivo: "ventas" };

      // 3. Sin historial: se borra todo lo que dependía de él
      await db.movimientos.where("productoId").equals(id).delete();
      await db.componentesCombo.where("comboId").equals(id).delete();
      await db.productos.delete(id);
      return { ok: true };
    },
  );
}
