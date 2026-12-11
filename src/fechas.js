// Utilidades de fechas en hora LOCAL. El día cambia a medianoche.

// Date -> "YYYY-MM-DD"
export function aFecha(d) {
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mes}-${dia}`;
}

// "YYYY-MM-DD" -> Date a las 00:00 de ese día
export function aDate(f) {
  const [y, m, d] = f.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function fechaHoy() {
  return aFecha(new Date());
}

export function sumarDias(f, n) {
  const d = aDate(f);
  d.setDate(d.getDate() + n);
  return aFecha(d);
}

// Lunes de la semana a la que pertenece la fecha
export function lunesDe(f) {
  const d = aDate(f);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return aFecha(d);
}

// Milisegundos de la medianoche con que empieza el día "f"
export function inicioDelDia(f) {
  return aDate(f).getTime();
}
