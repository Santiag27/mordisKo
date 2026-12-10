import { useRef, useState } from "react";

export function useProteger() {
  const enCurso = useRef(false);
  const [ocupado, setOcupado] = useState(false);

  async function proteger(fn) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    const inicio = performance.now();
    try {
      return await fn();
    } finally {
      console.log(
        `Operación tardó ${Math.round(performance.now() - inicio)} ms`,
      );
      enCurso.current = false;
      setOcupado(false);
    }
  }

  return [proteger, ocupado];
}
