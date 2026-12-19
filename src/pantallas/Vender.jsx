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

  const datos = useLiveQuery(async () => ({
    todos: await db.productos.toArray(),
    comps: await db.componentesCombo.toArray(),
  }));

  if (!datos) return null;

  const { todos, comps } = datos;
  // Se venden solo los activos, pero el inventario de un componente de combo
  // se lee aunque ese componente esté desactivado
  const productos = todos.filter((p) => p.activo === 1);
  const porId = Object.fromEntries(todos.map((p) => [p.id, p]));

  if (productos.length === 0)
    return (
      <p className="vacio">
        No hay productos. Créalos en la pestaña "Productos".
      </p>
    );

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
  const restante = (id) => (porId[id]?.stock ?? 0) - (usado[id] ?? 0);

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
        await registrarVenta(lineas, metodo);
        setCarrito({});
        setError("");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

  const lineas = Object.entries(carrito);

  return (
    <div>
      <h2>Vender</h2>
      <div className="tiles">
        {productos.map((p) => {
          const quedan = disponible(p);
          const cant = carrito[p.id] ?? 0;
          return (
            <button
              key={p.id}
              className={`tile${cant > 0 ? " enpedido" : ""}${quedan <= 0 ? " agotado" : ""}`}
              disabled={quedan <= 0 || cobrando}
              onClick={() => agregar(p.id)}
            >
              {cant > 0 && (
                <span key={cant} className="cant">
                  {cant}
                </span>
              )}
              <span className="nombre">
                {p.nombre}
                {p.esCombo ? <span className="chip">combo</span> : null}
              </span>
              <span className="precio">{pesos(p.precio)}</span>
              <span className="quedan">
                {quedan > 0
                  ? `quedan ${quedan}`
                  : cant > 0
                    ? "Sin más unidades"
                    : "Agotado"}
              </span>
              <span className="mas" aria-hidden="true">
                +
              </span>
            </button>
          );
        })}
      </div>

      <h3>Pedido</h3>
      {lineas.length === 0 ? (
        <p className="vacio">Toca un producto para empezar.</p>
      ) : (
        <ul className="lista pedido">
          {lineas.map(([id, cant]) => (
            <li key={id}>
              <span className="linea">
                <strong>{porId[id].nombre}</strong>
                <small>{pesos(porId[id].precio * cant)}</small>
              </span>
              <span className="stepper">
                <button
                  aria-label={`Quitar una unidad de ${porId[id].nombre}`}
                  onClick={() => quitar(id)}
                  disabled={cobrando}
                >
                  −
                </button>
                <b>{cant}</b>
                <button
                  aria-label={`Agregar una unidad de ${porId[id].nombre}`}
                  onClick={() => agregar(id)}
                  disabled={disponible(porId[id]) <= 0 || cobrando}
                >
                  +
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {total > 0 && (
        <div className="cobro">
          <div className="total">
            <span>Total</span>
            <strong>{pesos(total)}</strong>
          </div>
          <div className="cobro-botones">
            <button
              className="primario"
              disabled={cobrando}
              onClick={() => cobrar("efectivo")}
            >
              {cobrando ? "Cobrando…" : "Efectivo"}
            </button>
            <button
              className="oscuro"
              disabled={cobrando}
              onClick={() => cobrar("transferencia")}
            >
              {cobrando ? "Cobrando…" : "Transferencia"}
            </button>
          </div>
        </div>
      )}

      <VentasHoy />
    </div>
  );
}
