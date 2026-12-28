import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import { fechaHoy, sumarDias, inicioDelDia } from "../src/fechas.js";
import { registrarVenta, anularVenta } from "../src/ventas.js";
import { reporteRango, comparacion, ventasDelDia } from "../src/reportes.js";
import { baseDelDia, guardarBase, baseEnRango } from "../src/bases.js";
import { crearCatalogo, llenar, PRECIOS } from "./comun.js";

// 6 ventas. Efectivo: 2000+5000+8000+1500 = 16500 · Transferencia: 6000+3500 = 9500 · Total 26000
async function sembrarVentas(cat) {
  const v = (lineas, metodo) => registrarVenta(lineas, metodo);
  const a = await v([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  const b = await v([{ productoId: cat.papas, cantidad: 2 }], "transferencia");
  const c = await v([{ productoId: cat.combo, cantidad: 1 }], "efectivo");
  const d = await v(
    [
      { productoId: cat.empanada, cantidad: 1 },
      { productoId: cat.gaseosa, cantidad: 1 },
    ],
    "transferencia",
  );
  const e = await v(
    [
      { productoId: cat.combo, cantidad: 1 },
      { productoId: cat.papas, cantidad: 1 },
    ],
    "efectivo",
  );
  const f = await v([{ productoId: cat.gaseosa, cantidad: 1 }], "efectivo");
  return { a, b, c, d, e, f };
}

// Mueve una venta a otra fecha/hora (para simular días anteriores)
const moverA = (id, ms) => db.ventas.update(id, { fecha: ms });
const fila = (productos, id) => productos.find((p) => p.productoId === id);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
after(async () => {
  await db.delete();
});

test("1-2. Reporte de hoy: total, número de ventas y efectivo + transferencia", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  await sembrarVentas(cat);

  const rep = await reporteRango(fechaHoy(), fechaHoy());
  assert.equal(rep.numVentas, 6);
  assert.equal(rep.total, 26000);
  assert.equal(rep.porMetodo.efectivo, 16500);
  assert.equal(rep.porMetodo.transferencia, 9500);
  assert.equal(rep.productos.reduce((s, p) => s + p.total, 0), rep.total);
});

test("3. El combo sale en su propia fila, separado de la empanada", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  await sembrarVentas(cat);
  const rep = await reporteRango(fechaHoy(), fechaHoy());

  const comboRow = fila(rep.productos, cat.combo);
  assert.equal(comboRow.esCombo, true);
  assert.equal(comboRow.cantidad, 2);
  assert.equal(comboRow.total, 2 * PRECIOS.combo);
  const empRow = fila(rep.productos, cat.empanada);
  assert.equal(empRow.cantidad, 2);
  assert.equal(empRow.total, 2 * PRECIOS.empanada);
});

test("4. Anular una venta la saca del reporte", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  const ids = await sembrarVentas(cat);
  await anularVenta(ids.d);

  const rep = await reporteRango(fechaHoy(), fechaHoy());
  assert.equal(rep.total, 26000 - 3500);
  assert.equal(rep.numVentas, 5);
  assert.equal(rep.porMetodo.transferencia, 9500 - 3500);
});

test("5. Rango sin ventas y rango al revés devuelven 0", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  await sembrarVentas(cat);
  assert.equal((await reporteRango("2000-01-01", "2000-12-31")).total, 0);
  assert.equal((await reporteRango("2026-12-10", "2026-12-01")).total, 0);
});

test("6. El día cambia a medianoche: 23:59 cuenta para ayer y 00:00 para hoy", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  const hoy = fechaHoy();
  const ayer = sumarDias(hoy, -1);

  const a = await registrarVenta([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  const b = await registrarVenta([{ productoId: cat.papas, cantidad: 1 }], "efectivo");
  await moverA(a, inicioDelDia(hoy) - 60_000); // ayer 23:59
  await moverA(b, inicioDelDia(hoy)); // hoy 00:00

  assert.equal((await reporteRango(ayer, ayer)).total, PRECIOS.empanada);
  assert.equal((await reporteRango(hoy, hoy)).total, PRECIOS.papas);
});

test("7. Comparar por días, semanas y meses cuadra con las ventas", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  const hoy = fechaHoy();
  const d2 = sumarDias(hoy, -2);
  const d1 = sumarDias(hoy, -1);
  const medioDia = (f) => inicioDelDia(f) + 12 * 3600_000;

  const v1 = await registrarVenta([{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  const v2 = await registrarVenta([{ productoId: cat.combo, cantidad: 1 }], "transferencia");
  const v3 = await registrarVenta([{ productoId: cat.papas, cantidad: 2 }], "efectivo");
  await registrarVenta([{ productoId: cat.gaseosa, cantidad: 1 }], "transferencia");
  await moverA(v1, medioDia(d2));
  await moverA(v2, medioDia(d2));
  await moverA(v3, medioDia(d1));

  const dias = Object.fromEntries((await comparacion("dia")).map((d) => [d.clave, d]));
  assert.equal(dias[d2].total, 7000);
  assert.equal(dias[d1].total, 6000);
  assert.equal(dias[hoy].total, 1500);

  const suma = (gs) => gs.reduce((s, g) => s + g.total, 0);
  assert.equal(suma(await comparacion("semana")), 14500);
  assert.equal(suma(await comparacion("mes")), 14500);
});

test("Detalle del día: orden por hora, productos y acumulado; sin anuladas", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 100);
  const { a, b, c } = await sembrarVentas(cat);
  await anularVenta(b);

  const ventas = await ventasDelDia(fechaHoy());
  assert.equal(ventas.length, 5); // la anulada no aparece
  assert.ok(ventas.every((v, i) => i === 0 || ventas[i - 1].fecha <= v.fecha));
  assert.equal(ventas[0].id, a);
  assert.deepEqual(
    ventas[0].items.map((i) => [i.nombre, i.cantidad, i.subtotal]),
    [["Empanada", 1, PRECIOS.empanada]],
  );
  assert.equal(ventas[1].id, c);
  assert.equal(ventas[1].acumulado, PRECIOS.empanada + PRECIOS.combo);
  // el acumulado final coincide con el total del reporte
  const rep = await reporteRango(fechaHoy(), fechaHoy());
  assert.equal(ventas.at(-1).acumulado, rep.total);
});

test("Base de caja: por día, se corrige, 0 la borra y suma en rango", async () => {
  assert.equal(await baseDelDia("2026-03-10"), 0);
  await guardarBase("2026-03-10", 100000);
  await guardarBase("2026-03-11", 80000);
  await guardarBase("2026-03-10", 120000); // corrección del mismo día
  assert.equal(await baseDelDia("2026-03-10"), 120000);
  assert.equal(await baseEnRango("2026-03-10", "2026-03-11"), 200000);
  assert.equal(await baseEnRango("2026-03-11", "2026-03-11"), 80000);
  await guardarBase("2026-03-11", 0);
  assert.equal(await baseEnRango("2026-03-10", "2026-03-12"), 120000);
});

import { dineroDisponible, registrarSalida, anularSalida } from "../src/salidas.js";

test("Salidas: disponible = todo lo vendido menos lo retirado; anuladas no cuentan", async () => {
  const cat = await crearCatalogo();
  await llenar(cat, 50);
  const v1 = await registrarVenta([{ productoId: cat.empanada, cantidad: 2 }], "efectivo");
  await registrarVenta([{ productoId: cat.papas, cantidad: 1 }], "transferencia");
  const generado = 2 * PRECIOS.empanada + PRECIOS.papas;
  assert.deepEqual(await dineroDisponible(), { generado, retirado: 0, disponible: generado });

  const s1 = await registrarSalida(2500, "Insumos");
  await registrarSalida(1000, "  Transporte ");
  assert.equal((await dineroDisponible()).disponible, generado - 3500);
  assert.equal((await db.salidas.toArray())[1].motivo, "Transporte");

  await anularSalida(s1);
  assert.equal((await dineroDisponible()).disponible, generado - 1000);
  assert.equal(await db.salidas.count(), 2); // la anulada sigue en el registro

  await anularVenta(v1); // una venta anulada deja de contar como generada
  assert.equal((await dineroDisponible()).generado, PRECIOS.papas);

  // las salidas no cambian los reportes ni la ganancia
  assert.equal((await reporteRango(fechaHoy(), fechaHoy())).total, PRECIOS.papas);
});

test("Salidas: valida monto y motivo", async () => {
  await assert.rejects(() => registrarSalida(0, "x"), /monto/);
  await assert.rejects(() => registrarSalida(-5, "x"), /monto/);
  await assert.rejects(() => registrarSalida(10.5, "x"), /monto/);
  await assert.rejects(() => registrarSalida(1000, "   "), /para qué/);
  assert.equal(await db.salidas.count(), 0);
});
