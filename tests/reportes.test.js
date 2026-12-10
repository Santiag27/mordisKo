import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import {
  abrirJornada,
  cerrarJornada,
  fechaHoy,
} from "../src/jornada.js";
import { guardarProducto } from "../src/productos.js";
import { registrarVenta, anularVenta } from "../src/ventas.js";
import { reporteRango, comparacion, sumarDias } from "../src/reportes.js";

const PRECIOS = { empanada: 2000, papas: 3000, gaseosa: 1500, combo: 5000 };
const STOCK = 100;

async function crearCatalogo() {
  const empanada = await db.productos.add({
    nombre: "Empanada",
    precio: PRECIOS.empanada,
    activo: 1,
    esCombo: 0,
  });
  const papas = await db.productos.add({
    nombre: "Papas",
    precio: PRECIOS.papas,
    activo: 1,
    esCombo: 0,
  });
  const gaseosa = await db.productos.add({
    nombre: "Gaseosa",
    precio: PRECIOS.gaseosa,
    activo: 1,
    esCombo: 0,
  });
  await guardarProducto(
    {
      nombre: "Combo Empanada + Gaseosa",
      precio: PRECIOS.combo,
      activo: 1,
      esCombo: 1,
    },
    [
      { productoId: empanada, cantidad: 1 },
      { productoId: gaseosa, cantidad: 1 },
    ],
  );
  const combo = (
    await db.productos.where("nombre").equals("Combo Empanada + Gaseosa").first()
  ).id;
  return { empanada, papas, gaseosa, combo };
}

async function abrirConStock(cat) {
  return abrirJornada({
    [cat.empanada]: STOCK,
    [cat.papas]: STOCK,
    [cat.gaseosa]: STOCK,
  });
}

// 6 ventas: sueltas + combos, efectivo + transferencia.
// Efectivo: 2000 + 5000 + 8000 + 1500 = 16500
// Transferencia: 6000 + 3500 = 9500   ->  Total 26000
async function sembrarVentas(cat, jornadaId) {
  const v = (lineas, metodo) => registrarVenta(jornadaId, lineas, metodo);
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

const fila = (productos, id) => productos.find((p) => p.productoId === id);

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

after(async () => {
  await db.delete();
});

test("1-2. Reporte de hoy = suma de las ventas y = efectivo + transferencia", async () => {
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  const ids = await sembrarVentas(cat, j);

  // "Suma de la lista Ventas de hoy" = suma de los totales de cada venta.
  const ventas = await db.ventas.where("jornadaId").equals(j).toArray();
  const sumaLista = ventas
    .filter((v) => !v.anulada)
    .reduce((s, v) => s + v.total, 0);

  const rep = await reporteRango(fechaHoy(), fechaHoy());

  assert.equal(rep.numVentas, 6);
  assert.equal(rep.total, 26000);
  assert.equal(sumaLista, rep.total, "coincide con la lista de Ventas de hoy");

  // Efectivo + transferencia = total
  assert.equal(rep.porMetodo.efectivo, 16500);
  assert.equal(rep.porMetodo.transferencia, 9500);
  assert.equal(
    rep.porMetodo.efectivo + rep.porMetodo.transferencia,
    rep.total,
  );

  // La suma por producto también debe cuadrar con el total.
  const sumaProductos = rep.productos.reduce((s, p) => s + p.total, 0);
  assert.equal(sumaProductos, rep.total);

  assert.ok(ids.a && ids.f);
});

test("3. El combo sale en su propia fila con su precio, separado de la empanada", async () => {
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  await sembrarVentas(cat, j);

  const rep = await reporteRango(fechaHoy(), fechaHoy());

  const comboRow = fila(rep.productos, cat.combo);
  assert.ok(comboRow, "existe fila del combo");
  assert.equal(comboRow.esCombo, true);
  assert.equal(comboRow.cantidad, 2, "2 combos (ventas c y e)");
  assert.equal(comboRow.total, 2 * PRECIOS.combo, "precio de combo, no suma de partes");

  const empRow = fila(rep.productos, cat.empanada);
  assert.equal(empRow.esCombo, false);
  assert.equal(empRow.cantidad, 2, "solo empanadas sueltas (a y d), sin las de combos");
  assert.equal(empRow.total, 2 * PRECIOS.empanada);

  // No mezclado: la empanada del combo NO se cuenta en la fila de empanada suelta.
  assert.notEqual(comboRow.productoId, empRow.productoId);
});

test("4. Anular una venta baja el total y resta la cantidad del producto", async () => {
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  const ids = await sembrarVentas(cat, j);

  // Anular la venta D: 1 Empanada + 1 Gaseosa en transferencia (3500).
  await anularVenta(ids.d);

  const rep = await reporteRango(fechaHoy(), fechaHoy());

  assert.equal(rep.total, 26000 - 3500);
  assert.equal(rep.numVentas, 5);
  assert.equal(rep.porMetodo.transferencia, 9500 - 3500);

  assert.equal(fila(rep.productos, cat.empanada).cantidad, 1);
  assert.equal(fila(rep.productos, cat.empanada).total, PRECIOS.empanada);
  assert.equal(fila(rep.productos, cat.gaseosa).cantidad, 1);
  assert.equal(fila(rep.productos, cat.gaseosa).total, PRECIOS.gaseosa);

  // Sigue cuadrando: suma por producto = total.
  const sumaProductos = rep.productos.reduce((s, p) => s + p.total, 0);
  assert.equal(sumaProductos, rep.total);
});

test("5. Rango sin ventas: total 0 y sin productos ('Sin ventas en este rango')", async () => {
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  await sembrarVentas(cat, j);

  const rep = await reporteRango("2000-01-01", "2000-12-31");
  assert.equal(rep.total, 0);
  assert.equal(rep.numVentas, 0);
  assert.equal(rep.productos.length, 0);
});

test("6. 'desde' posterior a 'hasta' se trata como rango inválido", async () => {
  // El guard de la pantalla (Reportes.jsx) usa esta comparación de strings:
  // desde <= hasta ? reporte : null   -> null muestra "Elige un rango válido".
  const desde = "2026-12-10";
  const hasta = "2026-12-01";
  assert.equal(desde <= hasta, false);

  // Además, la función no debe romperse si se la llama al revés.
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  await sembrarVentas(cat, j);
  const rep = await reporteRango(desde, hasta);
  assert.equal(rep.total, 0);
});

test("7. Comparar periodos: hoy con su total y días sin ventas en $0", async () => {
  const cat = await crearCatalogo();
  const j = await abrirConStock(cat);
  await sembrarVentas(cat, j);

  const dias = await comparacion("dia");
  const hoy = fechaHoy();

  // Último periodo debe ser hoy, con el total correcto.
  assert.equal(dias[dias.length - 1].clave, hoy);
  assert.equal(dias[dias.length - 1].total, 26000);
  assert.equal(dias[dias.length - 1].numVentas, 6);

  // Todos los demás días (sin ventas) en $0.
  for (const d of dias.slice(0, -1)) {
    assert.equal(d.total, 0, `día ${d.clave} sin ventas debe ser 0`);
    assert.equal(d.numVentas, 0);
  }
});

test("8. Varios días: agrupa por la fecha de la jornada (editada a mano)", async () => {
  const cat = await crearCatalogo();
  const hoy = fechaHoy();
  const d2 = sumarDias(hoy, -2);
  const d1 = sumarDias(hoy, -1);

  // Día -2: empanada efectivo (2000) + combo transferencia (5000) = 7000
  const j1 = await abrirConStock(cat);
  await db.jornadas.update(j1, { fecha: d2 });
  await registrarVenta(j1, [{ productoId: cat.empanada, cantidad: 1 }], "efectivo");
  await registrarVenta(j1, [{ productoId: cat.combo, cantidad: 1 }], "transferencia");
  await cerrarJornada(j1);

  // Día -1: 2 papas efectivo (6000)
  const j2 = await abrirConStock(cat);
  await db.jornadas.update(j2, { fecha: d1 });
  await registrarVenta(j2, [{ productoId: cat.papas, cantidad: 2 }], "efectivo");
  await cerrarJornada(j2);

  // Hoy: 1 gaseosa transferencia (1500)
  const j3 = await abrirConStock(cat);
  await registrarVenta(j3, [{ productoId: cat.gaseosa, cantidad: 1 }], "transferencia");

  // Rango total
  const rep = await reporteRango(d2, hoy);
  assert.equal(rep.total, 7000 + 6000 + 1500);
  assert.equal(rep.numVentas, 4);

  // Agrupado por día
  const dias = await comparacion("dia");
  const porClave = Object.fromEntries(dias.map((d) => [d.clave, d]));
  assert.equal(porClave[d2].total, 7000);
  assert.equal(porClave[d2].numVentas, 2);
  assert.equal(porClave[d1].total, 6000);
  assert.equal(porClave[d1].numVentas, 1);
  assert.equal(porClave[hoy].total, 1500);
  assert.equal(porClave[hoy].numVentas, 1);

  // Semanas y meses deben sumar el mismo total que los días (14500).
  const semanas = await comparacion("semana");
  const meses = await comparacion("mes");
  const sumaSemanas = semanas.reduce((s, g) => s + g.total, 0);
  const sumaMeses = meses.reduce((s, g) => s + g.total, 0);
  assert.equal(sumaSemanas, 14500);
  assert.equal(sumaMeses, 14500);
});
