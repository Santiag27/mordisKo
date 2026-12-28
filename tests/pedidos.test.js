import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import {
  crearPedido,
  cambiarCantidad,
  descartarPedido,
  cobrarPedido,
  listaPedidos,
} from "../src/pedidos.js";
import { crearCatalogo, llenar, PRECIOS } from "./comun.js";

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
after(async () => {
  await db.delete();
});

test("Numeración: el menor número libre entre los pedidos abiertos", async () => {
  const a = await crearPedido();
  const b = await crearPedido();
  const c = await crearPedido();
  assert.deepEqual((await listaPedidos()).map((p) => p.numero), [1, 2, 3]);
  await descartarPedido(b);
  const d = await crearPedido();
  assert.equal((await db.pedidos.get(d)).numero, 2);
  await descartarPedido(a);
  await descartarPedido(c);
  await descartarPedido(d);
  const e = await crearPedido();
  assert.equal((await db.pedidos.get(e)).numero, 1);
});

test("Cada pedido guarda sus propias cantidades; llegar a 0 quita la línea", async () => {
  const cat = await crearCatalogo();
  const p1 = await crearPedido();
  const p2 = await crearPedido();
  await cambiarCantidad(p1, cat.empanada, 1);
  await cambiarCantidad(p1, cat.empanada, 1);
  await cambiarCantidad(p2, cat.papas, 1);
  assert.deepEqual((await db.pedidos.get(p1)).items, { [cat.empanada]: 2 });
  assert.deepEqual((await db.pedidos.get(p2)).items, { [cat.papas]: 1 });
  await cambiarCantidad(p1, cat.empanada, -2);
  assert.deepEqual((await db.pedidos.get(p1)).items, {});
});

test("Toques rápidos seguidos no se pierden", async () => {
  const cat = await crearCatalogo();
  const p = await crearPedido();
  await Promise.all(
    Array.from({ length: 10 }, () => cambiarCantidad(p, cat.empanada, 1)),
  );
  assert.equal((await db.pedidos.get(p)).items[cat.empanada], 10);
});

test("Cobrar: registra la venta, descuenta inventario y cierra solo ese pedido", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 20);
  const p1 = await crearPedido();
  const p2 = await crearPedido();
  await cambiarCantidad(p1, cat.empanada, 3);
  await cambiarCantidad(p2, cat.papas, 1);

  await cobrarPedido(p1, "efectivo");

  const ventas = await db.ventas.toArray();
  assert.equal(ventas.length, 1);
  assert.equal(ventas[0].total, 3 * PRECIOS.empanada);
  assert.equal(ventas[0].metodoPago, "efectivo");
  assert.equal((await db.productos.get(cat.empanada)).stock, 17);
  assert.deepEqual((await listaPedidos()).map((p) => p.id), [p2]);
});

test("Si no alcanza el inventario, no se cobra y el pedido sigue abierto", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 2);
  const p = await crearPedido();
  await cambiarCantidad(p, cat.empanada, 5);

  await assert.rejects(() => cobrarPedido(p, "efectivo"), /No alcanza/);
  assert.equal((await db.ventas.count()), 0);
  assert.equal((await db.productos.get(cat.empanada)).stock, 2);
  assert.equal((await db.pedidos.get(p)).items[cat.empanada], 5);
});

test("Un pedido vacío no se puede cobrar", async () => {
  const p = await crearPedido();
  await assert.rejects(() => cobrarPedido(p, "efectivo"), /vacío/);
  assert.equal((await listaPedidos()).length, 1);
});

import { grupoDe } from "../src/config.js";
import { guardarProducto } from "../src/productos.js";

test("Grupos: los combos van en Combos, y sin grupo conocido va en Otros", () => {
  assert.equal(grupoDe({ esCombo: 1, grupo: "Bebidas" }), "Combos");
  assert.equal(grupoDe({ esCombo: 0, grupo: "Bebidas" }), "Bebidas");
  assert.equal(grupoDe({ esCombo: 0 }), "Otros");
  assert.equal(grupoDe({ esCombo: 0, grupo: "Inventado" }), "Otros");
  assert.equal(grupoDe({ esCombo: 0, grupo: "Combos" }), "Otros");
});

test("El grupo se guarda con el producto y no toca el stock ni el resto", async () => {
  await guardarProducto({ nombre: "Gaseosa", precio: 3500, activo: 1, esCombo: 0, grupo: "Bebidas" });
  const g = (await db.productos.toArray())[0];
  assert.equal(g.grupo, "Bebidas");
  await guardarProducto({ id: g.id, nombre: "Gaseosa", precio: 4000, activo: 1, esCombo: 0, grupo: "Adicionales" });
  const g2 = await db.productos.get(g.id);
  assert.equal(g2.grupo, "Adicionales");
  assert.equal(g2.precio, 4000);
  assert.equal(g2.stock, 0);
});
