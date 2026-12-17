import React, { useEffect } from "react";
import { Link, useRouteError, isRouteErrorResponse } from "react-router-dom";
import icono from "../../../assets/icono.svg";
import "./Error404.css";

// Cuando se publica una versión nueva, una pantalla abierta puede pedir un archivo que ya no existe.
// Eso no es un "404 de verdad": se recarga sola una vez para traer la versión nueva.
const esErrorDeVersion = (error) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(String(error?.message || error));

export const recargarUnaVez = () => {
  const ultima = Number(sessionStorage.getItem("lpm_recarga") || 0);
  if (Date.now() - ultima < 15000) return false; // evita bucles
  sessionStorage.setItem("lpm_recarga", String(Date.now()));
  window.location.reload();
  return true;
};

const Error404 = () => {
  const error = useRouteError();
  const noExiste = isRouteErrorResponse(error) && error.status === 404;
  const actualizacion = !noExiste && esErrorDeVersion(error);

  useEffect(() => { if (actualizacion) recargarUnaVez(); }, [actualizacion]);

  return (
    <div className="error-page">
      <div className="error-glow" />
      <div className="error-card">
        <img className="error-logo" src={icono} alt="" />
        <div className="error-marca"><span>LA PREVIA</span> <b>MUÑOZ</b></div>

        {actualizacion ? (
          <>
            <h2 className="error-title">Actualizando…</h2>
            <p className="error-message">Hay una versión nueva de la app. Se está cargando.</p>
            <button type="button" className="back-home-btn" onClick={() => window.location.reload()}>Actualizar ahora</button>
          </>
        ) : (
          <>
            <h1 className="error-code">{noExiste ? "404" : "¡Ups!"}</h1>
            <h2 className="error-title">{noExiste ? "Esta página no existe" : "Algo salió mal"}</h2>
            <p className="error-message">{noExiste ? "Puede que el enlace esté mal escrito." : "Intenta de nuevo. Si sigue igual, vuelve al inicio."}</p>
            <div className="error-botones">
              {!noExiste && <button type="button" className="back-home-btn back-home-btn--sec" onClick={() => window.location.reload()}>Reintentar</button>}
              <Link to="/" className="back-home-btn">Volver al inicio</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Error404;
