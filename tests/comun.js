import { db } from "../src/db.js";
import { guardarProducto } from "../src/productos.js";
import { agregarInventario } from "../src/inventario.js";

export const PRECIOS = { empanada: 2000, papas: 3000, gaseosa: 1500, combo: 5000 };

// Catálogo base: 3 simples + combo (1 Empanada + 1 Gaseosa)
export async function crearCatalogo() {
  const simple = async (nombre, precio) => {
    await guardarProducto({ nombre, precio, activo: 1, esCombo: 0 });
    return (await db.productos.where("nombre").equals(nombre).first()).id;
  };
  const empanada = await simple("Empanada", PRECIOS.empanada);
  const papas = await simple("Papas", PRECIOS.papas);
  const gaseosa = await simple("Gaseosa", PRECIOS.gaseosa);
  await guardarProducto(
    { nombre: "Combo Empanada + Gaseosa", precio: PRECIOS.combo, activo: 1, esCombo: 1 },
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

export async function llenar(cat, n) {
  for (const id of [cat.empanada, cat.papas, cat.gaseosa])
    await agregarInventario(id, n);
}

export const stockDe = async (id) => (await db.productos.get(id)).stock;
