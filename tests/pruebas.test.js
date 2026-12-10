import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import {
  abrirJornada,
  cerrarJornada,
  agregarStock,
  fechaHoy,
} from "../src/jornada.js";
import { guardarProducto } from "../src/productos.js";
import { registrarVenta, anularVenta } from "../src/ventas.js";

const PRECIOS = { empanada: 2000, papas: 3000, gaseosa: 1500, combo: 5000 };

// Crea un catálogo base y devuelve los ids.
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

  // Combo = 1 Empanada + 1 Gaseosa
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
    await db.productos
      .where("nombre")
      .equals("Combo Empanada + Gaseosa")
      .first()
  ).id;

  return { empanada, papas, gaseosa, combo };
}

async function stockDe(jornadaId, productoId) {
  return db.stockJornada
    .where("[jornadaId+productoId]")
    .equals([jornadaId, productoId])
    .first();
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

after(async () => {
  await db.delete();
});

test("1. Sin jornada abierta, no hay jornada para vender", async () => {
  const abierta = await db.jornadas.where("estado").equals("abierta").first();
  assert.equal(abierta, undefined);
});

test("2. Abrir jornada con 10/10/10 crea el stock inicial de los simples", async () => {
  const { empanada, papas, gaseosa, combo } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  const jornada = await db.jornadas.get(jornadaId);
  assert.equal(jornada.estado, "abierta");
  assert.equal(jornada.fecha, fechaHoy());

  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 10);
  assert.equal((await stockDe(jornadaId, papas)).cantidadActual, 10);
  assert.equal((await stockDe(jornadaId, gaseosa)).cantidadActual, 10);
  // El combo no tiene fila de stock propia (consume sus componentes).
  assert.equal(await stockDe(jornadaId, combo), undefined);
});

test("3. Vender 1 empanada en efectivo: Vendido 1 y Quedan 9", async () => {
  const { empanada, papas, gaseosa } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  await registrarVenta(
    jornadaId,
    [{ productoId: empanada, cantidad: 1 }],
    "efectivo",
  );

  const fila = await stockDe(jornadaId, empanada);
  const vendido = fila.cantidadInicial - fila.cantidadActual;
  assert.equal(vendido, 1);
  assert.equal(fila.cantidadActual, 9);

  const venta = await db.ventas.where("jornadaId").equals(jornadaId).first();
  assert.equal(venta.metodoPago, "efectivo");
  assert.equal(venta.total, PRECIOS.empanada);
  assert.equal(venta.anulada, 0);
});

test("4. Vender un combo baja a la vez la empanada y la gaseosa", async () => {
  const { empanada, papas, gaseosa, combo } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  await registrarVenta(
    jornadaId,
    [{ productoId: combo, cantidad: 1 }],
    "efectivo",
  );

  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 9);
  assert.equal((await stockDe(jornadaId, gaseosa)).cantidadActual, 9);
  assert.equal((await stockDe(jornadaId, papas)).cantidadActual, 10);
});

test("5. Pedido con varios productos y combo: total y stock correctos", async () => {
  const { empanada, papas, gaseosa, combo } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  const ventaId = await registrarVenta(
    jornadaId,
    [
      { productoId: empanada, cantidad: 2 },
      { productoId: papas, cantidad: 1 },
      { productoId: combo, cantidad: 1 },
    ],
    "transferencia",
  );

  // 2*2000 + 3000 + 5000 = 12000
  const venta = await db.ventas.get(ventaId);
  assert.equal(venta.total, 12000);
  assert.equal(venta.metodoPago, "transferencia");

  // La empanada consume 2 sueltas + 1 del combo = 3 -> quedan 7
  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 7);
  assert.equal((await stockDe(jornadaId, papas)).cantidadActual, 9);
  assert.equal((await stockDe(jornadaId, gaseosa)).cantidadActual, 9);
});

test("6. Agotar un producto: queda en 0 y no se puede volver a vender", async () => {
  const { empanada } = await crearCatalogo();
  const jornadaId = await abrirJornada({ [empanada]: 2 });

  await registrarVenta(
    jornadaId,
    [{ productoId: empanada, cantidad: 2 }],
    "efectivo",
  );
  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 0);

  // Vender 1 más debe fallar (en la UI el botón queda deshabilitado).
  await assert.rejects(
    () =>
      registrarVenta(
        jornadaId,
        [{ productoId: empanada, cantidad: 1 }],
        "efectivo",
      ),
    /No alcanza el stock de Empanada/,
  );
});

test("7. Anular una venta marca tachada y devuelve el stock", async () => {
  const { empanada, papas, gaseosa } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  const ventaId = await registrarVenta(
    jornadaId,
    [{ productoId: empanada, cantidad: 1 }],
    "efectivo",
  );
  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 9);

  await anularVenta(ventaId);

  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 10);
  assert.equal((await db.ventas.get(ventaId)).anulada, 1);
});

test("8. Anular venta de combo tras editarlo devuelve lo descontado originalmente", async () => {
  const { empanada, papas, gaseosa, combo } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  // Se vende el combo original: Empanada + Gaseosa.
  const ventaId = await registrarVenta(
    jornadaId,
    [{ productoId: combo, cantidad: 1 }],
    "efectivo",
  );
  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 9);
  assert.equal((await stockDe(jornadaId, gaseosa)).cantidadActual, 9);

  // Ahora se edita el combo en Productos: 2 Empanadas + 1 Papas.
  await guardarProducto(
    {
      id: combo,
      nombre: "Combo Empanada + Gaseosa",
      precio: PRECIOS.combo,
      activo: 1,
      esCombo: 1,
    },
    [
      { productoId: empanada, cantidad: 2 },
      { productoId: papas, cantidad: 1 },
    ],
  );

  // Al anular debe devolver lo original (1 emp + 1 gaseosa), no lo nuevo.
  await anularVenta(ventaId);

  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 10);
  assert.equal((await stockDe(jornadaId, gaseosa)).cantidadActual, 10);
  assert.equal((await stockDe(jornadaId, papas)).cantidadActual, 10);
});

test("9. Al recargar se conservan ventas y stock (el pedido en memoria no)", async () => {
  const { empanada, papas, gaseosa } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });
  await registrarVenta(
    jornadaId,
    [{ productoId: empanada, cantidad: 1 }],
    "efectivo",
  );

  // Simular recarga: cerrar y reabrir la conexión.
  db.close();
  await db.open();

  assert.equal((await stockDe(jornadaId, empanada)).cantidadActual, 9);
  assert.equal(
    (await db.ventas.where("jornadaId").equals(jornadaId).count()),
    1,
  );
});

test("10. Cerrar la jornada: ya no queda jornada abierta y se puede abrir otra", async () => {
  const { empanada, papas, gaseosa } = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [empanada]: 10,
    [papas]: 10,
    [gaseosa]: 10,
  });

  await cerrarJornada(jornadaId);

  assert.equal(
    await db.jornadas.where("estado").equals("abierta").first(),
    undefined,
  );
  assert.equal((await db.jornadas.get(jornadaId)).estado, "cerrada");

  // Se puede abrir una nueva jornada.
  const nueva = await abrirJornada({ [empanada]: 5 });
  assert.equal((await db.jornadas.get(nueva)).estado, "abierta");
});

test("Extra. Agregar stock con la jornada abierta suma inicial y actual", async () => {
  const { empanada } = await crearCatalogo();
  const jornadaId = await abrirJornada({ [empanada]: 10 });

  await agregarStock(jornadaId, empanada, 5);

  const fila = await stockDe(jornadaId, empanada);
  assert.equal(fila.cantidadInicial, 15);
  assert.equal(fila.cantidadActual, 15);
});
