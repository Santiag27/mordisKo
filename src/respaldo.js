import { db } from "./db.js";
import { fechaHoy } from "./fechas.js";

const TABLAS = [
  "productos",
  "componentesCombo",
  "movimientos",
  "ventas",
  "itemsVenta",
];
// Opcionales: un respaldo viejo sin estas tablas sigue siendo válido
const OPCIONALES = ["salarios", "bases", "salidas"];
const VERSION = 2;

export async function descargarRespaldo() {
  // Una sola transacción de lectura: todas las tablas se leen del mismo instante
  const datos = await db.transaction(
    "r",
    [...TABLAS, ...OPCIONALES].map((t) => db[t]),
    async () => {
      const resultado = {};
      for (const t of [...TABLAS, ...OPCIONALES])
        resultado[t] = await db[t].toArray();
      return resultado;
    },
  );

  const respaldo = {
    app: "mordisko",
    version: VERSION,
    exportadoEn: Date.now(),
    datos,
  };
  const blob = new Blob([JSON.stringify(respaldo)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `mordisko-respaldo-${fechaHoy()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  localStorage.setItem("ultimoRespaldo", String(Date.now()));
}

export async function importarRespaldo(archivo) {
  let respaldo;
  try {
    respaldo = JSON.parse(await archivo.text());
  } catch {
    throw new Error("El archivo no es un respaldo válido");
  }

  if (respaldo?.app !== "mordisko" || !respaldo.datos) {
    throw new Error("Este archivo no es un respaldo de mordisKo");
  }
  if (respaldo.version > VERSION) {
    throw new Error("El respaldo es de una versión más nueva de la app");
  }
  if (respaldo.version < VERSION) {
    throw new Error(
      "Este respaldo es de la versión con jornadas y ya no es compatible",
    );
  }
  for (const t of TABLAS) {
    if (!Array.isArray(respaldo.datos[t]))
      throw new Error(`Al respaldo le falta la tabla "${t}"`);
  }

  await db.transaction(
    "rw",
    [...TABLAS, ...OPCIONALES].map((t) => db[t]).concat(db.pedidos),
    async () => {
      // Los pedidos pendientes apuntan a productos que ya no existirán
      await db.pedidos.clear();
      for (const t of TABLAS) {
        await db[t].clear();
        await db[t].bulkAdd(respaldo.datos[t]);
      }
      for (const t of OPCIONALES) {
        if (!Array.isArray(respaldo.datos[t])) continue; // respaldo viejo: no se toca
        await db[t].clear();
        await db[t].bulkAdd(respaldo.datos[t]);
      }
    },
  );
}

export function ultimoRespaldo() {
  const t = Number(localStorage.getItem("ultimoRespaldo"));
  return t ? new Date(t) : null;
}
