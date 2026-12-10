import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { fechaHoy } from "../jornada";
import { lunesDe, reporteRango, comparacion } from "../reportes";

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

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

export default function Reportes() {
  const hoy = fechaHoy();
  const [rango, setRango] = useState("hoy");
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
  const comp = useLiveQuery(() => comparacion(agrupar), [agrupar]);

  const masVendido = reporte?.productos[0];

  return (
    <div>
      <h2>Reportes</h2>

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

      {/* ---------- Resumen ---------- */}
      {reporte === null && <p>Elige un rango de fechas válido.</p>}
      {reporte && (
        <>
          <h3>Resumen</h3>
          <p>
            Total vendido: <strong>{pesos(reporte.total)}</strong>
          </p>
          <p>Número de ventas: {reporte.numVentas}</p>
          <p>Efectivo: {pesos(reporte.porMetodo.efectivo)}</p>
          <p>Transferencia: {pesos(reporte.porMetodo.transferencia)}</p>
          {masVendido && (
            <p>
              Más vendido: <strong>{masVendido.nombre}</strong> (
              {masVendido.cantidad})
            </p>
          )}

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
