import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import {
  listaPedidos,
  crearPedido,
  cambiarCantidad,
  descartarPedido,
  cobrarPedido,
} from "../pedidos";
import { useProteger } from "../useProteger";
import { GRUPOS, SIN_GRUPO, grupoDe } from "../config";
import VentasHoy from "./VentasHoy";

const LLAVE_ACTIVO = "pedidoActivo";
const LLAVE_GRUPO = "grupoVender";
const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

export default function Vender() {
  const [error, setError] = useState("");
  const [proteger, cobrando] = useProteger();
  // El pedido que se está atendiendo; se recuerda aunque cambies de sección
  const [activoId, setActivoId] = useState(
    () => Number(localStorage.getItem(LLAVE_ACTIVO)) || null,
  );
  const elegir = (id) => {
    setActivoId(id);
    if (id) localStorage.setItem(LLAVE_ACTIVO, String(id));
    else localStorage.removeItem(LLAVE_ACTIVO);
  };

  // El grupo que se está viendo; también se recuerda al cambiar de sección
  const [grupoSel, setGrupoSel] = useState(
    () => localStorage.getItem(LLAVE_GRUPO) || "Todos",
  );
  const elegirGrupo = (g) => {
    setGrupoSel(g);
    localStorage.setItem(LLAVE_GRUPO, g);
  };

  const datos = useLiveQuery(async () => ({
    todos: await db.productos.toArray(),
    comps: await db.componentesCombo.toArray(),
    pedidos: await listaPedidos(),
  }));

  if (!datos) return null;

  const { todos, comps, pedidos } = datos;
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

  // Botones de grupo: solo los que tienen productos, en el orden de config.js
  const grupos = [
    "Todos",
    ...[...GRUPOS, SIN_GRUPO].filter((g) =>
      productos.some((p) => grupoDe(p) === g),
    ),
  ];
  const grupoActivo = grupos.includes(grupoSel) ? grupoSel : "Todos";
  const visibles =
    grupoActivo === "Todos"
      ? productos
      : productos.filter((p) => grupoDe(p) === grupoActivo);

  // El pedido activo: el elegido, o si ya no existe, el más antiguo que siga abierto
  const activo = pedidos.find((p) => p.id === activoId) ?? pedidos[0] ?? null;
  const items = activo
    ? Object.entries(activo.items).filter(([id]) => porId[id])
    : [];

  // Cuánto stock simple tienen apartado TODOS los pedidos abiertos
  const usado = {};
  for (const ped of pedidos) {
    for (const [id, cant] of Object.entries(ped.items)) {
      const p = porId[id];
      if (!p) continue;
      if (p.esCombo) {
        comps
          .filter((c) => c.comboId === p.id)
          .forEach((c) => {
            usado[c.productoId] =
              (usado[c.productoId] ?? 0) + c.cantidad * cant;
          });
      } else {
        usado[p.id] = (usado[p.id] ?? 0) + cant;
      }
    }
  }
  const restante = (id) => (porId[id]?.stock ?? 0) - (usado[id] ?? 0);

  // Unidades del pedido activo que hay en cada grupo (para el numerito del botón)
  const enGrupo = (g) =>
    items.reduce(
      (suma, [id, cant]) => (grupoDe(porId[id]) === g ? suma + cant : suma),
      0,
    );

  // Cuántas unidades más se pueden agregar de este producto
  function disponible(p) {
    if (!p.esCombo) return restante(p.id);
    const mios = comps.filter((c) => c.comboId === p.id);
    if (mios.length === 0) return 0;
    return Math.min(
      ...mios.map((c) => Math.floor(restante(c.productoId) / c.cantidad)),
    );
  }

  const totalDe = (ped) =>
    Object.entries(ped.items).reduce(
      (suma, [id, cant]) => suma + (porId[id]?.precio ?? 0) * cant,
      0,
    );
  const total = activo ? totalDe(activo) : 0;

  async function agregar(productoId) {
    const pedidoId = activo?.id ?? (await crearPedido());
    elegir(pedidoId);
    await cambiarCantidad(pedidoId, productoId, 1);
  }
  const quitar = (productoId) => cambiarCantidad(activo.id, productoId, -1);

  async function nuevoPedido() {
    elegir(await crearPedido());
    setError("");
  }

  async function cancelarPedido() {
    if (
      items.length > 0 &&
      !window.confirm(`¿Cancelar el Pedido ${activo.numero}? Se borra lo anotado.`)
    )
      return;
    await descartarPedido(activo.id);
    elegir(null);
    setError("");
  }

  async function cobrar(metodo) {
    await proteger(async () => {
      try {
        await cobrarPedido(activo.id, metodo);
        elegir(null);
        setError("");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  return (
    <div>
      <h2>Vender</h2>

      {pedidos.length > 0 && (
        <div className="pedidos-fila">
          {pedidos.map((ped) => (
            <button
              key={ped.id}
              className="pedido-chip"
              aria-pressed={ped.id === activo.id}
              onClick={() => {
                elegir(ped.id);
                setError("");
              }}
            >
              <b>Pedido {ped.numero}</b>
              <small>{pesos(totalDe(ped))}</small>
            </button>
          ))}
          <button className="pedido-nuevo" onClick={nuevoPedido}>
            + Nuevo pedido
          </button>
        </div>
      )}

      <div className="grupos-fila">
        {grupos.map((g) => {
          const n = g === "Todos" ? 0 : enGrupo(g);
          return (
            <button
              key={g}
              className="grupo-chip"
              aria-pressed={g === grupoActivo}
              onClick={() => elegirGrupo(g)}
            >
              {g}
              {n > 0 && <span className="grupo-n">{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="tiles">
        {visibles.map((p) => {
          const quedan = disponible(p);
          const cant = activo?.items[p.id] ?? 0;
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

      <div className="titulo-fila">
        <h3>{activo ? `Pedido ${activo.numero}` : "Pedido"}</h3>
        {activo && (
          <button
            className="peligro pequeno"
            onClick={cancelarPedido}
            disabled={cobrando}
          >
            Cancelar pedido
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="vacio">Toca un producto para empezar.</p>
      ) : (
        <ul className="lista pedido">
          {items.map(([id, cant]) => (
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
            <span>Total Pedido {activo.numero}</span>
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
