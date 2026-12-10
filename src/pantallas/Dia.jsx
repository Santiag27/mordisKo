import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { abrirJornada, cerrarJornada, agregarStock } from "../jornada";
import { useProteger } from "../useProteger";

export default function Dia() {
  const [cantidades, setCantidades] = useState({});
  const [error, setError] = useState("");
  const [prodAgregar, setProdAgregar] = useState("");
  const [cantAgregar, setCantAgregar] = useState("");
  const [protegerAbrir, abriendo] = useProteger();
  const [protegerStock, agregandoStock] = useProteger();

  const datos = useLiveQuery(async () => {
    const jornada = await db.jornadas.where("estado").equals("abierta").first();
    const productos = await db.productos.toArray();
    const stock = jornada
      ? await db.stockJornada.where("jornadaId").equals(jornada.id).toArray()
      : [];
    return { jornada, productos, stock };
  });

  if (!datos) return null;
  const { jornada, productos, stock } = datos;

  // --- Sin jornada abierta: formulario de apertura ---
  if (!jornada) {
    const simples = productos.filter((p) => p.esCombo === 0 && p.activo === 1);

    const abrir = async () => {
      await protegerAbrir(async () => {
        const inicial = {};
        simples.forEach((p) => {
          inicial[p.id] = Number(cantidades[p.id]) || 0;
        });
        try {
          await abrirJornada(inicial);
          setCantidades({});
          setError("");
        } catch (e) {
          setError(e.message);
        }
      });
    };

    return (
      <div>
        <h2>Abrir el día</h2>
        <p>¿Con cuánto de cada producto empiezas hoy?</p>
        {simples.map((p) => (
          <label key={p.id} style={{ display: "block", margin: "8px 0" }}>
            {p.nombre}{" "}
            <input
              type="number"
              inputMode="numeric"
              min="0"
              style={{ width: 80 }}
              value={cantidades[p.id] ?? ""}
              onChange={(e) =>
                setCantidades({ ...cantidades, [p.id]: e.target.value })
              }
            />
          </label>
        ))}
        {error && <p style={{ color: "crimson" }}>{error}</p>}
        <button onClick={abrir} disabled={abriendo}>
          {abriendo ? "Abriendo…" : "Abrir jornada"}
        </button>
      </div>
    );
  }

  // --- Jornada abierta: resumen, reposición y cierre ---
  const nombre = (id) => productos.find((p) => p.id === id)?.nombre;
  const simplesActivos = productos.filter(
    (p) => p.esCombo === 0 && p.activo === 1,
  );

  const agregar = async () => {
    const pid = Number(prodAgregar || simplesActivos[0]?.id);
    const cant = Number(cantAgregar);
    if (!pid || !(cant > 0)) return;
    await protegerStock(async () => {
      await agregarStock(jornada.id, pid, cant);
      setCantAgregar("");
    });
  };

  const cerrar = async () => {
    if (window.confirm("¿Cerrar la jornada? Ya no podrás vender en ella.")) {
      await cerrarJornada(jornada.id);
    }
  };

  return (
    <div>
      <h2>Jornada del {jornada.fecha}</h2>
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Inicial</th>
            <th>Vendido</th>
            <th>Quedan</th>
          </tr>
        </thead>
        <tbody>
          {stock.map((s) => (
            <tr key={s.id}>
              <td>{nombre(s.productoId)}</td>
              <td>{s.cantidadInicial}</td>
              <td>{s.cantidadInicial - s.cantidadActual}</td>
              <td>{s.cantidadActual}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Agregar stock</h3>
      <select
        value={prodAgregar || simplesActivos[0]?.id || ""}
        onChange={(e) => setProdAgregar(e.target.value)}
      >
        {simplesActivos.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre}
          </option>
        ))}
      </select>{" "}
      <input
        type="number"
        inputMode="numeric"
        min="1"
        style={{ width: 80 }}
        value={cantAgregar}
        onChange={(e) => setCantAgregar(e.target.value)}
      />{" "}
      <button onClick={agregar} disabled={agregandoStock}>
        {agregandoStock ? "Agregando…" : "Agregar"}
      </button>
      <div style={{ marginTop: 16 }}>
        <button onClick={cerrar}>Cerrar jornada</button>
      </div>
    </div>
  );
}
