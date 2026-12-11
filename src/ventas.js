import { db } from "./db.js";

function sumar(mapa, id, cantidad) {
  mapa.set(id, (mapa.get(id) ?? 0) + cantidad);
}

// lineas: [{ productoId, cantidad }]   metodoPago: 'efectivo' | 'transferencia'
export function registrarVenta(lineas, metodoPago) {
  return db.transaction(
    "rw",
    db.productos,
    db.componentesCombo,
    db.ventas,
    db.itemsVenta,
    async () => {
      const consumo = new Map(); // productoId simple -> unidades a descontar
      const items = [];
      let total = 0;

      // 1. Precio y consumo, leídos de la base de datos
      for (const { productoId, cantidad } of lineas) {
        const p = await db.productos.get(productoId);
        total += p.precio * cantidad;
        items.push({ productoId, cantidad, precioUnitario: p.precio });

        if (p.esCombo) {
          const comps = await db.componentesCombo
            .where("comboId")
            .equals(productoId)
            .toArray();
          for (const c of comps)
            sumar(consumo, c.productoId, c.cantidad * cantidad);
        } else {
          sumar(consumo, productoId, cantidad);
        }
      }

      // 2. Validar TODO antes de descontar nada
      const productos = new Map();
      for (const [pid, necesita] of consumo) {
        const p = await db.productos.get(pid);
        if ((p?.stock ?? 0) < necesita)
          throw new Error(`No alcanza el inventario de ${p?.nombre}`);
        productos.set(pid, p);
      }

      // 3. Descontar del inventario
      for (const [pid, necesita] of consumo) {
        await db.productos.update(pid, {
          stock: productos.get(pid).stock - necesita,
        });
      }

      // 4. Guardar la venta y sus items
      const ventaId = await db.ventas.add({
        fecha: Date.now(),
        total,
        metodoPago,
        anulada: 0,
        consumo: [...consumo].map(([productoId, cantidad]) => ({
          productoId,
          cantidad,
        })),
      });
      await db.itemsVenta.bulkAdd(items.map((i) => ({ ...i, ventaId })));
      return ventaId;
    },
  );
}

export function anularVenta(ventaId) {
  return db.transaction("rw", db.ventas, db.productos, async () => {
    const venta = await db.ventas.get(ventaId);
    if (!venta || venta.anulada) return;

    // Devuelve al inventario exactamente lo que se descontó al vender
    for (const { productoId, cantidad } of venta.consumo) {
      const p = await db.productos.get(productoId);
      if (p) await db.productos.update(productoId, { stock: (p.stock ?? 0) + cantidad });
    }
    await db.ventas.update(ventaId, { anulada: 1 });
  });
}
