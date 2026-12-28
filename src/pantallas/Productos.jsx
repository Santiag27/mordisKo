import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db";
import { eliminarProducto, cambiarActivo } from "../productos";
import { useProteger } from "../useProteger";
import { grupoDe, SIN_GRUPO } from "../config";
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
      <div className="titulo-fila">
        <h2>Productos</h2>
        <button className="primario" onClick={() => setEditando({})}>
          + Nuevo producto
        </button>
      </div>
      {productos.length === 0 ? (
        <p className="vacio">Aún no hay productos. Crea el primero.</p>
      ) : (
        <ul className="lista">
          {productos.map((p) => (
            <li key={p.id}>
              <div className={`fila-item${p.activo ? "" : " inactivo"}`}>
                <span>
                  <strong>{p.nombre}</strong>{" "}
                  <span className={grupoDe(p) === SIN_GRUPO ? "chip alerta" : "chip"}>
                    {grupoDe(p) === SIN_GRUPO ? "Sin grupo" : grupoDe(p)}
                  </span>{" "}
                  {!p.activo && <span className="chip">inactivo</span>}
                </span>
                <strong>${p.precio.toLocaleString("es-CO")}</strong>
              </div>
              <div className="acciones" style={{ marginTop: 10 }}>
                <button className="pequeno" onClick={() => setEditando(p)}>
                  Editar
                </button>
                {!p.activo && (
                  <button
                    className="pequeno"
                    onClick={() => cambiarActivo(p.id, 1)}
                    disabled={ocupado}
                  >
                    Activar
                  </button>
                )}
                <button
                  className="peligro pequeno"
                  onClick={() => eliminar(p)}
                  disabled={ocupado}
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
