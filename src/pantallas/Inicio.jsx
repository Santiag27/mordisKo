import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { fechaHoy } from "../fechas";
import { sumarDias, reporteRango, salarioEnRango } from "../reportes";
import { STOCK_BAJO } from "../config";
import { Icono } from "../Icono";
import { ICONOS } from "../iconos";

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;
const dinero = (n) => (n < 0 ? `−${pesos(-n)}` : pesos(n));

const ATAJOS = [
  ["vender", "Vender"],
  ["inventario", "Inventario"],
  ["productos", "Productos"],
  ["reportes", "Reportes"],
  ["salario", "Salario"],
  ["salidas", "Salidas"],
  ["respaldo", "Respaldo"],
];

function textoAlerta(p) {
  const n = p.stock ?? 0;
  if (n === 0) return `${p.nombre} está agotado`;
  if (n === 1) return `Queda 1 unidad de ${p.nombre}`;
  return `Quedan ${n} unidades de ${p.nombre}`;
}

export default function Inicio({ irA }) {
  const hoy = fechaHoy();

  const ventas = useLiveQuery(async () => {
    const [h, a, salario] = await Promise.all([
      reporteRango(hoy, hoy),
      reporteRango(sumarDias(hoy, -1), sumarDias(hoy, -1)),
      salarioEnRango(hoy, hoy),
    ]);
    return {
      total: h.total,
      num: h.numVentas,
      neta: h.total - salario,
      ayer: a.total,
    };
  }, [hoy]);

  const alertas = useLiveQuery(async () => {
    const todos = await db.productos.toArray();
    return todos
      .filter((p) => p.esCombo === 0 && p.activo === 1)
      .filter((p) => (p.stock ?? 0) <= STOCK_BAJO)
      .sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
  }, []);

  const pendientes = useLiveQuery(() => db.pedidos.count(), []);

  const pct =
    ventas && ventas.ayer > 0
      ? Math.round(((ventas.total - ventas.ayer) / ventas.ayer) * 100)
      : null;

  return (
    <div>
      <div className="saludo">
        <h2>Hola 👋</h2>
        <p className="nota">¡Qué bueno verte de nuevo!</p>
      </div>

      {ventas && (
        <button className="hero hero-link" onClick={() => irA("reportes")}>
          <span className="hero-fila">
            <span>
              <span className="hero-etiqueta">Ventas hoy</span>
              <strong className="hero-total">{pesos(ventas.total)}</strong>
            </span>
            {pct !== null && (
              <span className={`hero-pct ${pct >= 0 ? "sube" : "baja"}`}>
                <b>
                  {pct >= 0 ? "↑" : "↓"} {Math.abs(pct)}%
                </b>
                <small>vs. ayer</small>
              </span>
            )}
          </span>
          <span className="hero-pie">
            <span>
              {ventas.num} {ventas.num === 1 ? "venta" : "ventas"}
            </span>
            <span>Ganancia neta {dinero(ventas.neta)}</span>
          </span>
        </button>
      )}

      {pendientes > 0 && (
        <button className="aviso-pedidos" onClick={() => irA("vender")}>
          <span>
            {pendientes === 1
              ? "Tienes 1 pedido sin cobrar"
              : `Tienes ${pendientes} pedidos sin cobrar`}
          </span>
          <span className="enlace-texto">Ver ›</span>
        </button>
      )}

      <div className="atajos">
        {ATAJOS.map(([tab, texto]) => (
          <button key={tab} className="atajo" onClick={() => irA(tab)}>
            <span className="atajo-icono">
              <Icono d={ICONOS[tab]} />
            </span>
            {texto}
          </button>
        ))}
      </div>

      <div className="titulo-fila">
        <h3>Alertas</h3>
        {alertas && alertas.length > 0 && (
          <button className="enlace" onClick={() => irA("inventario")}>
            Ver todas ›
          </button>
        )}
      </div>
      {alertas && alertas.length === 0 && (
        <p className="vacio">Todo en orden: ningún producto con poco stock.</p>
      )}
      {alertas && alertas.length > 0 && (
        <ul className="lista">
          {alertas.slice(0, 3).map((p) => (
            <li key={p.id} className="sin-pad">
              <button className="fila-boton" onClick={() => irA("inventario")}>
                <span className="alerta-icono">
                  <Icono d={ICONOS.alerta} />
                </span>
                <span className="fila-texto">
                  <strong>{textoAlerta(p)}</strong>
                  <small className="rojo">
                    {(p.stock ?? 0) === 0 ? "Agotado" : "Stock bajo"}
                  </small>
                </span>
                <span className="flecha">
                  <Icono d={ICONOS.flecha} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
