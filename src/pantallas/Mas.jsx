import { Icono } from "../Icono";
import { ICONOS } from "../iconos";

const OPCIONES = [
  ["productos", "Productos", "Crea y edita lo que vendes"],
  ["salario", "Salario", "Salario diario de los empleados"],
  ["salidas", "Salidas", "Dinero que sacas y para qué"],
  ["respaldo", "Respaldo", "Descarga o restaura tus datos"],
];

export default function Mas({ irA }) {
  return (
    <div>
      <h2>Más</h2>
      <ul className="lista">
        {OPCIONES.map(([tab, nombre, detalle]) => (
          <li key={tab} className="sin-pad">
            <button className="fila-boton" onClick={() => irA(tab)}>
              <span className="atajo-icono">
                <Icono d={ICONOS[tab]} />
              </span>
              <span className="fila-texto">
                <strong>{nombre}</strong>
                <small>{detalle}</small>
              </span>
              <span className="flecha">
                <Icono d={ICONOS.flecha} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
