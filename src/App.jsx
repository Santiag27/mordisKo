import { useState, useEffect } from "react";
import Vender from "./pantallas/Vender";
import Productos from "./pantallas/Productos";
import Reportes from "./pantallas/Reportes";
import Inventario from "./pantallas/Inventario";
import Salario from "./pantallas/Salario";
import Salidas from "./pantallas/Salidas";
import Respaldo from "./pantallas/Respaldo";
import Inicio from "./pantallas/Inicio";
import Mas from "./pantallas/Mas";
import { Icono } from "./Icono";
import { ICONOS } from "./iconos";

const PANTALLAS = {
  inicio: Inicio,
  vender: Vender,
  inventario: Inventario,
  reportes: Reportes,
  mas: Mas,
  productos: Productos,
  salario: Salario,
  salidas: Salidas,
  respaldo: Respaldo,
};

// Botones del menú de abajo
const MENU = [
  ["inicio", "Inicio"],
  ["vender", "Vender"],
  ["inventario", "Inventario"],
  ["reportes", "Reportes"],
  ["mas", "Más"],
];

// Las secciones que viven dentro de "Más" iluminan ese botón
const BOTON_DE = {
  productos: "mas",
  salario: "mas",
  salidas: "mas",
  respaldo: "mas",
};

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
  const [tab, setTab] = useState("inicio");
  const Pantalla = PANTALLAS[tab];

  useEffect(() => {
    // La primera entrada del historial es la pantalla inicial
    history.replaceState({ tab: "inicio" }, "");

    // Al hacer "atrás" (o "adelante"), mostrar la sección guardada en esa entrada
    const alNavegar = (e) => setTab(e.state?.tab ?? "inicio");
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
        <Pantalla irA={irA} />
      </main>
      <nav className="menu" aria-label="Secciones">
        <div className="menu-in">
          {MENU.map(([t, texto]) => (
            <button
              key={t}
              onClick={() => irA(t)}
              aria-current={(BOTON_DE[tab] ?? tab) === t ? "page" : undefined}
            >
              <Icono d={ICONOS[t]} />
              {texto}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
