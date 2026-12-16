// Verifica el dígito de control de los códigos de barras comunes (EAN-13, UPC-A de 12 y EAN-8).
// Una lectura borrosa casi nunca pasa esta prueba, así que sirve para descartar lecturas falsas.
// Códigos que no son de esos largos (internos, Code 128, etc.) se consideran válidos.
export const checksumOk = (codigo) => {
  const t = String(codigo || "").trim();
  if (!/^\d+$/.test(t) || ![8, 12, 13].includes(t.length)) return true;
  const d = t.split("").map(Number);
  const control = d.pop();
  // Desde la derecha del cuerpo: pesos 3,1,3,1…
  const suma = d.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (suma % 10)) % 10 === control;
};
