import { db } from "./db.js";
import { registrarVenta } from "./ventas.js";

// Pedidos abiertos (sin cobrar), del más antiguo al más reciente
export const listaPedidos = () => db.pedidos.orderBy("id").toArray();

// Crea un pedido vacío. Su número es el menor libre entre los abiertos:
// Pedido 1, Pedido 2... y si el 1 ya se cobró, el siguiente nuevo vuelve a ser el 1.
export function crearPedido() {
  return db.transaction("rw", db.pedidos, async () => {
    const usados = new Set((await db.pedidos.toArray()).map((p) => p.numero));
    let numero = 1;
    while (usados.has(numero)) numero++;
    return db.pedidos.add({ numero, items: {}, creado: Date.now() });
  });
}

// Suma o resta unidades de un producto en un pedido. Es atómico, así que dos
// toques seguidos muy rápidos no se pisan.
export function cambiarCantidad(pedidoId, productoId, delta) {
  return db.pedidos
    .where(":id")
    .equals(pedidoId)
    .modify((p) => {
      const n = (p.items[productoId] ?? 0) + delta;
      if (n > 0) p.items[productoId] = n;
      else delete p.items[productoId];
    });
}

export const descartarPedido = (pedidoId) => db.pedidos.delete(pedidoId);

// Cobra el pedido: registra la venta y cierra el pedido en una sola operación.
// Si algo falla (por ejemplo no alcanza el inventario), el pedido sigue abierto.
export function cobrarPedido(pedidoId, metodoPago) {
  return db.transaction(
    "rw",
    db.pedidos,
    db.productos,
    db.componentesCombo,
    db.ventas,
    db.itemsVenta,
    async () => {
      const pedido = await db.pedidos.get(pedidoId);
      if (!pedido) throw new Error("Ese pedido ya no existe");
      const lineas = Object.entries(pedido.items).map(([id, cantidad]) => ({
        productoId: Number(id),
        cantidad,
      }));
      if (lineas.length === 0) throw new Error("El pedido está vacío");
      const ventaId = await registrarVenta(lineas, metodoPago);
      await db.pedidos.delete(pedidoId);
      return ventaId;
    },
  );
}
