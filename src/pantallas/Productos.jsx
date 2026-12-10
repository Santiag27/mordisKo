import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { eliminarProducto, cambiarActivo } from "../productos";
import { useProteger } from "../useProteger";
import FormProducto from "./FormProducto";

export default function Productos() {
  const productos = useLiveQuery(() => db.productos.toArray());
  const [editando, setEditando] = useState(null); // null = cerrado, {} = nuevo, objeto = editar
  const [proteger, ocupado] = useProteger();

  if (!productos) return null;

  async function eliminar(p) {
    if (!window.confirm(`¿Eliminar "${p.nombre}"? No se puede deshacer.`))
      return;

    await proteger(async () => {
      const r = await eliminarProducto(p.id);
      if (r.ok) return;

      if (r.motivo === "combo") {
        window.alert(
          `No se puede eliminar "${p.nombre}" porque forma parte de: ${r.combos.join(", ")}. ` +
            "Edita o elimina esos combos primero.",
        );
      } else if (
        window.confirm(
          `"${p.nombre}" ya tiene ventas registradas y eliminarlo dañaría los reportes. ` +
            "¿Prefieres desactivarlo? Dejará de aparecer al vender, pero sus ventas se conservan.",
        )
      ) {
        await cambiarActivo(p.id, 0);
      }
    });
  }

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
            {!p.activo && (
              <button onClick={() => cambiarActivo(p.id, 1)} disabled={ocupado}>
                Activar
              </button>
            )}
            <button onClick={() => eliminar(p)} disabled={ocupado}>
              Eliminar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
