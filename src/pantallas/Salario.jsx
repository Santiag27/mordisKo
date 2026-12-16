import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { hayClave, crearClave, verificarClave } from "../clave";
import { listaSalarios, cambiarSalario } from "../salarios";

const pesos = (n) => `$${n.toLocaleString("es-CO")}`;

function Candado({ onAbrir }) {
  const primeraVez = !hayClave();
  const [clave, setClave] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");

  const enviar = async (e) => {
    e.preventDefault();
    if (primeraVez) {
      if (clave.length < 4) return setError("Mínimo 4 caracteres");
      if (clave !== repetir) return setError("Las contraseñas no coinciden");
      await crearClave(clave);
      onAbrir();
    } else if (await verificarClave(clave)) {
      onAbrir();
    } else {
      setError("Contraseña incorrecta");
      setClave("");
    }
  };

  return (
    <form className="candado" onSubmit={enviar}>
      <h2>Salario</h2>
      <p className="nota">
        {primeraVez
          ? "Crea una contraseña para esta sección"
          : "Escribe la contraseña"}
      </p>
      <input
        type="password"
        value={clave}
        onChange={(e) => setClave(e.target.value)}
        placeholder="Contraseña"
        autoComplete={primeraVez ? "new-password" : "current-password"}
      />
      {primeraVez && (
        <input
          type="password"
          value={repetir}
          onChange={(e) => setRepetir(e.target.value)}
          placeholder="Repite la contraseña"
        />
      )}
      <button type="submit" className="primario">
        {primeraVez ? "Crear y entrar" : "Entrar"}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function Contenido() {
  const lista = useLiveQuery(() => listaSalarios(), []);
  const [valor, setValor] = useState("");
  const [nueva, setNueva] = useState("");
  const [msg, setMsg] = useState("");

  if (!lista) return null;
  const actual = lista.at(-1)?.valor ?? 0;

  const guardar = async () => {
    const n = Math.round(Number(valor));
    if (valor === "" || !(n >= 0)) return setMsg("Escribe un valor válido");
    await cambiarSalario(n);
    setValor("");
    setMsg("Salario guardado");
  };

  const cambiarClave = async () => {
    if (nueva.length < 4)
      return setMsg("La contraseña necesita mínimo 4 caracteres");
    await crearClave(nueva);
    setNueva("");
    setMsg("Contraseña cambiada");
  };

  return (
    <div>
      <h2>Salario</h2>
      <div className="salario-actual">
        <small>Salario diario asignado a los empleados</small>
        <strong>{pesos(actual)}</strong>
        <small>Se descuenta en cada día con ventas.</small>
      </div>

      <label>
        Nuevo valor
        <span className="fila-form">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            placeholder="Ej. 80000"
          />
          <button className="primario" onClick={guardar}>
            Guardar
          </button>
        </span>
      </label>
      <p className="nota" style={{ marginTop: 8 }}>
        Aplica desde hoy; los días anteriores conservan el suyo.
      </p>

      {lista.length > 0 && (
        <>
          <h3>Historial</h3>
          <ul className="lista">
            {[...lista].reverse().map((s) => (
              <li key={s.id} className="fila-item">
                <span>Desde {s.desde}</span>
                <strong>{pesos(s.valor)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Cambiar contraseña</h3>
      <div className="fila-form">
        <input
          type="password"
          aria-label="Nueva contraseña"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
          placeholder="Nueva contraseña"
          autoComplete="new-password"
        />
        <button onClick={cambiarClave}>Cambiar</button>
      </div>

      {msg && (
        <p
          className={/guardado|cambiada/.test(msg) ? "exito" : "error"}
          style={{ marginTop: 12 }}
        >
          {msg}
        </p>
      )}
    </div>
  );
}

// Al salir de la sección el componente se desmonta, así que
// cada vez que entras vuelve a pedir la contraseña.
export default function Salario() {
  const [abierto, setAbierto] = useState(false);
  return abierto ? <Contenido /> : <Candado onAbrir={() => setAbierto(true)} />;
}
