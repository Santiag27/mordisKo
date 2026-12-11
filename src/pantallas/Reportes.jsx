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

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

const hora = (ms) =>
  new Date(ms).toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });

function etiqueta(tipo, clave) {
  if (tipo === "mes") {
    const [y, m] = clave.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("es-CO", {
      month: "long",
      year: "numeric",
    });
  }
  const [y, m, d] = clave.split("-").map(Number);
  const fecha = new Date(y, m - 1, d);
  return tipo === "semana"
    ? `Semana del ${fecha.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}`
    : fecha.toLocaleDateString("es-CO", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
}

function Resumen({ reporte, descuento }) {
  const masVendido = reporte.productos[0];
  return (
    <>
      <h3>Resumen</h3>
      <p>
        Total vendido: <strong>{pesos(reporte.total)}</strong>
      </p>
      {descuento !== undefined && (
        <>
          <p>Salario empleados: −{pesos(descuento)}</p>
          <p>
            Ganancia neta: <strong>{pesos(reporte.total - descuento)}</strong>
          </p>
        </>
      )}
      <p>Número de ventas: {reporte.numVentas}</p>
      <p>Efectivo: {pesos(reporte.porMetodo.efectivo)}</p>
      <p>Transferencia: {pesos(reporte.porMetodo.transferencia)}</p>
      {masVendido && (
        <p>
          Más vendido: <strong>{masVendido.nombre}</strong> (
          {masVendido.cantidad})
        </p>
      )}
    </>
  );
}

function TablaProductos({ reporte }) {
  return (
    <>
      <h3>Ventas por producto</h3>
      {reporte.productos.length === 0 ? (
        <p>Sin ventas en este rango.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Cantidad</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {reporte.productos.map((f) => (
              <tr key={f.productoId}>
                <td>
                  {f.nombre}
                  {f.esCombo ? " (combo)" : ""}
                </td>
                <td>{f.cantidad}</td>
                <td>{pesos(f.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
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

  const titulo = fecha ? etiqueta("dia", fecha) : "Elige una fecha";

  return (
    <div>
      <h2>Reportes</h2>

      <div>
        <button onClick={() => fecha && setFecha(sumarDias(fecha, -1))}>
          ← Día anterior
        </button>{" "}
        <input
          type="date"
          value={fecha}
          max={hoy}
          onChange={(e) => setFecha(e.target.value)}
        />{" "}
        <button
          disabled={esHoy}
          onClick={() => fecha && setFecha(sumarDias(fecha, 1))}
        >
          Día siguiente →
        </button>{" "}
        <button disabled={esHoy} onClick={() => setFecha(hoy)}>
          Hoy
        </button>
      </div>

      <h3>{esHoy ? `Hoy · ${titulo}` : titulo}</h3>

      {reporte && <Resumen reporte={reporte} descuento={descuento} />}

      <h3>Ventas del día</h3>
      {ventas && ventas.length === 0 && <p>Sin ventas este día.</p>}
      {ventas && ventas.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Hora</th>
              <th>Productos</th>
              <th>Pago</th>
              <th>Venta</th>
              <th>Acumulado</th>
            </tr>
          </thead>
          <tbody>
            {ventas.map((v) => (
              <tr key={v.id}>
                <td>{hora(v.fecha)}</td>
                <td>
                  {v.items.map((i) => (
                    <div key={i.productoId}>
                      {i.cantidad}× {i.nombre}
                    </div>
                  ))}
                </td>
                <td>{v.metodoPago}</td>
                <td>{pesos(v.total)}</td>
                <td>
                  <strong>{pesos(v.acumulado)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {reporte && <TablaProductos reporte={reporte} />}

      <p>
        <button onClick={onVerPeriodos}>Ver periodos y comparar →</button>
      </p>
    </div>
  );
}

// ================= Vista secundaria: periodos y comparación =================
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
    () => (desde && hasta && desde <= hasta ? salarioEnRango(desde, hasta) : 0),
    [desde, hasta],
  );
  const comp = useLiveQuery(() => comparacion(agrupar), [agrupar]);

  return (
    <div>
      <p>
        <button onClick={onVolver}>← Volver al día</button>
      </p>
      <h2>Reportes por periodo</h2>

      {/* ---------- Rango ---------- */}
      <div>
        {[
          ["hoy", "Hoy"],
          ["semana", "Esta semana"],
          ["mes", "Este mes"],
          ["personalizado", "Fechas"],
        ].map(([valor, texto]) => (
          <button
            key={valor}
            disabled={rango === valor}
            onClick={() => setRango(valor)}
          >
            {texto}
          </button>
        ))}
      </div>
      {rango === "personalizado" && (
        <p>
          Desde{" "}
          <input
            type="date"
            value={desdeP}
            onChange={(e) => setDesdeP(e.target.value)}
          />{" "}
          hasta{" "}
          <input
            type="date"
            value={hastaP}
            onChange={(e) => setHastaP(e.target.value)}
          />
        </p>
      )}

      {reporte === null && <p>Elige un rango de fechas válido.</p>}
      {reporte && (
        <>
          <Resumen reporte={reporte} descuento={descuento} />
          <TablaProductos reporte={reporte} />
        </>
      )}

      {/* ---------- Comparación ---------- */}
      <h3>Comparar periodos</h3>
      <div>
        {[
          ["dia", "Días"],
          ["semana", "Semanas"],
          ["mes", "Meses"],
        ].map(([valor, texto]) => (
          <button
            key={valor}
            disabled={agrupar === valor}
            onClick={() => setAgrupar(valor)}
          >
            {texto}
          </button>
        ))}
      </div>
      {comp && (
        <table>
          <thead>
            <tr>
              <th>Periodo</th>
              <th>Ventas</th>
              <th>Total</th>
              <th>Ganancia neta</th>
              <th>vs anterior</th>
            </tr>
          </thead>
          <tbody>
            {comp.map((g, i) => {
              const dif = i > 0 ? g.total - comp[i - 1].total : null;
              return (
                <tr key={g.clave}>
                  <td>{etiqueta(agrupar, g.clave)}</td>
                  <td>{g.numVentas}</td>
                  <td>{pesos(g.total)}</td>
                  <td>{pesos(g.neto)}</td>
                  <td>
                    {dif === null
                      ? "—"
                      : `${dif > 0 ? "+" : dif < 0 ? "−" : ""}${pesos(Math.abs(dif))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
    <ReporteDia fecha={fecha} setFecha={setFecha} onVerPeriodos={verPeriodos} />
  ) : (
    <Periodos onVolver={() => history.back()} />
  );
}
