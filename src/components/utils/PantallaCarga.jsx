import React, { useEffect, useState } from "react";
import { useEnLinea } from "./useEnLinea";
import PropTypes from "prop-types";
import icono from "../../assets/icono.svg";
import "./PantallaCarga.css";

// Pantalla de carga de marca: el logo con un anillo que gira
const PantallaCarga = ({ texto = "", enLinea = false }) => {
  const hayInternet = useEnLinea();
  const [lenta, setLenta] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLenta(true), 7000); return () => clearTimeout(t); }, []);
  const aviso = !hayInternet ? "Sin conexión" : lenta ? "La conexión está lenta, un momento…" : texto;
  return (
  <div className={`carga ${enLinea ? "carga--linea" : ""}`} role="status" aria-live="polite" aria-label="Cargando">
    <div className="carga-logo">
      <span className="carga-anillo" />
      <img src={icono} alt="" />
    </div>
    <div className="carga-marca"><span>LA PREVIA</span> <b>MUÑOZ</b></div>
    {aviso && <p className="carga-texto">{aviso}</p>}
  </div>
  );
};

PantallaCarga.propTypes = { texto: PropTypes.string, enLinea: PropTypes.bool };

export default PantallaCarga;
