// Herramientas para quitar el fondo de una foto, 100 % en el celular y sin costo.
// Se trabaja con una "máscara": un valor 0-255 por píxel (0 = se borra, 255 = se conserva).
// El editor combina el recorte automático con retoques a mano (pincel y varita).

// Color de fondo = mediana de los píxeles del borde de la foto
export const muestrearFondo = (px, w, h) => {
  const muestras = [];
  const tomar = (x, y) => { const i = (y * w + x) * 4; muestras.push([px[i], px[i + 1], px[i + 2]]); };
  const paso = Math.max(1, Math.floor(Math.max(w, h) / 60));
  for (let x = 0; x < w; x += paso) { tomar(x, 0); tomar(x, h - 1); }
  for (let y = 0; y < h; y += paso) { tomar(0, y); tomar(w - 1, y); }
  const mediana = (c) => muestras.map(m => m[c]).sort((a, b) => a - b)[Math.floor(muestras.length / 2)];
  return [mediana(0), mediana(1), mediana(2)];
};

const distancia = (px, i, c) => {
  const dr = px[i] - c[0], dg = px[i + 1] - c[1], db = px[i + 2] - c[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
};

// Relleno por contigüidad desde unas semillas: devuelve los píxeles parecidos a `color` conectados a ellas
const rellenar = (px, w, h, semillas, color, tolerancia) => {
  const visto = new Uint8Array(w * h);
  const pila = [];
  const meter = (x, y) => {
    const k = y * w + x;
    if (visto[k] || distancia(px, k * 4, color) > tolerancia) return;
    visto[k] = 1;
    pila.push(k);
  };
  semillas.forEach(([x, y]) => meter(x, y));
  while (pila.length) {
    const k = pila.pop();
    const x = k % w, y = (k - x) / w;
    if (x > 0) meter(x - 1, y);
    if (x < w - 1) meter(x + 1, y);
    if (y > 0) meter(x, y - 1);
    if (y < h - 1) meter(x, y + 1);
  }
  return visto;
};

// Recorte automático: borra el fondo conectado a los bordes (no toca el interior del producto).
// Un píxel pegado al fondo queda semitransparente para suavizar el contorno.
export const mascaraAuto = (px, w, h, tolerancia, fondo = muestrearFondo(px, w, h)) => {
  const semillas = [];
  for (let x = 0; x < w; x++) { semillas.push([x, 0], [x, h - 1]); }
  for (let y = 0; y < h; y++) { semillas.push([0, y], [w - 1, y]); }
  const visto = rellenar(px, w, h, semillas, fondo, tolerancia);
  const mascara = new Uint8ClampedArray(w * h).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (visto[k]) { mascara[k] = 0; continue; }
      const vecino = (x > 0 && visto[k - 1]) || (x < w - 1 && visto[k + 1]) || (y > 0 && visto[k - w]) || (y < h - 1 && visto[k + w]);
      if (vecino) mascara[k] = 170;
    }
  }
  return mascara;
};

// Varita: borra la zona del mismo color que el punto tocado (solo la que está conectada a él)
export const varita = (px, w, h, x, y, tolerancia, mascara) => {
  const xi = Math.min(w - 1, Math.max(0, Math.round(x)));
  const yi = Math.min(h - 1, Math.max(0, Math.round(y)));
  const i = (yi * w + xi) * 4;
  const color = [px[i], px[i + 1], px[i + 2]];
  const visto = rellenar(px, w, h, [[xi, yi]], color, tolerancia);
  for (let k = 0; k < visto.length; k++) if (visto[k]) mascara[k] = 0;
};

// Pincel circular con borde suave: valor 0 borra, 255 conserva
export const pintar = (mascara, w, h, cx, cy, radio, valor) => {
  const x0 = Math.max(0, Math.floor(cx - radio - 1)), x1 = Math.min(w - 1, Math.ceil(cx + radio + 1));
  const y0 = Math.max(0, Math.floor(cy - radio - 1)), y1 = Math.min(h - 1, Math.ceil(cy + radio + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const a = Math.min(1, Math.max(0, radio - Math.hypot(x - cx, y - cy)));
      if (a <= 0) continue;
      const k = y * w + x;
      mascara[k] = valor === 0 ? mascara[k] * (1 - a) : mascara[k] + (255 - mascara[k]) * a;
    }
  }
};

export const hayTransparencia = (mascara) => {
  for (let k = 0; k < mascara.length; k++) if (mascara[k] < 255) return true;
  return false;
};
