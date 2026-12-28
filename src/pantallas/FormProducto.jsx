import { useState, useEffect } from "react";
import { db } from "../db";
import { guardarProducto } from "../productos";
import { useProteger } from "../useProteger";
import { GRUPOS_ELEGIBLES, GRUPO_COMBOS } from "../config";

export default function FormProducto({ producto, simples, onCerrar }) {
  const [nombre, setNombre] = useState(producto.nombre ?? "");
  const [precio, setPrecio] = useState(producto.precio ?? "");
  const [esCombo, setEsCombo] = useState(producto.esCombo === 1);
  const [grupo, setGrupo] = useState(
    GRUPOS_ELEGIBLES.includes(producto.grupo) ? producto.grupo : "",
  );
  const [componentes, setComponentes] = useState([]);
  const [error, setError] = useState("");
  const [proteger, guardando] = useProteger();

  // Al editar un combo, cargar sus componentes actuales
  useEffect(() => {
    if (producto.id && producto.esCombo === 1) {
      db.componentesCombo
        .where("comboId")
        .equals(producto.id)
        .toArray()
        .then(setComponentes);
    }
  }, [producto.id, producto.esCombo]);

  function agregarComponente() {
    if (simples.length === 0) return;
    setComponentes([
      ...componentes,
      { productoId: simples[0].id, cantidad: 1 },
    ]);
  }

  function cambiarComponente(i, campo, valor) {
    setComponentes(
      componentes.map((c, j) =>
        j === i ? { ...c, [campo]: Number(valor) } : c,
      ),
    );
  }

  function quitarComponente(i) {
    setComponentes(componentes.filter((_, j) => j !== i));
  }

  async function guardar() {
    if (!nombre.trim()) return setError("Escribe un nombre");
    if (!(Number(precio) > 0)) return setError("El precio debe ser mayor a 0");
    if (!esCombo && !grupo) return setError("Elige un grupo");
    if (esCombo && componentes.length === 0)
      return setError("El combo necesita al menos un producto");

    setError("");
    await proteger(async () => {
      await guardarProducto(
        {
          ...(producto.id && { id: producto.id }),
          nombre: nombre.trim(),
          precio: Number(precio),
          activo: producto.activo ?? 1,
          esCombo: esCombo ? 1 : 0,
          grupo: esCombo ? GRUPO_COMBOS : grupo,
        },
        componentes,
      );
      onCerrar();
    });
  }

  return (
    <div className="form">
      <h2>{producto.id ? "Editar producto" : "Nuevo producto"}</h2>

      <label>
        Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} />
      </label>

      <label>
        Precio (COP)
        <input
          type="number"
          inputMode="numeric"
          value={precio}
          onChange={(e) => setPrecio(e.target.value)}
        />
      </label>

      {!esCombo && (
        <label>
          Grupo
          <select value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">Elige un grupo…</option>
            {GRUPOS_ELEGIBLES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="casilla">
        <input
          type="checkbox"
          checked={esCombo}
          onChange={(e) => setEsCombo(e.target.checked)}
        />
        Es un combo
      </label>
      {esCombo && (
        <p className="nota">Los combos van siempre en el grupo "Combos".</p>
      )}

      {esCombo && (
        <div className="bloque">
          <h3>Contenido del combo</h3>
          {componentes.map((c, i) => (
            <div key={i} className="componente">
              <select
                aria-label="Producto"
                value={c.productoId}
                onChange={(e) =>
                  cambiarComponente(i, "productoId", e.target.value)
                }
              >
                {simples.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
              <input
                aria-label="Cantidad"
                type="number"
                min="1"
                value={c.cantidad}
                onChange={(e) =>
                  cambiarComponente(i, "cantidad", e.target.value)
                }
              />
              <button
                type="button"
                aria-label="Quitar del combo"
                onClick={() => quitarComponente(i)}
                disabled={guardando}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={agregarComponente}
            disabled={guardando}
          >
            + Agregar producto al combo
          </button>
        </div>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        <button className="primario" onClick={guardar} disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={onCerrar} disabled={guardando}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
