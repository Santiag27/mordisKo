import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import { agregarInventario, corregirInventario } from "../src/inventario.js";
import { guardarProducto, eliminarProducto } from "../src/productos.js";
import { registrarVenta, anularVenta } from "../src/ventas.js";
import { crearCatalogo, llenar, stockDe, PRECIOS } from "./comun.js";

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
after(async () => {
  await db.delete();
});

test("1. Un producto nuevo empieza con inventario 0 y no se puede vender", async () => {
  const { empanada } = await crearCatalogo();
  assert.equal(await stockDe(empanada), 0);
  await assert.rejects(
    () => registrarVenta([{ productoId: empanada, cantidad: 1 }], "efectivo"),
    /No alcanza el inventario de Empanada/,
  );
});

test("2. Agregar inventario varias veces va sumando y deja movimientos", async () => {
  const { empanada, combo } = await crearCatalogo();
  await agregarInventario(empanada, 10);
  await agregarInventario(empanada, 5);
  assert.equal(await stockDe(empanada), 15);

  const movs = await db.movimientos.where("productoId").equals(empanada).toArray();
  assert.deepEqual(movs.map((m) => [m.tipo, m.cantidad]), [["entrada", 10], ["entrada", 5]]);

  await assert.rejects(() => agregarInventario(empanada, 0), /entero mayor a 0/);
  await assert.rejects(() => agregarInventario(combo, 3), /combos no llevan/);
});

test("3. Vender 1 empanada baja el inventario a 9", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 10);
  const id = await registrarVenta([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  assert.equal(await stockDe(cat.empanada), 9);
  const v = await db.ventas.get(id);
  assert.equal(v.total, PRECIOS.empanada);
  assert.equal(v.metodoPago, "efectivo");
  assert.equal(v.anulada, 0);
});

test("4. Pedido con varios productos y combo: total e inventario correctos", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 10);
  const id = await registrarVenta(
    [
      { productoId: cat.empanada, cantidad: 2 },
      { productoId: cat.papas, cantidad: 1 },
      { productoId: cat.combo, cantidad: 1 },
    ],
    "transferencia",
  );
  assert.equal((await db.ventas.get(id)).total, 12000);
  assert.equal(await stockDe(cat.empanada), 7); // 2 sueltas + 1 del combo
  assert.equal(await stockDe(cat.papas), 9);
  assert.equal(await stockDe(cat.gaseosa), 9);
});

test("5. Al llegar a 0 se bloquea la venta y no se descuenta nada a medias", async () => {
  const cat = await crearCatalogo();
  await agregarInventario(cat.empanada, 2);
  await agregarInventario(cat.gaseosa, 5);
  await registrarVenta([{ productoId: cat.empanada, cantidad: 2 }], "efectivo");
  assert.equal(await stockDe(cat.empanada), 0);

  // El combo necesita una empanada que ya no hay: falla y la gaseosa NO se toca
  await assert.rejects(
    () => registrarVenta([{ productoId: cat.combo, cantidad: 1 }], "efectivo"),
    /No alcanza el inventario de Empanada/,
  );
  assert.equal(await stockDe(cat.gaseosa), 5);
});

test("6. Anular una venta devuelve las unidades al inventario", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 10);
  const id = await registrarVenta([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  await anularVenta(id);
  assert.equal(await stockDe(cat.empanada), 10);
  assert.equal((await db.ventas.get(id)).anulada, 1);

  await anularVenta(id); // anular dos veces no duplica la devolución
  assert.equal(await stockDe(cat.empanada), 10);
});

test("7. Anular combo tras editarlo devuelve lo descontado originalmente", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 10);
  const id = await registrarVenta([{ productoId: cat.combo, cantidad: 1 }], "efectivo");

  await guardarProducto(
    { id: cat.combo, nombre: "Combo Empanada + Gaseosa", precio: PRECIOS.combo, activo: 1, esCombo: 1 },
    [
      { productoId: cat.empanada, cantidad: 2 },
      { productoId: cat.papas, cantidad: 1 },
    ],
  );
  await anularVenta(id);

  assert.equal(await stockDe(cat.empanada), 10);
  assert.equal(await stockDe(cat.gaseosa), 10);
  assert.equal(await stockDe(cat.papas), 10);
});

test("8. Editar un producto no cambia su inventario", async () => {
  const cat = await crearCatalogo();
  await agregarInventario(cat.empanada, 8);
  // Simula el formulario enviando un stock viejo: debe ignorarse
  await guardarProducto({ id: cat.empanada, nombre: "Empanada", precio: 2500, activo: 1, esCombo: 0, stock: 0 });
  assert.equal(await stockDe(cat.empanada), 8);
  assert.equal((await db.productos.get(cat.empanada)).precio, 2500);
});

test("9. Corregir pone la cantidad exacta y registra la diferencia", async () => {
  const cat = await crearCatalogo();
  await agregarInventario(cat.papas, 10);
  await corregirInventario(cat.papas, 7);
  assert.equal(await stockDe(cat.papas), 7);
  const ultimo = await db.movimientos.orderBy("id").last();
  assert.equal(ultimo.tipo, "correccion");
  assert.equal(ultimo.cantidad, -3);
  await assert.rejects(() => corregirInventario(cat.papas, -1), /0 o más/);
});

test("10. Al recargar se conservan ventas e inventario", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 10);
  await registrarVenta([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  db.close();
  await db.open();
  assert.equal(await stockDe(cat.empanada), 9);
  assert.equal(await db.ventas.count(), 1);
});

test("11. Eliminar un producto sin ventas borra también sus movimientos", async () => {
  const cat = await crearCatalogo();
  await agregarInventario(cat.papas, 4);
  const r = await eliminarProducto(cat.papas);
  assert.equal(r.ok, true);
  assert.equal(await db.movimientos.where("productoId").equals(cat.papas).count(), 0);
});
