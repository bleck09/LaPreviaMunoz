// Fechas y meses en español, compartidos por Gastos y Compras.
export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const hoyStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const fechaCorta = (iso) => new Date(iso).toLocaleDateString("es-BO", { day: "numeric", month: "short" });
export const DIAS_LIBRES = 7;   // hasta cuántos días atrás se puede anotar sin permiso especial
export const DIAS_MAXIMO = 60;  // límite absoluto, aun con el permiso activado
export const restarDias = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
