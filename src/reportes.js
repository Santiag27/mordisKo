import { db } from "./db.js";
import { fechaHoy } from "./jornada.js";

// ---------- Utilidades de fechas (YYYY-MM-DD, hora local) ----------
function aFecha(d) {
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

function aDate(f) {
  const [y, m, d] = f.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function sumarDias(f, n) {
  const d = aDate(f);
  d.setDate(d.getDate() + n);
  return aFecha(d);
}

// Lunes de la semana a la que pertenece la fecha
export function lunesDe(f) {
  const d = aDate(f);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return aFecha(d);
}

// ---------- Consulta base ----------
async function ventasEnRango(desde, hasta) {
  const jornadas = await db.jornadas
    .where("fecha")
    .between(desde, hasta, true, true)
    .toArray();
  const fechaDeJornada = new Map(jornadas.map((j) => [j.id, j.fecha]));
  const ventas = (
    await db.ventas
      .where("jornadaId")
      .anyOf([...fechaDeJornada.keys()])
      .toArray()
  ).filter((v) => !v.anulada);
  return { ventas, fechaDeJornada };
}

// ---------- Resumen + ventas por producto ----------
export async function reporteRango(desde, hasta) {
  const { ventas } = await ventasEnRango(desde, hasta);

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

  const { ventas, fechaDeJornada } = await ventasEnRango(desde, hoy);
  const grupos = new Map(
    claves.map((c) => [c, { clave: c, total: 0, numVentas: 0 }]),
  );
  for (const v of ventas) {
    const g = grupos.get(claveDe(fechaDeJornada.get(v.jornadaId)));
    g.total += v.total;
    g.numVentas += 1;
  }
  return [...grupos.values()];
}
