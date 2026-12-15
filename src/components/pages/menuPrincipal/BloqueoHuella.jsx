import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { MdFingerprint } from "react-icons/md";
import logo from "../../../assets/logo.svg";
import "./BloqueoHuella.css";

// Pantalla que tapa la app hasta que el usuario se identifica con su huella
const BloqueoHuella = ({ nombre, onVerificar, onSalir }) => {
  const [probando, setProbando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const intentoAutomatico = useRef(false);

  const intentar = async () => {
    setProbando(true);
    setFallo(false);
    const ok = await onVerificar();
    if (!ok) setFallo(true);
    setProbando(false);
  };

  // Al abrirse pide la huella sola; si el navegador exige un toque, queda el botón grande
  useEffect(() => {
    if (intentoAutomatico.current) return;
    intentoAutomatico.current = true;
    intentar();
  }, []);

  return (
    <div className="bloqueo">
      <img src={logo} alt="La Previa Muñoz" className="bloqueo-logo" />
      <p className="bloqueo-hola">Hola{nombre ? `, ${nombre}` : ""}</p>

      <button className={`bloqueo-huella ${probando ? "probando" : ""}`} onClick={intentar} disabled={probando} aria-label="Desbloquear con huella">
        <MdFingerprint size={72} />
      </button>
      <p className="bloqueo-texto">{fallo ? "No se pudo verificar. Toca para reintentar." : "Toca para entrar con tu huella"}</p>

      <button className="bloqueo-salir" onClick={onSalir}>Usar otra cuenta</button>
    </div>
  );
};

BloqueoHuella.propTypes = {
  nombre: PropTypes.string,
  onVerificar: PropTypes.func.isRequired,
  onSalir: PropTypes.func.isRequired
};

export default BloqueoHuella;
