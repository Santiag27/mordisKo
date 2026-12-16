import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { anularVenta } from "../ventas";
import { useProteger } from "../useProteger";
import { fechaHoy, inicioDelDia } from "../fechas";

// Ventas desde la medianoche de hoy
export default function VentasHoy() {
  const hoy = fechaHoy();
  const [proteger, anulando] = useProteger();

  const ventas = useLiveQuery(async () => {
    const vs = (
      await db.ventas.where("fecha").aboveOrEqual(inicioDelDia(hoy)).sortBy("fecha")
    ).reverse();
    const nombres = Object.fromEntries(
      (await db.productos.toArray()).map((p) => [p.id, p.nombre]),
    );
    for (const v of vs) {
      const items = await db.itemsVenta.where("ventaId").equals(v.id).toArray();
      v.detalle = items
        .map((i) => `${i.cantidad}× ${nombres[i.productoId]}`)
        .join(", ");
    }
    return vs;
  }, [hoy]);

  if (!ventas) return null;

  const anular = async (id) => {
    if (!window.confirm("¿Anular esta venta? Las unidades vuelven al inventario.")) return;
    await proteger(async () => {
      await anularVenta(id);
    });
  };

  return (
    <div>
      <h3>Ventas de hoy</h3>
      {ventas.length === 0 ? (
        <p className="vacio">Todavía no hay ventas hoy.</p>
      ) : (
        <ul className="lista">
          {ventas.map((v) => (
            <li key={v.id} className={`venta${v.anulada ? " anulada" : ""}`}>
              <time>
                {new Date(v.fecha).toLocaleTimeString("es-CO", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
              <div>
                {v.detalle}
                <span className="pago">{v.metodoPago}</span>
              </div>
              <div className="importe">
                <strong>${v.total.toLocaleString("es-CO")}</strong>
                {!v.anulada && (
                  <button
                    className="peligro pequeno"
                    onClick={() => anular(v.id)}
                    disabled={anulando}
                  >
                    {anulando ? "Anulando…" : "Anular"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
