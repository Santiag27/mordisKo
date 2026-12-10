import { db } from "./db.js";

export async function guardarProducto(datos, componentes = []) {
  await db.transaction("rw", db.productos, db.componentesCombo, async () => {
    let id = datos.id;
    if (id) {
      await db.productos.update(id, datos);
    } else {
      id = await db.productos.add(datos);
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
