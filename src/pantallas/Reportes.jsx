import { useState, useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { fechaHoy } from "../fechas";
import {
  lunesDe,
  sumarDias,
  reporteRango,
  comparacion,
  ventasDelDia,
  salarioEnRango,
} from "../reportes";
import { baseDelDia, guardarBase, baseEnRango } from "../bases";

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;
const dinero = (n) => (n < 0 ? `−${pesos(-n)}` : pesos(n));

const hora = (ms) =>
  new Date(ms).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });

const aDate = (clave) => {
  const [y, m, d] = clave.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const fechaLarga = (clave) =>
  aDate(clave).toLocaleDateString("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

function etiqueta(tipo, clave) {
  if (tipo === "mes") {
    const [y, m] = clave.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("es-CO", {
      month: "short",
      year: "numeric",
    });
  }
  const fecha = aDate(clave);
  return tipo === "semana"
    ? `Sem. ${fecha.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}`
    : `${fecha.toLocaleDateString("es-CO", { weekday: "short" })} ${fecha.getDate()} ${fecha.toLocaleDateString("es-CO", { month: "short" })}`;
}

function Resumen({ reporte, descuento, base }) {
  const masVendido = reporte.productos[0];
  const neta = reporte.total - (descuento ?? 0);
  return (
    <>
      <section className="hero">
        <dl className="cuentas">
          <div className="principal">
            <dt>Total vendido</dt>
            <dd>{pesos(reporte.total)}</dd>
          </div>
          {descuento !== undefined && (
            <>
              <div>
                <dt>Salario empleados</dt>
                <dd>−{pesos(descuento)}</dd>
              </div>
              <div className={`neta${neta < 0 ? " negativa" : ""}`}>
                <dt>Ganancia neta</dt>
                <dd>{dinero(neta)}</dd>
              </div>
            </>
          )}
        </dl>
      </section>

      <section className="resumen">
        {base !== undefined && (
          <dl className="cuentas caja">
            <div>
              <dt>Base de caja</dt>
              <dd>{pesos(base)}</dd>
            </div>
            <div>
              <dt>Efectivo vendido</dt>
              <dd>+{pesos(reporte.porMetodo.efectivo)}</dd>
            </div>
            <div className="total-caja">
              <dt>Debe haber en caja</dt>
              <dd>{pesos(base + reporte.porMetodo.efectivo)}</dd>
            </div>
          </dl>
        )}
        <dl className="datos">
          <div>
            <dt>Ventas</dt>
            <dd>{reporte.numVentas}</dd>
          </div>
          <div>
            <dt>Efectivo</dt>
            <dd>{pesos(reporte.porMetodo.efectivo)}</dd>
          </div>
          <div>
            <dt>Transferencia</dt>
            <dd>{pesos(reporte.porMetodo.transferencia)}</dd>
          </div>
          {masVendido && (
            <div>
              <dt>Más vendido</dt>
              <dd>
                {masVendido.nombre} ({masVendido.cantidad})
              </dd>
            </div>
          )}
        </dl>
      </section>
    </>
  );
}

function TablaProductos({ reporte }) {
  return (
    <>
      <h3>Ventas por producto</h3>
      {reporte.productos.length === 0 ? (
        <p className="vacio">Sin ventas en este rango.</p>
      ) : (
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th className="num">Cantidad</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {reporte.productos.map((f) => (
                <tr key={f.productoId}>
                  <td>
                    {f.nombre}
                    {f.esCombo ? " (combo)" : ""}
                  </td>
                  <td className="num">{f.cantidad}</td>
                  <td className="num">{pesos(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// Se vuelve a crear al cambiar de día (key), así el campo siempre parte del valor guardado
function EditorBase({ fecha, base }) {
  const [texto, setTexto] = useState(base ? String(base) : "");
  const [msg, setMsg] = useState("");

  const guardar = async () => {
    const n = texto === "" ? 0 : Math.round(Number(texto));
    if (!(n >= 0)) return setMsg("Escribe un valor válido");
    await guardarBase(fecha, n);
    setMsg("Base guardada");
  };

  return (
    <div className="bloque base-editor">
      <label>
        Base de caja del día
        <span className="fila-form">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setMsg("");
            }}
            placeholder="Ej. 100000"
          />
          <button className="primario" onClick={guardar}>
            Guardar
          </button>
        </span>
      </label>
      {msg && (
        <p
          className={msg === "Base guardada" ? "exito" : "error"}
          style={{ margin: "8px 0 0" }}
        >
          {msg}
        </p>
      )}
    </div>
  );
}

// ======================= Vista principal: un día =======================
function ReporteDia({ fecha, setFecha, onVerPeriodos }) {
  const hoy = fechaHoy();
  const esHoy = fecha === hoy;

  const reporte = useLiveQuery(
    () => (fecha ? reporteRango(fecha, fecha) : null),
    [fecha],
  );
  const ventas = useLiveQuery(
    () => (fecha ? ventasDelDia(fecha) : []),
    [fecha],
  );
  const descuento = useLiveQuery(
    () => (fecha ? salarioEnRango(fecha, fecha) : 0),
    [fecha],
  );
  const base = useLiveQuery(() => (fecha ? baseDelDia(fecha) : 0), [fecha]);

  return (
    <div>
      <h2>Reportes</h2>

      <div className="dia-nav">
        <button
          aria-label="Día anterior"
          onClick={() => fecha && setFecha(sumarDias(fecha, -1))}
        >
          ‹
        </button>
        <input
          type="date"
          aria-label="Fecha del reporte"
          value={fecha}
          max={hoy}
          onChange={(e) => setFecha(e.target.value)}
        />
        <button
          aria-label="Día siguiente"
          disabled={esHoy}
          onClick={() => fecha && setFecha(sumarDias(fecha, 1))}
        >
          ›
        </button>
      </div>

      <div className="dia-titulo">
        <h3>{fecha ? fechaLarga(fecha) : "Elige una fecha"}</h3>
        {esHoy ? (
          <span className="chip aviso">Hoy</span>
        ) : (
          <button className="pequeno" onClick={() => setFecha(hoy)}>
            Ir a hoy
          </button>
        )}
      </div>

      {base !== undefined && (
        <EditorBase key={fecha} fecha={fecha} base={base} />
      )}

      {reporte && (
        <Resumen reporte={reporte} descuento={descuento} base={base} />
      )}

      <h3>Ventas del día</h3>
      {ventas && ventas.length === 0 && (
        <p className="vacio">Sin ventas este día.</p>
      )}
      {ventas && ventas.length > 0 && (
        <ol className="lista">
          {ventas.map((v) => (
            <li key={v.id} className="venta">
              <time>{hora(v.fecha)}</time>
              <div>
                {v.items.map((i) => (
                  <div key={i.productoId}>
                    {i.cantidad}× {i.nombre}
                  </div>
                ))}
                <span className="pago">{v.metodoPago}</span>
              </div>
              <div className="importe">
                <strong>{pesos(v.total)}</strong>
                <small>Acumulado {pesos(v.acumulado)}</small>
              </div>
            </li>
          ))}
        </ol>
      )}

      {reporte && <TablaProductos reporte={reporte} />}

      <button className="ver-periodos" onClick={onVerPeriodos}>
        Ver periodos y comparar
      </button>
    </div>
  );
}

// ================= Vista secundaria: periodos y comparación =================
function Segmentos({ opciones, valor, onCambiar }) {
  return (
    <div className="segmentos">
      {opciones.map(([v, texto]) => (
        <button
          key={v}
          aria-pressed={valor === v}
          onClick={() => onCambiar(v)}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}

function Periodos({ onVolver }) {
  const hoy = fechaHoy();
  const [rango, setRango] = useState("semana");
  const [desdeP, setDesdeP] = useState(hoy);
  const [hastaP, setHastaP] = useState(hoy);
  const [agrupar, setAgrupar] = useState("dia");

  const [desde, hasta] = {
    hoy: [hoy, hoy],
    semana: [lunesDe(hoy), hoy],
    mes: [`${hoy.slice(0, 8)}01`, hoy],
    personalizado: [desdeP, hastaP],
  }[rango];

  const reporte = useLiveQuery(
    () =>
      desde && hasta && desde <= hasta ? reporteRango(desde, hasta) : null,
    [desde, hasta],
  );
  const descuento = useLiveQuery(
    () =>
      desde && hasta && desde <= hasta ? salarioEnRango(desde, hasta) : 0,
    [desde, hasta],
  );
  const baseRango = useLiveQuery(
    () => (desde && hasta && desde <= hasta ? baseEnRango(desde, hasta) : 0),
    [desde, hasta],
  );
  const comp = useLiveQuery(() => comparacion(agrupar), [agrupar]);

  return (
    <div>
      <button className="volver pequeno" onClick={onVolver}>
        ‹ Volver al día
      </button>
      <h2 style={{ marginTop: 14 }}>Reportes por periodo</h2>

      <Segmentos
        valor={rango}
        onCambiar={setRango}
        opciones={[
          ["hoy", "Hoy"],
          ["semana", "Semana"],
          ["mes", "Mes"],
          ["personalizado", "Fechas"],
        ]}
      />
      {rango === "personalizado" && (
        <div className="rango-fechas">
          <label>
            Desde
            <input
              type="date"
              value={desdeP}
              onChange={(e) => setDesdeP(e.target.value)}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={hastaP}
              onChange={(e) => setHastaP(e.target.value)}
            />
          </label>
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        {reporte === null && (
          <p className="vacio">Elige un rango de fechas válido.</p>
        )}
        {reporte && (
          <>
            <Resumen
              reporte={reporte}
              descuento={descuento}
              base={baseRango}
            />
            <TablaProductos reporte={reporte} />
          </>
        )}
      </div>

      <h3>Comparar periodos</h3>
      <Segmentos
        valor={agrupar}
        onCambiar={setAgrupar}
        opciones={[
          ["dia", "Días"],
          ["semana", "Semanas"],
          ["mes", "Meses"],
        ]}
      />
      {comp && (
        <div className="tabla" style={{ marginTop: 10 }}>
          <table className="comp">
            <thead>
              <tr>
                <th>Periodo</th>
                <th className="num">Ventas</th>
                <th className="num">Total</th>
                <th className="num">Ganancia neta</th>
                <th className="num">vs anterior</th>
              </tr>
            </thead>
            <tbody>
              {comp.map((g, i) => {
                const dif = i > 0 ? g.total - comp[i - 1].total : null;
                return (
                  <tr key={g.clave}>
                    <td>{etiqueta(agrupar, g.clave)}</td>
                    <td className="num">{g.numVentas}</td>
                    <td className="num">{pesos(g.total)}</td>
                    <td className="num">{dinero(g.neto)}</td>
                    <td
                      className={`num ${dif > 0 ? "sube" : dif < 0 ? "baja" : ""}`}
                    >
                      {dif === null
                        ? "—"
                        : `${dif > 0 ? "+" : dif < 0 ? "−" : ""}${pesos(Math.abs(dif))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function Reportes() {
  // La vista vive en el historial del navegador, así el gesto de "atrás"
  // desde periodos vuelve al día en vez de salir de Reportes.
  const [vista, setVista] = useState(() => history.state?.vista ?? "dia");
  const [fecha, setFecha] = useState(fechaHoy());

  useEffect(() => {
    const alNavegar = (e) => setVista(e.state?.vista ?? "dia");
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);

  const verPeriodos = () => {
    history.pushState({ tab: "reportes", vista: "periodos" }, "");
    setVista("periodos");
  };

  return vista === "dia" ? (
    <ReporteDia
      fecha={fecha}
      setFecha={setFecha}
      onVerPeriodos={verPeriodos}
    />
  ) : (
    <Periodos onVolver={() => history.back()} />
  );
}
