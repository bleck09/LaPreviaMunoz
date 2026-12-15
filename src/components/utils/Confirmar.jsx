import React, { useEffect, useState } from "react";
import { FiAlertTriangle, FiHelpCircle } from "react-icons/fi";
import "./Confirmar.css";

// Reemplaza window.confirm: await confirmar({ titulo, mensaje, textoOk, peligro }) -> true / false
// Hay que montar <ConfirmHost /> una vez (en MenuPrincipal).
let abrir = null;

export const confirmar = (opciones) =>
  new Promise((resolve) => {
    if (!abrir) { resolve(window.confirm(typeof opciones === "string" ? opciones : opciones.mensaje)); return; }
    abrir(typeof opciones === "string" ? { mensaje: opciones } : opciones, resolve);
  });

export const ConfirmHost = () => {
  const [estado, setEstado] = useState(null); // { opciones, resolve }

  useEffect(() => {
    abrir = (opciones, resolve) => setEstado({ opciones, resolve });
    return () => { abrir = null; };
  }, []);

  const cerrar = (valor) => { estado?.resolve(valor); setEstado(null); };

  useEffect(() => {
    if (!estado) return undefined;
    const tecla = (e) => { if (e.key === "Escape") { estado.resolve(false); setEstado(null); } };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [estado]);

  if (!estado) return null;
  const { titulo, mensaje, textoOk = "Aceptar", textoNo = "Cancelar", peligro } = estado.opciones;
  return (
    <div className="confirmar-fondo" onClick={() => cerrar(false)} role="presentation">
      <div className="confirmar-caja" role="alertdialog" aria-modal="true" aria-labelledby="confirmar-titulo" onClick={(e) => e.stopPropagation()}>
        <div className={`confirmar-icono ${peligro ? "peligro" : ""}`}>{peligro ? <FiAlertTriangle /> : <FiHelpCircle />}</div>
        <h3 id="confirmar-titulo">{titulo || "¿Estás segura?"}</h3>
        {mensaje && <p>{mensaje}</p>}
        <div className="confirmar-botones">
          <button type="button" className="btn btn--fantasma" onClick={() => cerrar(false)} autoFocus>{textoNo}</button>
          <button type="button" className={`btn ${peligro ? "btn--peligro" : "btn--primario"}`} onClick={() => cerrar(true)}>{textoOk}</button>
        </div>
      </div>
    </div>
  );
};
