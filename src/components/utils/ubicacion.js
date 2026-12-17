// Ubicación de proveedores: leer coordenadas de un link y armar el enlace "cómo llegar" de Google Maps.
const LAT_LNG = [
  /@(-?\d+\.\d+),(-?\d+\.\d+)/,
  /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
  /[?&](?:q|query|ll|destination|center)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i
];

export const leerCoordenadas = (texto) => {
  for (const re of LAT_LNG) {
    const m = String(texto || "").match(re);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
};

const hayCoords = (p) => Number.isFinite(Number(p?.lat)) && Number.isFinite(Number(p?.lng)) && p?.lat !== null && p?.lng !== null;

// Abre Google Maps con la indicación para llegar (o el link guardado, o la dirección escrita).
export const urlIr = (p) => {
  if (!p) return null;
  if (hayCoords(p)) return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
  if (p.mapaUrl) return p.mapaUrl;
  if (p.ubicacion) return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.ubicacion)}`;
  return null;
};
