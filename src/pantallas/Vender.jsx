import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { registrarVenta } from "../ventas";
import { useProteger } from "../useProteger";
import VentasHoy from "./VentasHoy";

export default function Vender() {
  const [carrito, setCarrito] = useState({}); // { productoId: cantidad }
  const [error, setError] = useState("");
  const [proteger, cobrando] = useProteger();

  const datos = useLiveQuery(async () => {
    const jornada = await db.jornadas.where("estado").equals("abierta").first();
    if (!jornada) return { jornada: null };
    return {
      jornada,
      productos: await db.productos.where("activo").equals(1).toArray(),
      stock: await db.stockJornada
        .where("jornadaId")
        .equals(jornada.id)
        .toArray(),
      comps: await db.componentesCombo.toArray(),
    };
  });

  if (!datos) return null;
  if (!datos.jornada)
    return <p>No hay jornada abierta. Ábrela en la pestaña "dia".</p>;

  const { jornada, productos, stock, comps } = datos;
  const porId = Object.fromEntries(productos.map((p) => [p.id, p]));

  // Cuánto stock simple consume lo que ya está en el pedido
  const usado = {};
  for (const [id, cant] of Object.entries(carrito)) {
    const p = porId[id];
    if (p.esCombo) {
      comps
        .filter((c) => c.comboId === p.id)
        .forEach((c) => {
          usado[c.productoId] = (usado[c.productoId] ?? 0) + c.cantidad * cant;
        });
    } else {
      usado[p.id] = (usado[p.id] ?? 0) + cant;
    }
  }
  const restante = (id) =>
    (stock.find((s) => s.productoId === id)?.cantidadActual ?? 0) -
    (usado[id] ?? 0);

  // Cuántas unidades más se pueden agregar de este producto
  function disponible(p) {
    if (!p.esCombo) return restante(p.id);
    const mios = comps.filter((c) => c.comboId === p.id);
    if (mios.length === 0) return 0;
    return Math.min(
      ...mios.map((c) => Math.floor(restante(c.productoId) / c.cantidad)),
    );
  }

  const total = Object.entries(carrito).reduce(
    (suma, [id, cant]) => suma + porId[id].precio * cant,
    0,
  );

  const agregar = (id) =>
    setCarrito({ ...carrito, [id]: (carrito[id] ?? 0) + 1 });
  const quitar = (id) => {
    const nuevo = { ...carrito, [id]: carrito[id] - 1 };
    if (nuevo[id] === 0) delete nuevo[id];
    setCarrito(nuevo);
  };

  async function cobrar(metodo) {
    const lineas = Object.entries(carrito).map(([id, cantidad]) => ({
      productoId: Number(id),
      cantidad,
    }));
    await proteger(async () => {
      try {
        await registrarVenta(jornada.id, lineas, metodo);
        setCarrito({});
        setError("");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {productos.map((p) => (
          <button
            key={p.id}
            disabled={disponible(p) <= 0 || cobrando}
            onClick={() => agregar(p.id)}
            style={{ padding: 16, fontSize: 16 }}
          >
            <strong>{p.nombre}</strong>
            <br />
            {pesos(p.precio)}
            <br />
            <small>quedan {disponible(p)}</small>
          </button>
        ))}
      </div>
      <h3>Pedido</h3>
      {Object.keys(carrito).length === 0 && (
        <p>Toca un producto para empezar.</p>
      )}
      <ul>
        {Object.entries(carrito).map(([id, cant]) => (
          <li key={id}>
            {cant} × {porId[id].nombre} — {pesos(porId[id].precio * cant)}{" "}
            <button onClick={() => quitar(id)} disabled={cobrando}>
              −
            </button>
          </li>
        ))}
      </ul>
      <h2>Total: {pesos(total)}</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <button
        disabled={total === 0 || cobrando}
        onClick={() => cobrar("efectivo")}
      >
        {cobrando ? "Cobrando…" : "Efectivo"}
      </button>{" "}
      <button
        disabled={total === 0 || cobrando}
        onClick={() => cobrar("transferencia")}
      >
        {cobrando ? "Cobrando…" : "Transferencia"}
      </button>
      <VentasHoy jornadaId={jornada.id} />
    </div>
  );
}
