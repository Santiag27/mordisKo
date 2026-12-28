import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  listaSalidas,
  dineroDisponible,
  registrarSalida,
  anularSalida,
} from "../salidas";
import { useProteger } from "../useProteger";

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;
const dinero = (n) => (n < 0 ? `−${pesos(-n)}` : pesos(n));
const MOTIVOS = ["Insumos", "Transporte", "Servicios", "Otro"];

const cuando = (ms) =>
  new Date(ms).toLocaleString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function Salidas() {
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [proteger, guardando] = useProteger();

  const cuentas = useLiveQuery(() => dineroDisponible(), []);
  const lista = useLiveQuery(() => listaSalidas(), []);

  if (!cuentas || !lista) return null;

  const n = Math.round(Number(monto));
  const quedaria = n > 0 ? cuentas.disponible - n : null;

  async function guardar() {
    setOk("");
    if (!(n > 0)) return setError("Escribe cuánto vas a sacar");
    if (!motivo.trim()) return setError("Escribe para qué es");
    if (
      n > cuentas.disponible &&
      !window.confirm(
        `Vas a sacar ${pesos(n)} pero solo hay ${dinero(cuentas.disponible)} disponibles. ¿Guardar de todos modos?`,
      )
    )
      return;
    await proteger(async () => {
      try {
        await registrarSalida(n, motivo);
        setMonto("");
        setMotivo("");
        setError("");
        setOk("Salida registrada");
      } catch (e) {
        setError(e.message);
      }
    });
  }

  async function anular(s) {
    if (
      !window.confirm(
        `¿Anular la salida de ${pesos(s.monto)} (${s.motivo})? El dinero vuelve a estar disponible.`,
      )
    )
      return;
    await proteger(() => anularSalida(s.id));
  }

  return (
    <div>
      <h2>Salidas</h2>

      <div className={`disponible${cuentas.disponible < 0 ? " negativo" : ""}`}>
        <small>Dinero disponible</small>
        <strong>{dinero(cuentas.disponible)}</strong>
        <small>
          Vendido {pesos(cuentas.generado)} · Retirado{" "}
          {pesos(cuentas.retirado)}
        </small>
      </div>

      <div className="bloque">
        <h3>Sacar dinero</h3>
        <div className="form">
          <label>
            Monto
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={monto}
              onChange={(e) => {
                setMonto(e.target.value);
                setError("");
                setOk("");
              }}
              placeholder="Ej. 50000"
            />
          </label>
          <label>
            ¿Para qué es?
            <input
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value);
                setError("");
                setOk("");
              }}
              placeholder="Ej. Compra de masa en la plaza"
            />
          </label>
          <div className="acciones">
            {MOTIVOS.map((m) => (
              <button
                key={m}
                type="button"
                className="pequeno"
                onClick={() => setMotivo(m === "Otro" ? "" : m)}
              >
                {m}
              </button>
            ))}
          </div>

          {quedaria !== null && (
            <p className={quedaria < 0 ? "error" : "nota"} style={{ margin: 0 }}>
              {quedaria < 0
                ? `Es más de lo disponible: quedarías en ${dinero(quedaria)}`
                : `Después de sacar quedarían ${pesos(quedaria)}`}
            </p>
          )}
          {error && (
            <p className="error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
          {ok && (
            <p className="exito" style={{ margin: 0 }}>
              {ok}
            </p>
          )}

          <button className="primario" onClick={guardar} disabled={guardando}>
            {guardando ? "Guardando…" : "Sacar dinero"}
          </button>
        </div>
      </div>

      <h3>Registro</h3>
      {lista.length === 0 ? (
        <p className="vacio">Todavía no has sacado dinero.</p>
      ) : (
        <ul className="lista">
          {lista.map((s) => (
            <li key={s.id} className={`salida${s.anulada ? " anulada" : ""}`}>
              <div>
                <strong className="motivo-texto">{s.motivo}</strong>{" "}
                {s.anulada ? <span className="chip">Anulada</span> : null}
                <small style={{ display: "block" }}>{cuando(s.fecha)}</small>
              </div>
              <div className="importe">
                <strong className="monto-texto">−{pesos(s.monto)}</strong>
                {!s.anulada && (
                  <button
                    className="peligro pequeno"
                    onClick={() => anular(s)}
                    disabled={guardando}
                  >
                    Anular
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
