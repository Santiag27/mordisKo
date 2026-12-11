import { useState } from "react";
import Vender from "./pantallas/Vender";
import Productos from "./pantallas/Productos";
import Reportes from "./pantallas/Reportes";
import Inventario from "./pantallas/Inventario";
import Respaldo from "./pantallas/Respaldo";

const pantallas = {
  vender: ["Vender", Vender],
  inventario: ["Inventario", Inventario],
  productos: ["Productos", Productos],
  reportes: ["Reportes", Reportes],
  respaldo: ["Respaldo", Respaldo],
};

export default function App() {
  const [tab, setTab] = useState("vender");
  const Pantalla = pantallas[tab][1];

  return (
    <div>
      <main>
        <Pantalla />
      </main>
      <nav>
        {Object.entries(pantallas).map(([t, [texto]]) => (
          <button key={t} onClick={() => setTab(t)} disabled={tab === t}>
            {texto}
          </button>
        ))}
      </nav>
    </div>
  );
}
