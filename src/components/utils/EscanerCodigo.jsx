import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { FiX } from "react-icons/fi";
import "./EscanerCodigo.css";

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
// Más resolución y enfoque continuo: los códigos de barras finos necesitan imagen nítida
const CAMARA = { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: "continuous" }] }, audio: false };
const enfocarSiSePuede = (stream) => {
  const pista = stream?.getVideoTracks?.()[0];
  pista?.applyConstraints?.({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
};

// Escáner de códigos de barras con la cámara. Usa el detector nativo del navegador y,
// si no existe (iPhone, Firefox), la librería ZXing. Los lectores USB/Bluetooth no lo necesitan:
// escriben el código como un teclado en cualquier campo de texto.
const EscanerCodigo = ({ onDetect, onClose, continuo = false, mensaje = "", extra = null, enLinea = false, pie = null, destello = "" }) => {
  const videoRef = useRef(null);
  const alDetectar = useRef(onDetect);
  const [error, setError] = useState("");

  useEffect(() => {
    alDetectar.current = onDetect;
  }, [onDetect]);

  useEffect(() => {
    let activo = true;
    let stream = null;
    let raf = 0;
    let controles = null;

    // En modo continuo la cámara sigue abierta: el mismo código solo cuenta otra vez
    // cuando salió de la imagen (más de 1.2 s sin verlo). Así una etiqueta quieta suma 1, no 20.
    let ultimo = "";
    let ultimoVisto = 0;
    // Una lectura solo vale si se repite igual en fotogramas seguidos: las borrosas cambian cada vez
    let candidato = "";
    let seguidas = 0;
    let candidatoVisto = 0;
    const terminar = (codigo) => {
      const ahora = Date.now();
      if (!activo || !codigo) return;
      const texto = String(codigo).trim();
      if (texto === candidato && ahora - candidatoVisto < 700) seguidas += 1;
      else { candidato = texto; seguidas = 1; }
      candidatoVisto = ahora;
      if (seguidas < 3) return;
      if (continuo) {
        const repetido = texto === ultimo && ahora - ultimoVisto < 2500; // el mismo código solo suma otra vez tras retirarlo ~2.5 s
        ultimo = texto;
        ultimoVisto = ahora;
        if (repetido) return;
      } else activo = false;
      if (navigator.vibrate) navigator.vibrate(80);
      alDetectar.current(texto);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("La cámara solo funciona en una página segura (HTTPS).");
        return;
      }
      try {
        if ("BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({ formats: FORMATOS });
          stream = await navigator.mediaDevices.getUserMedia(CAMARA);
          if (!activo) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          const video = videoRef.current;
          video.srcObject = stream;
          enfocarSiSePuede(stream);
          await video.play();
          const buscar = async () => {
            if (!activo) return;
            try {
              const r = await detector.detect(video);
              if (r.length) terminar(r[0].rawValue);
              if (!activo) return;
            } catch {
              /* el fotograma aún no está listo */
            }
            raf = requestAnimationFrame(buscar);
          };
          buscar();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const lector = new BrowserMultiFormatReader();
          controles = await lector.decodeFromConstraints(CAMARA, videoRef.current, (res) => {
            if (res) terminar(res.getText());
          });
          if (!activo) controles.stop();
        }
      } catch (e) {
        setError(e?.name === "NotAllowedError" ? "Permiso de cámara denegado." : "No se pudo abrir la cámara.");
      }
    })();

    return () => {
      activo = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      controles?.stop();
    };
  }, [continuo]);

  return (
    <div className={`escaner-overlay ${enLinea ? "escaner-overlay--linea" : ""} ${destello ? `escaner-overlay--${destello}` : ""}`}>
      <button type="button" className="escaner-cerrar" onClick={onClose} aria-label={enLinea ? "Ocultar cámara" : "Cerrar"}>
        <FiX size={enLinea ? 18 : 26} />
      </button>
      {error ? (
        <p className="escaner-error">{error}</p>
      ) : (
        <>
          <video ref={videoRef} className="escaner-video" playsInline muted />
          <div className="escaner-mira" />
          {pie ? <div className="escaner-pie">{pie}</div> : <p className="escaner-ayuda">{mensaje || "Apunta al código de barras"}</p>}
          {extra && (
            <button type="button" className="btn btn--fantasma escaner-extra" onClick={extra.accion}>{extra.texto}</button>
          )}
          {continuo && !enLinea && (
            <button type="button" className="btn btn--primario btn--grande escaner-listo" onClick={onClose}>Listo</button>
          )}
        </>
      )}
    </div>
  );
};

EscanerCodigo.propTypes = {
  onDetect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  continuo: PropTypes.bool,
  mensaje: PropTypes.string,
  enLinea: PropTypes.bool,
  pie: PropTypes.node,
  destello: PropTypes.string,
  extra: PropTypes.shape({ texto: PropTypes.string, accion: PropTypes.func }),
};

export default EscanerCodigo;
