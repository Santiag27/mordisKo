import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { agregarInventario, corregirInventario } from "../inventario";
import { useProteger } from "../useProteger";

// Desde esta cantidad hacia abajo se avisa "Stock bajo"
const STOCK_BAJO = 5;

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
    return (
      <p className="vacio">
        No hay productos. Créalos en la pestaña "Productos".
      </p>
    );

  return (
    <div>
      <h2>Inventario</h2>
      <p className="nota">
        Agrega unidades cada vez que compres o prepares más.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ul className="lista">
        {simples.map((p) => (
          <li key={p.id}>
            <div className="fila-item">
              <span>
                <strong>{p.nombre}</strong>{" "}
                {(p.stock ?? 0) <= STOCK_BAJO && (
                  <span className="chip alerta">Stock bajo</span>
                )}
              </span>
              <span>
                <span className={`stock${(p.stock ?? 0) === 0 ? " cero" : ""}`}>
                  {p.stock ?? 0}
                </span>{" "}
                <small>hay</small>
              </span>
            </div>
            <div className="fila-form" style={{ marginTop: 10 }}>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                aria-label={`Unidades a agregar de ${p.nombre}`}
                placeholder="Cantidad"
                value={cantidades[p.id] ?? ""}
                onChange={(e) =>
                  setCantidades({ ...cantidades, [p.id]: e.target.value })
                }
                onKeyDown={(e) => e.key === "Enter" && agregar(p)}
              />
              <button
                className="primario"
                onClick={() => agregar(p)}
                disabled={guardando}
              >
                Agregar
              </button>
              <button onClick={() => corregir(p)} disabled={guardando}>
                Corregir
              </button>
            </div>
          </li>
        ))}
      </ul>

      <h3>Últimos movimientos</h3>
      {movimientos.length === 0 ? (
        <p className="vacio">Todavía no has agregado nada.</p>
      ) : (
        <ul className="lista">
          {movimientos.map((m) => (
            <li key={m.id} className="fila-item">
              <span>
                {nombre(m.productoId)}
                <br />
                <small>
                  {new Date(m.fecha).toLocaleString("es-CO", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </span>
              <span className="mov-cant">
                {m.tipo === "entrada"
                  ? `+${m.cantidad}`
                  : `corrección ${m.cantidad > 0 ? "+" : ""}${m.cantidad}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
