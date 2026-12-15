import { NEGOCIO } from "../../constants/negocio";

const esc = (t = "") => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bs = (n) => `Bs ${Number(n).toFixed(2)}`;

// Abre el cuadro de impresión del navegador con el comprobante (en el celular: "Guardar como PDF" o compartir).
export const imprimirRecibo = (r) => {
  const fecha = r.fecha.toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" });
  const filas = r.items.map(i => `
    <tr><td colspan="3" class="n">${esc(i.nombre)}${i.presentacion ? ` <span>${esc(i.presentacion)}</span>` : ""}</td></tr>
    <tr><td>${i.cantidad} ${esc(i.tipo.toLowerCase())}</td><td class="d">${bs(i.precio)}</td><td class="d">${bs(i.precio * i.cantidad)}</td></tr>`).join("");
  const pago = r.metodo === "QR" ? `<tr><td>Pago por QR</td><td class="d">${bs(r.total)}</td></tr>`
    : r.metodo === "Mixto" ? `<tr><td>QR</td><td class="d">${bs(r.qr)}</td></tr><tr><td>Efectivo recibido</td><td class="d">${bs(r.efectivo)}</td></tr>`
    : `<tr><td>Efectivo recibido</td><td class="d">${bs(r.efectivo)}</td></tr>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Comprobante ${esc(r.numero)}</title>
<style>
  @page { size: 80mm auto; margin: 4mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #000; margin: 0; padding: 8px; max-width: 76mm; }
  h1 { font-size: 16px; text-align: center; margin: 0; } .c { text-align: center; margin: 2px 0; color: #333; }
  hr { border: 0; border-top: 1px dashed #000; margin: 8px 0; }
  table { width: 100%; border-collapse: collapse; } td { padding: 1px 0; vertical-align: top; } .d { text-align: right; white-space: nowrap; }
  .n { font-weight: bold; padding-top: 5px; } .n span { font-weight: normal; color: #444; }
  .t td { font-size: 15px; font-weight: bold; padding-top: 4px; } .pie { text-align: center; margin-top: 10px; }
</style></head><body>
  <h1>${esc(NEGOCIO.nombre)}</h1>
  ${NEGOCIO.direccion ? `<div class="c">${esc(NEGOCIO.direccion)}</div>` : ""}${NEGOCIO.telefono ? `<div class="c">Tel. ${esc(NEGOCIO.telefono)}</div>` : ""}
  <hr><div>Comprobante: <b>${esc(r.numero)}</b></div><div>Fecha: ${esc(fecha)}</div><div>Atendió: ${esc(r.vendedor)}</div><hr>
  <table>${filas}</table><hr>
  <table><tr class="t"><td>TOTAL</td><td class="d">${bs(r.total)}</td></tr>${pago}${r.cambio > 0 ? `<tr><td>Cambio</td><td class="d">${bs(r.cambio)}</td></tr>` : ""}</table>
  <hr><div class="pie">¡Gracias por su compra!<br>Comprobante sin valor fiscal</div>
</body></html>`;

  const marco = document.createElement("iframe");
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(marco);
  marco.contentDocument.open();
  marco.contentDocument.write(html);
  marco.contentDocument.close();
  setTimeout(() => {
    marco.contentWindow.focus();
    marco.contentWindow.print();
    setTimeout(() => marco.remove(), 60000);
  }, 250);
};
