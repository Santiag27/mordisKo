import { useState } from "react";
import Vender from "./pantallas/Vender";
import Productos from "./pantallas/Productos";
import Reportes from "./pantallas/Reportes";
import Dia from "./pantallas/Dia";
import Respaldo from "./pantallas/Respaldo";

const pantallas = {
  vender: Vender,
  productos: Productos,
  reportes: Reportes,
  dia: Dia,
  respaldo: Respaldo,
};

export default function App() {
  const [tab, setTab] = useState("vender");
  const Pantalla = pantallas[tab];

  return (
    <div>
      <main>
        <Pantalla />
      </main>
      <nav>
        {Object.keys(pantallas).map((t) => (
          <button key={t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>
    </div>
  );
}
