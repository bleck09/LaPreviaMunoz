// Modelo de los gastos operativos.
//  - "simple": un monto por mes con uno o varios pagos (alquiler, luz, agua, gas, internet).
//  - "lista":  varias partidas por mes, cada una se paga aparte (sueldos, transporte, mantenimiento, impuestos, otro).
//  - "diario": compras sueltas con fecha, sin estado de pago (retiro personal).
const MODOS = { alquiler: "simple", luz: "simple", agua: "simple", gas: "simple", internet: "simple", personal: "diario" };
export const modoDe = (tipo) => MODOS[tipo] || "lista";

// Acepta texto ISO, Timestamp de Firestore o nada.
const aTexto = (v) => (typeof v === "string" ? v : v?.toDate ? v.toDate().toISOString() : "");

// Convierte cualquier documento (nuevo o del formato anterior) al formato actual.
export const normalizar = (d) => {
  const tipo = d.tipo || "otro";
  const modo = d.modo || modoDe(tipo);
  const registro = aTexto(d.fechaRegistro);
  const mesServicio = d.mesServicio || registro.slice(0, 7) || "sin-mes";
  const base = { tipo, mesServicio, personal: Boolean(d.personal), modo };
  if (d.modo) return { ...base, monto: Number(d.monto) || 0, pagos: d.pagos || [], items: d.items || [] };
  const m = Number(d.monto) || 0;
  const pagado = d.estado === "Pagado";
  const fecha = aTexto(d.fechaPago) || registro || new Date().toISOString();
  const nombre = d.concepto || "Gasto";
  if (modo === "simple") return { ...base, monto: m, pagos: pagado ? [{ id: `${d.id}_p`, monto: m, fecha, movId: null }] : [], items: [] };
  if (modo === "diario") return { ...base, monto: 0, pagos: [], items: [{ id: `${d.id}_i`, nombre, monto: m, fecha, movId: null }] };
  return { ...base, monto: 0, pagos: [], items: [{ id: `${d.id}_i`, nombre, monto: m, pagado, fechaPago: pagado ? fecha : null, movId: null }] };
};

// Pagos realizados de un gasto del negocio: [{ monto, fecha }]
export const pagosDe = (d) => {
  const n = normalizar(d);
  if (n.modo === "simple") return n.pagos.map(p => ({ monto: Number(p.monto) || 0, fecha: p.fecha }));
  if (n.modo === "lista") return n.items.filter(i => i.pagado).map(i => ({ monto: Number(i.monto) || 0, fecha: i.fechaPago }));
  return [];
};
