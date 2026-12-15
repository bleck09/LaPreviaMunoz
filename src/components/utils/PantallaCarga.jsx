import React from "react";
import PropTypes from "prop-types";
import icono from "../../assets/icono.svg";
import "./PantallaCarga.css";

// Pantalla de carga de marca: el logo con un anillo que gira
const PantallaCarga = ({ texto = "", enLinea = false }) => (
  <div className={`carga ${enLinea ? "carga--linea" : ""}`} role="status" aria-live="polite" aria-label="Cargando">
    <div className="carga-logo">
      <span className="carga-anillo" />
      <img src={icono} alt="" />
    </div>
    <div className="carga-marca"><span>LA PREVIA</span> <b>MUÑOZ</b></div>
    {texto && <p className="carga-texto">{texto}</p>}
  </div>
);

PantallaCarga.propTypes = { texto: PropTypes.string, enLinea: PropTypes.bool };

export default PantallaCarga;
