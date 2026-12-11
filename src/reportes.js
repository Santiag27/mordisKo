import { db } from "./db.js";
import {
  aFecha,
  fechaHoy,
  sumarDias,
  lunesDe,
  inicioDelDia,
} from "./fechas.js";

import { listaSalarios, salarioDeDia } from "./salarios.js";

export { sumarDias, lunesDe };

// ---------- Consulta base ----------
// Ventas no anuladas desde las 00:00 de "desde" hasta las 23:59:59 de "hasta"
async function ventasEnRango(desde, hasta) {
  const inicio = inicioDelDia(desde);
  const fin = inicioDelDia(sumarDias(hasta, 1));
  if (inicio >= fin) return [];
  return (
    await db.ventas.where("fecha").between(inicio, fin, true, false).toArray()
  ).filter((v) => !v.anulada);
}

// Salario a descontar en un rango: solo cuenta los días que tuvieron ventas
export async function salarioEnRango(desde, hasta) {
  const [ventas, lista] = await Promise.all([
    ventasEnRango(desde, hasta),
    listaSalarios(),
  ]);
  const dias = new Set(ventas.map((v) => aFecha(new Date(v.fecha))));
  let total = 0;
  for (const d of dias) total += salarioDeDia(lista, d);
  return total;
}

// ---------- Resumen + ventas por producto ----------
export async function reporteRango(desde, hasta) {
  const ventas = await ventasEnRango(desde, hasta);

  const total = ventas.reduce((s, v) => s + v.total, 0);
  const porMetodo = { efectivo: 0, transferencia: 0 };
  ventas.forEach((v) => {
    porMetodo[v.metodoPago] += v.total;
  });

  const items = await db.itemsVenta
    .where("ventaId")
    .anyOf(ventas.map((v) => v.id))
    .toArray();
  const acumulado = new Map();
  for (const i of items) {
    const fila = acumulado.get(i.productoId) ?? {
      productoId: i.productoId,
      cantidad: 0,
      total: 0,
    };
    fila.cantidad += i.cantidad;
    fila.total += i.cantidad * i.precioUnitario; // el precio de cuando se vendió
    acumulado.set(i.productoId, fila);
  }

  const productos = Object.fromEntries(
    (await db.productos.toArray()).map((p) => [p.id, p]),
  );
  const filas = [...acumulado.values()]
    .map((f) => ({
      ...f,
      nombre: productos[f.productoId].nombre,
      esCombo: productos[f.productoId].esCombo === 1,
    }))
    .sort((a, b) => b.cantidad - a.cantidad);

  return { total, numVentas: ventas.length, porMetodo, productos: filas };
}

// ---------- Comparación entre periodos ----------
// tipo: 'dia' (últimos 14), 'semana' (últimas 8), 'mes' (últimos 6)
export async function comparacion(tipo) {
  const hoy = fechaHoy();
  const claves = [];

  if (tipo === "dia") {
    for (let i = 13; i >= 0; i--) claves.push(sumarDias(hoy, -i));
  } else if (tipo === "semana") {
    const lunes = lunesDe(hoy);
    for (let i = 7; i >= 0; i--) claves.push(sumarDias(lunes, -7 * i));
  } else {
    const [y, m] = hoy.split("-").map(Number);
    for (let i = 5; i >= 0; i--)
      claves.push(aFecha(new Date(y, m - 1 - i, 1)).slice(0, 7));
  }

  const desde = tipo === "mes" ? `${claves[0]}-01` : claves[0];
  const claveDe = (f) =>
    tipo === "dia" ? f : tipo === "semana" ? lunesDe(f) : f.slice(0, 7);

  const lista = await listaSalarios();
  const ventas = await ventasEnRango(desde, hoy);
  const grupos = new Map(
    claves.map((c) => [
      c,
      { clave: c, total: 0, numVentas: 0, dias: new Set() },
    ]),
  );
  for (const v of ventas) {
    const dia = aFecha(new Date(v.fecha));
    const g = grupos.get(claveDe(dia));
    g.total += v.total;
    g.numVentas += 1;
    g.dias.add(dia);
  }
  return [...grupos.values()].map(({ dias, ...g }) => {
    let salario = 0;
    for (const d of dias) salario += salarioDeDia(lista, d);
    return { ...g, salario, neto: g.total - salario };
  });
}

// ---------- Detalle de un día, venta por venta ----------
// Devuelve las ventas del día en orden cronológico. Cada una trae la hora,
// sus productos y el total acumulado del día hasta esa venta.
export async function ventasDelDia(fecha) {
  const ventas = (await ventasEnRango(fecha, fecha)).sort(
    (a, b) => a.fecha - b.fecha,
  );
  const items = await db.itemsVenta
    .where("ventaId")
    .anyOf(ventas.map((v) => v.id))
    .toArray();
  const nombres = Object.fromEntries(
    (await db.productos.toArray()).map((p) => [p.id, p.nombre]),
  );

  let acumulado = 0;
  return ventas.map((v) => {
    acumulado += v.total;
    return {
      id: v.id,
      fecha: v.fecha,
      total: v.total,
      metodoPago: v.metodoPago,
      acumulado,
      items: items
        .filter((i) => i.ventaId === v.id)
        .map((i) => ({
          productoId: i.productoId,
          nombre: nombres[i.productoId] ?? "Producto eliminado",
          cantidad: i.cantidad,
          subtotal: i.cantidad * i.precioUnitario,
        })),
    };
  });
}
