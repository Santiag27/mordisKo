const LLAVE = "claveSalario";

async function hash(texto) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return `plano:${texto}`; // solo si la página no es https
  const bytes = await subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`mordisko:${texto}`),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const hayClave = () => localStorage.getItem(LLAVE) !== null;

export async function crearClave(clave) {
  localStorage.setItem(LLAVE, await hash(clave));
}

export async function verificarClave(clave) {
  return (await hash(clave)) === localStorage.getItem(LLAVE);
}
