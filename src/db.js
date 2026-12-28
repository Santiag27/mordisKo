import Dexie from "dexie";

export const db = new Dexie("mordisko");

// Versión 1: funcionaba con jornadas (abrir/cerrar día)
db.version(1).stores({
  productos: "++id, nombre, activo",
  componentesCombo: "++id, comboId, productoId",
  jornadas: "++id, fecha, estado",
  stockJornada: "++id, jornadaId, productoId, [jornadaId+productoId]",
  ventas: "++id, jornadaId, fecha, metodoPago, anulada",
  itemsVenta: "++id, ventaId, productoId",
});

// Versión 2: inventario continuo. Cada producto simple guarda su "stock"
// y la tabla "movimientos" registra cada entrada o corrección.
db.version(2)
  .stores({
    productos: "++id, nombre, activo",
    componentesCombo: "++id, comboId, productoId",
    jornadas: null,
    stockJornada: null,
    movimientos: "++id, productoId, fecha",
    ventas: "++id, fecha, metodoPago, anulada",
    itemsVenta: "++id, ventaId, productoId",
  })
  .upgrade(async (tx) => {
    // Los datos de la versión 1 eran de prueba: se empieza limpio
    await tx.table("productos").clear();
    await tx.table("componentesCombo").clear();
    await tx.table("ventas").clear();
    await tx.table("itemsVenta").clear();
  });

// Versión 3: historial del salario diario de los empleados
db.version(3).stores({
  salarios: "++id, desde",
});

// Versión 4: base con la que empieza la caja cada día
db.version(4).stores({
  bases: "fecha",
});

// Versión 5: pedidos pendientes de cobro (se guardan para que no se pierdan)
db.version(5).stores({
  pedidos: "++id",
});

// Versión 6: salidas de dinero (retiros con su motivo)
db.version(6).stores({
  salidas: "++id, fecha",
});
