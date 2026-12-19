import { useState, useEffect } from "react";
import Vender from "./pantallas/Vender";
import Productos from "./pantallas/Productos";
import Reportes from "./pantallas/Reportes";
import Inventario from "./pantallas/Inventario";
import Salario from "./pantallas/Salario";
import Respaldo from "./pantallas/Respaldo";

// [texto del menú, pantalla, dibujo del ícono]
const pantallas = {
  vender: ["Vender", Vender, "M6 7h12l1 13H5L6 7zM9 7a3 3 0 0 1 6 0"],
  inventario: [
    "Inventario",
    Inventario,
    "M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8",
  ],
  productos: ["Productos", Productos, "M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01"],
  reportes: ["Reportes", Reportes, "M5 20V10M12 20V4M19 20v-7"],
  salario: [
    "Salario",
    Salario,
    "M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zM3 7l2-3h11M16 14h2",
  ],
  respaldo: ["Respaldo", Respaldo, "M12 3v12M7 11l5 5 5-5M4 20h16"],
};

function Icono({ d }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" fill="#231710" />
      <circle cx="256" cy="262" r="150" fill="#fcb738" />
      <circle cx="371" cy="166" r="52" fill="#231710" />
      <circle cx="396" cy="224" r="32" fill="#231710" />
      <circle cx="317" cy="131" r="32" fill="#231710" />
    </svg>
  );
}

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
    window.scrollTo(0, 0);
  };

  return (
    <div className="app">
      <header className="cabecera">
        <Logo />
        <span className="marca">
          <b>Mordis</b>
          <i>Ko</i>
        </span>
      </header>
      <main className="contenido">
        <Pantalla />
      </main>
      <nav className="menu" aria-label="Secciones">
        <div className="menu-in">
          {Object.entries(pantallas).map(([t, [texto, , icono]]) => (
            <button
              key={t}
              onClick={() => irA(t)}
              aria-current={tab === t ? "page" : undefined}
            >
              <Icono d={icono} />
              {texto}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
