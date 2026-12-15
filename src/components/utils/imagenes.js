// Reduce una foto a un JPEG pequeño (data URL) para guardarla directo en Firestore, sin Storage.
// 480 px de lado mayor y calidad 0.7 dan unos 20-40 KB por foto.
export const comprimirImagen = (archivo, ladoMax = 480, calidad = 0.7) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, ladoMax / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; // fondo blanco para PNG con transparencia
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", calidad));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen"));
    };
    img.src = url;
  });

const cargarImagen = (archivo) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo leer la imagen")); };
    img.src = url;
  });

// Quita un fondo liso (blanco, rojo, etc.) sin servicios externos ni costo:
// toma el color del borde de la foto y borra, desde los bordes hacia adentro, todo lo parecido.
// `tolerancia` (10-120) = cuánta diferencia de color se considera "fondo".
// Devuelve un PNG/WebP con transparencia recortado al producto (data URL liviano).
export const quitarFondo = async (archivo, tolerancia = 45, ladoMax = 480) => {
  const img = await cargarImagen(archivo);
  const escala = Math.min(1, ladoMax / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * escala));
  const h = Math.max(1, Math.round(img.height * escala));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const datos = ctx.getImageData(0, 0, w, h);
  const px = datos.data;

  // Color de fondo = mediana de los píxeles del borde
  const muestras = [];
  const tomar = (x, y) => { const i = (y * w + x) * 4; muestras.push([px[i], px[i + 1], px[i + 2]]); };
  const paso = Math.max(1, Math.floor(Math.max(w, h) / 60));
  for (let x = 0; x < w; x += paso) { tomar(x, 0); tomar(x, h - 1); }
  for (let y = 0; y < h; y += paso) { tomar(0, y); tomar(w - 1, y); }
  const mediana = (c) => muestras.map(m => m[c]).sort((a, b) => a - b)[Math.floor(muestras.length / 2)];
  const fondo = [mediana(0), mediana(1), mediana(2)];

  const parecido = (i) => {
    const dr = px[i] - fondo[0], dg = px[i + 1] - fondo[1], db = px[i + 2] - fondo[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tolerancia;
  };

  // Relleno desde los bordes: solo se borra el fondo conectado, no el interior del producto
  const visto = new Uint8Array(w * h);
  const pila = [];
  const meter = (x, y) => {
    const k = y * w + x;
    if (visto[k] || !parecido(k * 4)) return;
    visto[k] = 1;
    pila.push(k);
  };
  for (let x = 0; x < w; x++) { meter(x, 0); meter(x, h - 1); }
  for (let y = 0; y < h; y++) { meter(0, y); meter(w - 1, y); }
  while (pila.length) {
    const k = pila.pop();
    const x = k % w, y = (k - x) / w;
    if (x > 0) meter(x - 1, y);
    if (x < w - 1) meter(x + 1, y);
    if (y > 0) meter(x, y - 1);
    if (y < h - 1) meter(x, y + 1);
  }

  // Alfa 0 en el fondo y un borde suave (un píxel junto al fondo queda semitransparente)
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (visto[k]) { px[k * 4 + 3] = 0; continue; }
      const vecinoFondo = (x > 0 && visto[k - 1]) || (x < w - 1 && visto[k + 1]) || (y > 0 && visto[k - w]) || (y < h - 1 && visto[k + w]);
      if (vecinoFondo) px[k * 4 + 3] = 170;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX <= minX || maxY <= minY) throw new Error("No se encontró el producto: sube la tolerancia o usa un fondo más liso");
  ctx.putImageData(datos, 0, 0);

  // Recorte al producto con un pequeño margen
  const m = 4;
  const sx = Math.max(0, minX - m), sy = Math.max(0, minY - m);
  const sw = Math.min(w, maxX + m + 1) - sx, sh = Math.min(h, maxY + m + 1) - sy;
  const salida = document.createElement("canvas");
  salida.width = sw;
  salida.height = sh;
  salida.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  // WebP con transparencia pesa poco; si el navegador no lo soporta devuelve PNG
  return salida.toDataURL("image/webp", 0.85);
};
