import { useState } from "react";
import {
  descargarRespaldo,
  importarRespaldo,
  ultimoRespaldo,
} from "../respaldo";
import { useProteger } from "../useProteger";

export default function Respaldo() {
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [ultimo, setUltimo] = useState(ultimoRespaldo());
  const [protegerImportar, importando] = useProteger();

  async function exportar() {
    setError("");
    try {
      await descargarRespaldo();
      setUltimo(ultimoRespaldo());
      setMensaje(
        "Respaldo descargado. Guárdalo fuera del celular (Drive, correo, WhatsApp).",
      );
    } catch (e) {
      setError(e.message);
    }
  }

  async function importar(e) {
    const archivo = e.target.files[0];
    e.target.value = ""; // permite elegir el mismo archivo otra vez
    if (!archivo) return;

    const ok = window.confirm(
      "Importar REEMPLAZA todos los datos actuales (productos, ventas e inventario) por los del archivo. ¿Continuar?",
    );
    if (!ok) return;

    await protegerImportar(async () => {
      setMensaje("");
      setError("");
      try {
        await importarRespaldo(archivo);
        setMensaje("Respaldo importado correctamente.");
      } catch (err) {
        setError(err.message);
      }
    });
  }

  return (
    <div>
      <h2>Respaldo</h2>
      <div className="bloque">
        <p>
          Último respaldo:{" "}
          <strong>
            {ultimo
              ? ultimo.toLocaleString("es-CO", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              : "nunca"}
          </strong>
        </p>
        <button className="primario" onClick={exportar}>
          Descargar respaldo
        </button>
      </div>

      <div className="bloque" style={{ marginTop: 14 }}>
        <h3>Restaurar</h3>
        <p className="nota">
          Si importas, se reemplazan los datos actuales. Si dudas, descarga un
          respaldo antes.
        </p>
        <input
          type="file"
          accept="application/json,.json"
          onChange={importar}
          disabled={importando}
        />
        {importando && <p className="nota">Importando respaldo…</p>}
      </div>

      {mensaje && <p className="exito">{mensaje}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
