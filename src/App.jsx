import { useState, useEffect } from "react";
import Vender from "./pantallas/Vender";
import Productos from "./pantallas/Productos";
import Reportes from "./pantallas/Reportes";
import Inventario from "./pantallas/Inventario";
import Salario from "./pantallas/Salario";
import Respaldo from "./pantallas/Respaldo";

const pantallas = {
  vender: ["Vender", Vender],
  inventario: ["Inventario", Inventario],
  productos: ["Productos", Productos],
  reportes: ["Reportes", Reportes],
  salario: ["Salario", Salario],
  respaldo: ["Respaldo", Respaldo],
};

export default function App() {
  const [tab, setTab] = useState("vender");
  const Pantalla = pantallas[tab][1];

  useEffect(() => {
    // La primera entrada del historial es la pantalla inicial
    history.replaceState({ tab: "vender" }, "");

    // Al hacer "atrás" (o "adelante"), mostrar la sección guardada en esa entrada
    const alNavegar = (e) => setTab(e.state?.tab ?? "vender");
    window.addEventListener("popstate", alNavegar);
    return () => window.removeEventListener("popstate", alNavegar);
  }, []);

  const irA = (t) => {
    if (t === tab) return;
    history.pushState({ tab: t }, ""); // guarda la sección en el historial
    setTab(t);
  };

  return (
    <div>
      <main>
        <Pantalla />
      </main>
      <nav>
        {Object.entries(pantallas).map(([t, [texto]]) => (
          <button key={t} onClick={() => irA(t)} disabled={tab === t}>
            {texto}
          </button>
        ))}
      </nav>
    </div>
  );
}
