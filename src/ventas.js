import { db } from "./db.js";

function sumar(mapa, id, cantidad) {
  mapa.set(id, (mapa.get(id) ?? 0) + cantidad);
}

// lineas: [{ productoId, cantidad }]   metodoPago: 'efectivo' | 'transferencia'
export function registrarVenta(jornadaId, lineas, metodoPago) {
  return db.transaction(
    "rw",
    db.productos,
    db.componentesCombo,
    db.stockJornada,
    db.ventas,
    db.itemsVenta,
    async () => {
      const consumo = new Map(); // productoId simple -> unidades que se van a descontar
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

      // 2. Validar y descontar stock
      for (const [pid, necesita] of consumo) {
        const fila = await db.stockJornada
          .where("[jornadaId+productoId]")
          .equals([jornadaId, pid])
          .first();
        if (!fila || fila.cantidadActual < necesita) {
          const p = await db.productos.get(pid);
          throw new Error(`No alcanza el stock de ${p.nombre}`);
        }
        await db.stockJornada.update(fila.id, {
          cantidadActual: fila.cantidadActual - necesita,
        });
      }

      // 3. Guardar la venta y sus items
      const ventaId = await db.ventas.add({
        jornadaId,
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
  return db.transaction("rw", db.ventas, db.stockJornada, async () => {
    const venta = await db.ventas.get(ventaId);
    if (!venta || venta.anulada) return;

    for (const { productoId, cantidad } of venta.consumo) {
      const fila = await db.stockJornada
        .where("[jornadaId+productoId]")
        .equals([venta.jornadaId, productoId])
        .first();
      await db.stockJornada.update(fila.id, {
        cantidadActual: fila.cantidadActual + cantidad,
      });
    }
    await db.ventas.update(ventaId, { anulada: 1 });
  });
}
