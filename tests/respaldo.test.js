import "fake-indexeddb/auto";
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.js";
import { abrirJornada, fechaHoy } from "../src/jornada.js";
import { guardarProducto } from "../src/productos.js";
import { registrarVenta } from "../src/ventas.js";
import { descargarRespaldo, importarRespaldo } from "../src/respaldo.js";

const TABLAS = [
  "productos",
  "componentesCombo",
  "jornadas",
  "stockJornada",
  "ventas",
  "itemsVenta",
];
const PRECIOS = { empanada: 2000, papas: 3000, gaseosa: 1500, combo: 5000 };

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

// Deja datos cargados: catálogo, jornada abierta con stock y una venta.
async function sembrar() {
  const cat = await crearCatalogo();
  const jornadaId = await abrirJornada({
    [cat.empanada]: 50,
    [cat.papas]: 50,
    [cat.gaseosa]: 50,
  });
  await registrarVenta(
    jornadaId,
    [{ productoId: cat.empanada, cantidad: 1 }],
    "efectivo",
  );
  return { cat, jornadaId };
}

async function snapshot() {
  const datos = {};
  for (const t of TABLAS) datos[t] = await db[t].toArray();
  return datos;
}
const respaldoJSON = (datos) =>
  JSON.stringify({ app: "mordisko", version: 1, exportadoEn: Date.now(), datos });
const archivo = (contenido) => ({ text: async () => contenido });
const ordenar = (arr) => [...arr].sort((a, b) => a.id - b.id);

function assertMismosDatos(actual, esperado) {
  for (const t of TABLAS) {
    assert.deepEqual(ordenar(actual[t]), ordenar(esperado[t]), `tabla ${t}`);
  }
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

after(async () => {
  await db.delete();
});

test("1-2. Descargar respaldo: nombre correcto, 6 tablas y 'último respaldo'", async () => {
  await sembrar();

  // --- Stubs de APIs de navegador que usa descargarRespaldo ---
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  const origDocument = globalThis.document;
  const origLocalStorage = globalThis.localStorage;

  let blobCapturado = null;
  const descargado = {};
  const store = new Map();

  URL.createObjectURL = (b) => {
    blobCapturado = b;
    return "blob:fake";
  };
  URL.revokeObjectURL = () => {};
  globalThis.document = {
    createElement: () => ({
      href: "",
      download: "",
      click() {
        descargado.nombre = this.download;
      },
      remove() {},
    }),
    body: { appendChild() {} },
  };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  try {
    await descargarRespaldo();
  } finally {
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    globalThis.document = origDocument;
    globalThis.localStorage = origLocalStorage;
  }

  // Nombre del archivo: mordisko-respaldo-AAAA-MM-DD.json
  assert.equal(descargado.nombre, `mordisko-respaldo-${fechaHoy()}.json`);
  assert.match(
    descargado.nombre,
    /^mordisko-respaldo-\d{4}-\d{2}-\d{2}\.json$/,
  );

  // Contenido: 6 tablas
  const parsed = JSON.parse(await blobCapturado.text());
  assert.equal(parsed.app, "mordisko");
  assert.equal(parsed.version, 1);
  for (const t of TABLAS) {
    assert.ok(Array.isArray(parsed.datos[t]), `falta la tabla ${t}`);
  }
  assert.equal(parsed.datos.componentesCombo.length, 2);
  assert.ok(parsed.datos.productos.length >= 4);
  assert.ok(parsed.datos.ventas.length >= 1);

  // "Último respaldo" quedó guardado (nunca -> ahora)
  assert.ok(store.get("ultimoRespaldo"));
  assert.ok(Number(store.get("ultimoRespaldo")) > 0);
});

test("3. Importar reemplaza los cambios y deja lo que había al exportar", async () => {
  const { cat } = await sembrar();
  const antes = await snapshot();
  const archivoValido = respaldoJSON(antes);

  // Cambios después del "exportar": venta nueva, producto borrado y precio editado.
  const { jornadaId } = { jornadaId: antes.jornadas[0].id };
  await registrarVenta(
    jornadaId,
    [{ productoId: cat.papas, cantidad: 1 }],
    "transferencia",
  );
  await db.productos.delete(cat.papas);
  await db.productos.update(cat.empanada, { precio: 9999 });

  assert.notEqual((await snapshot()).ventas.length, antes.ventas.length);

  await importarRespaldo(archivo(archivoValido));

  const despues = await snapshot();
  assertMismosDatos(despues, antes);
  // Verificaciones concretas
  assert.equal(despues.ventas.length, antes.ventas.length);
  assert.ok(despues.productos.find((p) => p.id === cat.papas), "papas volvió");
  assert.equal(
    despues.productos.find((p) => p.id === cat.empanada).precio,
    PRECIOS.empanada,
  );
});

test("4. Desastre: base vacía + importar = todo vuelve", async () => {
  await sembrar();
  const antes = await snapshot();
  const archivoValido = respaldoJSON(antes);

  // Simula borrar la base mordisko y recargar (queda vacía).
  await Promise.all(db.tables.map((t) => t.clear()));
  for (const t of TABLAS) assert.equal(await db[t].count(), 0);

  await importarRespaldo(archivo(archivoValido));

  const despues = await snapshot();
  assertMismosDatos(despues, antes);
  assert.ok(despues.productos.length >= 4);
  assert.ok(despues.ventas.length >= 1);
});

test("5. Archivos malos: error claro y datos intactos", async () => {
  await sembrar();
  const antes = await snapshot();

  // (a) .txt cualquiera (no es JSON)
  await assert.rejects(
    () => importarRespaldo(archivo("hola, esto es un txt cualquiera")),
    /El archivo no es un respaldo válido/,
  );

  // (b) JSON que no es de mordisKo
  await assert.rejects(
    () => importarRespaldo(archivo(JSON.stringify({ hola: 1 }))),
    /Este archivo no es un respaldo de mordisKo/,
  );

  // (c) respaldo editado a mano al que le borraste una tabla
  const sinVentas = structuredClone(antes);
  delete sinVentas.ventas;
  await assert.rejects(
    () => importarRespaldo(archivo(respaldoJSON(sinVentas))),
    /Al respaldo le falta la tabla "ventas"/,
  );

  // (d) versión más nueva
  const nuevaVersion = JSON.stringify({
    app: "mordisko",
    version: 99,
    datos: antes,
  });
  await assert.rejects(
    () => importarRespaldo(archivo(nuevaVersion)),
    /versión más nueva/,
  );

  // En todos los casos, los datos actuales quedaron intactos.
  const despues = await snapshot();
  assertMismosDatos(despues, antes);
});

test("6. Tras importar, una venta nueva se guarda y los id siguen numerándose", async () => {
  const { cat } = await sembrar();
  const antes = await snapshot();
  const maxVenta = Math.max(...antes.ventas.map((v) => v.id));
  const maxProducto = Math.max(...antes.productos.map((p) => p.id));

  // Restaurar desde un respaldo (como en el flujo real).
  await Promise.all(db.tables.map((t) => t.clear()));
  await importarRespaldo(archivo(respaldoJSON(antes)));

  // Nueva venta después de importar: no debe chocar con ningún id.
  const jornadaId = antes.jornadas[0].id;
  const ventaId = await registrarVenta(
    jornadaId,
    [{ productoId: cat.empanada, cantidad: 1 }],
    "efectivo",
  );
  assert.ok(ventaId > maxVenta, `id ${ventaId} debe ser mayor que ${maxVenta}`);

  // Nuevo producto después de importar: tampoco choca.
  const productoId = await db.productos.add({
    nombre: "Postre",
    precio: 1000,
    activo: 1,
    esCombo: 0,
  });
  assert.ok(
    productoId > maxProducto,
    `id producto ${productoId} debe ser mayor que ${maxProducto}`,
  );
});
