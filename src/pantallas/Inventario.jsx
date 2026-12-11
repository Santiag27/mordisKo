import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { agregarInventario, corregirInventario } from "../inventario";
import { useProteger } from "../useProteger";

export default function Inventario() {
  const [cantidades, setCantidades] = useState({}); // { productoId: "texto del input" }
  const [error, setError] = useState("");
  const [proteger, guardando] = useProteger();

  const datos = useLiveQuery(async () => ({
    productos: await db.productos.toArray(),
    movimientos: (await db.movimientos.orderBy("fecha").reverse().limit(15).toArray()),
  }));

  if (!datos) return null;
  const { productos, movimientos } = datos;
  const simples = productos.filter((p) => p.esCombo === 0 && p.activo === 1);
  const nombre = (id) => productos.find((p) => p.id === id)?.nombre ?? "(eliminado)";

  async function agregar(p) {
    const cant = Number(cantidades[p.id]);
    if (!Number.isInteger(cant) || cant <= 0)
      return setError("Escribe una cantidad entera mayor a 0");
    await proteger(async () => {
      try {
        await agregarInventario(p.id, cant);
        setCantidades({ ...cantidades, [p.id]: "" });
        setError("");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  async function corregir(p) {
    const texto = window.prompt(
      `¿Cuántas unidades de "${p.nombre}" hay realmente?`,
      String(p.stock ?? 0),
    );
    if (texto === null) return;
    await proteger(async () => {
      try {
        await corregirInventario(p.id, Number(texto));
        setError("");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  if (simples.length === 0)
    return <p>No hay productos. Créalos en la pestaña "Productos".</p>;

  return (
    <div>
      <h2>Inventario</h2>
      <p>Agrega unidades cada vez que compres o prepares más.</p>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Hay</th>
            <th>Agregar</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {simples.map((p) => (
            <tr key={p.id}>
              <td>{p.nombre}</td>
              <td style={{ color: (p.stock ?? 0) === 0 ? "crimson" : "inherit" }}>
                <strong>{p.stock ?? 0}</strong>
              </td>
              <td>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  style={{ width: 70 }}
                  value={cantidades[p.id] ?? ""}
                  onChange={(e) =>
                    setCantidades({ ...cantidades, [p.id]: e.target.value })
                  }
                  onKeyDown={(e) => e.key === "Enter" && agregar(p)}
                />{" "}
                <button onClick={() => agregar(p)} disabled={guardando}>
                  + Agregar
                </button>
              </td>
              <td>
                <button onClick={() => corregir(p)} disabled={guardando}>
                  Corregir
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Últimos movimientos</h3>
      {movimientos.length === 0 ? (
        <p>Todavía no has agregado nada.</p>
      ) : (
        <ul>
          {movimientos.map((m) => (
            <li key={m.id}>
              {new Date(m.fecha).toLocaleString("es-CO", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
              {" · "}
              {nombre(m.productoId)}
              {" · "}
              {m.tipo === "entrada"
                ? `+${m.cantidad}`
                : `corrección ${m.cantidad > 0 ? "+" : ""}${m.cantidad}`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
