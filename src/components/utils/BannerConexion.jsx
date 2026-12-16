import React, { useEffect, useRef, useState } from "react";
import { FiWifiOff, FiWifi } from "react-icons/fi";
import { useEnLinea } from "./useEnLinea";
import { refrescarPantalla } from "./useRefrescar";
import "./BannerConexion.css";

// Aviso discreto arriba: sin conexión (se queda) y "de vuelta en línea" (2 segundos, y recarga la pantalla visible).
const BannerConexion = () => {
  const enLinea = useEnLinea();
  const [volvio, setVolvio] = useState(false);
  const estuvoSin = useRef(false);

  useEffect(() => {
    if (!enLinea) { estuvoSin.current = true; return undefined; }
    if (!estuvoSin.current) return undefined;
    estuvoSin.current = false;
    setVolvio(true);
    refrescarPantalla();
    const t = setTimeout(() => setVolvio(false), 2500);
    return () => clearTimeout(t);
  }, [enLinea]);

  if (enLinea && !volvio) return null;
  return (
    <div className={`conexion ${enLinea ? "conexion--ok" : ""}`} role="status" aria-live="polite">
      {enLinea ? <><FiWifi /> De vuelta en línea</> : <><FiWifiOff /> Sin conexión · se actualizará al volver</>}
    </div>
  );
};
export default BannerConexion;
