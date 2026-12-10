import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { cambiarActivo } from "../productos";
import FormProducto from "./FormProducto";

export default function Productos() {
  const productos = useLiveQuery(() => db.productos.toArray());
  const [editando, setEditando] = useState(null); // null = cerrado, {} = nuevo, objeto = editar

  if (!productos) return null;

  if (editando) {
    const simples = productos.filter((p) => p.esCombo === 0 && p.activo === 1);
    return (
      <FormProducto
        producto={editando}
        simples={simples}
        onCerrar={() => setEditando(null)}
      />
    );
  }

  return (
    <div>
      <h2>Productos</h2>
      <button onClick={() => setEditando({})}>+ Nuevo producto</button>
      <ul>
        {productos.map((p) => (
          <li key={p.id} style={{ opacity: p.activo ? 1 : 0.4 }}>
            {p.nombre} {p.esCombo ? "(combo)" : ""} — $
            {p.precio.toLocaleString("es-CO")}
            <button onClick={() => setEditando(p)}>Editar</button>
            <button onClick={() => cambiarActivo(p.id, p.activo ? 0 : 1)}>
              {p.activo ? "Desactivar" : "Activar"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
