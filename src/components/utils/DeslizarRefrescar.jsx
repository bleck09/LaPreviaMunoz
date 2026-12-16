import React, { useRef, useState } from "react";
import PropTypes from "prop-types";
import { FiRefreshCw } from "react-icons/fi";
import { refrescarPantalla } from "./useRefrescar";
import "./DeslizarRefrescar.css";

const UMBRAL = 64;
const IGNORAR = ".modal-overlay, .cat-fondo, .cobro-fondo, .confirmar-fondo, .foto-grande-fondo, .escaner-overlay, [role='dialog']";

// Envuelve el contenido: al jalar hacia abajo estando arriba del todo, recarga la pantalla visible.
const DeslizarRefrescar = ({ children, className, ...resto }) => {
  const inicio = useRef(null);
  const [tirando, setTirando] = useState(0);
  const [cargando, setCargando] = useState(false);

  const alEmpezar = (e) => {
    const el = e.currentTarget;
    inicio.current = !cargando && el.scrollTop <= 0 && window.scrollY <= 0 && !e.target.closest(IGNORAR) ? e.touches[0].clientY : null;
  };
  const alMover = (e) => {
    if (inicio.current === null) return;
    const dy = e.touches[0].clientY - inicio.current;
    if (dy <= 0) { setTirando(0); return; }
    setTirando(Math.min(dy * 0.5, 90));
  };
  const alSoltar = async () => {
    const llego = tirando >= UMBRAL * 0.8;
    inicio.current = null;
    setTirando(0);
    if (!llego) return;
    setCargando(true);
    await refrescarPantalla();
    setCargando(false);
  };

  const visible = cargando ? 46 : tirando;
  return (
    <main className={className} {...resto} onTouchStart={alEmpezar} onTouchMove={alMover} onTouchEnd={alSoltar} onTouchCancel={alSoltar}>
      <div className="drf-indicador" style={{ height: visible, opacity: visible > 6 ? 1 : 0 }} aria-hidden="true">
        <FiRefreshCw className={cargando ? "girando" : ""} style={{ transform: cargando ? undefined : `rotate(${tirando * 4}deg)` }} />
      </div>
      {children}
    </main>
  );
};
DeslizarRefrescar.propTypes = { children: PropTypes.node, className: PropTypes.string };
export default DeslizarRefrescar;
