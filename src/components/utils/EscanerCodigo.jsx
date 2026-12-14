import React, { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { FiX } from "react-icons/fi";
import "./EscanerCodigo.css";

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"];
const CAMARA = { video: { facingMode: { ideal: "environment" } }, audio: false };

// Escáner de códigos de barras con la cámara. Usa el detector nativo del navegador y,
// si no existe (iPhone, Firefox), la librería ZXing. Los lectores USB/Bluetooth no lo necesitan:
// escriben el código como un teclado en cualquier campo de texto.
const EscanerCodigo = ({ onDetect, onClose }) => {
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

    const terminar = (codigo) => {
      if (!activo || !codigo) return;
      activo = false;
      if (navigator.vibrate) navigator.vibrate(80);
      alDetectar.current(String(codigo).trim());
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
          await video.play();
          const buscar = async () => {
            if (!activo) return;
            try {
              const r = await detector.detect(video);
              if (r.length) return terminar(r[0].rawValue);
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
  }, []);

  return (
    <div className="escaner-overlay">
      <button type="button" className="escaner-cerrar" onClick={onClose} aria-label="Cerrar">
        <FiX size={26} />
      </button>
      {error ? (
        <p className="escaner-error">{error}</p>
      ) : (
        <>
          <video ref={videoRef} className="escaner-video" playsInline muted />
          <div className="escaner-mira" />
          <p className="escaner-ayuda">Apunta al código de barras</p>
        </>
      )}
    </div>
  );
};

EscanerCodigo.propTypes = {
  onDetect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

export default EscanerCodigo;
