import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import toast from "react-hot-toast";
import { FiX, FiCheck, FiCrosshair } from "react-icons/fi";

const CENTRO_INICIAL = [-16.5, -64.0]; // Bolivia, si no hay ubicación
const PIN = L.divIcon({ className: "cp-pin", html: "<i></i>", iconSize: [26, 26], iconAnchor: [13, 13] });

// Mapa para marcar el lugar exacto: se toca el mapa o se usa la ubicación actual del celular.
const MapaUbicacion = ({ inicial, onConfirmar, onCerrar }) => {
  const caja = useRef(null);
  const mapa = useRef(null);
  const pin = useRef(null);
  const [punto, setPunto] = useState(inicial || null);
  const [buscando, setBuscando] = useState(!inicial);

  const poner = (lat, lng, mover) => {
    setPunto({ lat, lng });
    if (pin.current) pin.current.setLatLng([lat, lng]); else pin.current = L.marker([lat, lng], { icon: PIN }).addTo(mapa.current);
    if (mover) mapa.current.setView([lat, lng], Math.max(mapa.current.getZoom(), 16));
  };
  // Pide el GPS. Al abrir (silencioso) centra el mapa donde está la persona; con el botón también pone el pin.
  const miUbicacion = (silencioso) => {
    if (!navigator.geolocation) { setBuscando(false); toast.error("Este celular no permite ubicarte."); return; }
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscando(false);
        if (!mapa.current) return;
        const { latitude: la, longitude: ln } = pos.coords;
        if (silencioso) { mapa.current.setView([la, ln], 17); poner(la, ln, false); } else poner(la, ln, true);
      },
      (err) => { setBuscando(false); toast.error(err && err.code === 1 ? "Activa el permiso de ubicación (GPS) del navegador para centrar el mapa donde estás." : "No pude ubicarte. Enciende el GPS e inténtalo de nuevo."); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    const m = L.map(caja.current, { zoomControl: true, attributionControl: true }).setView(inicial ? [inicial.lat, inicial.lng] : CENTRO_INICIAL, inicial ? 17 : 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(m);
    mapa.current = m;
    if (inicial) pin.current = L.marker([inicial.lat, inicial.lng], { icon: PIN }).addTo(m); else miUbicacion(true);
    m.on("click", (e) => poner(e.latlng.lat, e.latlng.lng, false));
    const t = setTimeout(() => m.invalidateSize(), 150);
    return () => { clearTimeout(t); m.remove(); mapa.current = null; pin.current = null; };
  }, []);

  return (
    <div className="gs-fondo" style={{ zIndex: 2450 }} onClick={(e) => e.stopPropagation()}>
      <div className="gs-hoja gs-hoja--grande" role="dialog" aria-label="Marcar en el mapa" onClick={(e) => e.stopPropagation()}>
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>Marcar en el mapa</b><small>{buscando ? "Buscando tu ubicación…" : "Toca el lugar exacto"}</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div ref={caja} className="cp-mapa" />
        <button type="button" className="gs-detalles" onClick={() => miUbicacion(false)}><FiCrosshair /> Estoy aquí ahora</button>
        <div className="gs-pie">
          <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={!punto} onClick={() => onConfirmar(punto)}><FiCheck /> {punto ? "Usar este lugar" : "Toca el mapa para marcar"}</button>
        </div>
      </div>
    </div>
  );
};
MapaUbicacion.propTypes = { inicial: PropTypes.shape({ lat: PropTypes.number, lng: PropTypes.number }), onConfirmar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

export default MapaUbicacion;
