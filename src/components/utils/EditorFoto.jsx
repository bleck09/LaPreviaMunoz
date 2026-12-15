import React, { useState, useRef, useEffect, useCallback } from "react";
import PropTypes from "prop-types";
import toast from "react-hot-toast";
import { FiX, FiCheck, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { LuZoomIn, LuZoomOut, LuEraser, LuBrush, LuWand, LuUndo2, LuRotateCcw, LuMove } from "react-icons/lu";
import { mascaraAuto, varita, pintar, hayTransparencia, muestrearFondo } from "./fondo";
import "./EditorFoto.css";

// Tamaño de trabajo y de la foto final: vertical 3:4. Pesa unos 30-45 KB sin importar el zoom que uses.
const W = 480;
const H = 640;
const ZOOM_MAX = 4;

// ---- geometría del encuadre (la foto cubre el marco; el zoom la agranda) ----
const geom = (img, zoom) => {
  const s = Math.max(W / img.width, H / img.height) * zoom;
  return { iw: img.width * s, ih: img.height * s };
};
const limitar = (img, p, zoom) => {
  const { iw, ih } = geom(img, zoom);
  const mx = Math.max(0, (iw - W) / 2), my = Math.max(0, (ih - H) / 2);
  return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
};
// Zoom mínimo: la foto entera dentro del marco (si no es vertical, sobran franjas que se rellenan con el color del borde)
const zoomMinimo = (img) => Math.min(W / img.width, H / img.height) / Math.max(W / img.width, H / img.height);
const colorBorde = (img) => {
  const w = 48, h = Math.max(1, Math.round(48 * img.height / img.width));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const [r, g, b] = muestrearFondo(ctx.getImageData(0, 0, w, h).data, w, h);
  return `rgb(${r},${g},${b})`;
};
const dibujarMarco = (ctx, img, zoom, p, relleno) => {
  const { iw, ih } = geom(img, zoom);
  ctx.fillStyle = relleno;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, W / 2 + p.x - iw / 2, H / 2 + p.y - ih / 2, iw, ih);
};

const AYUDA = {
  quitar: "Pinta sobre lo que sobra para borrarlo.",
  conservar: "Pinta lo que se borró por error para recuperarlo.",
  varita: "Toca una zona de un solo color para borrarla de un toque."
};

// Editor de foto de producto: 1) encuadre (mover y acercar) y 2) fondo (automático + retoque a mano)
const EditorFoto = ({ archivo, onListo, onCancelar }) => {
  const [img, setImg] = useState(null);
  const [etapa, setEtapa] = useState("encuadre");
  const [zoom, setZoom] = useState(1);
  const [relleno, setRelleno] = useState("#fff");
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const cvEnc = useRef(null);
  const cvFondo = useRef(null);

  const [quitar, setQuitar] = useState(true);
  const [herramienta, setHerramienta] = useState("quitar");
  const [radio, setRadio] = useState(16);
  const [tol, setTol] = useState(45);
  const [niveles, setNiveles] = useState(0); // cuántos pasos se pueden deshacer
  const [cursor, setCursor] = useState(null);
  const datos = useRef(null); // { px: colores originales, salida: ImageData }
  const mascara = useRef(null);
  const pilas = useRef([]);
  const pintando = useRef(null);

  // Cargar la foto
  useEffect(() => {
    const url = URL.createObjectURL(archivo);
    const im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); setRelleno(colorBorde(im)); setZoom(zoomMinimo(im)); setImg(im); };
    im.onerror = () => { URL.revokeObjectURL(url); toast.error("No se pudo leer la foto."); onCancelar(); };
    im.src = url;
  }, [archivo, onCancelar]);

  // Dibujar el encuadre
  useEffect(() => {
    if (!img || etapa !== "encuadre" || !cvEnc.current) return;
    dibujarMarco(cvEnc.current.getContext("2d"), img, zoom, limitar(img, pos, zoom), relleno);
  }, [img, zoom, pos, etapa, relleno]);

  // ---------- ETAPA 1: ENCUADRE ----------
  const punteros = useRef(new Map());
  const gesto = useRef(null);
  const cambiarZoom = (z) => {
    const nuevo = Math.min(ZOOM_MAX, Math.max(zoomMinimo(img), z));
    setZoom(nuevo);
    setPos(p => limitar(img, p, nuevo));
  };
  const bajarEnc = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      gesto.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
    }
  };
  const moverEnc = (e) => {
    const prev = punteros.current.get(e.pointerId);
    if (!prev) return;
    const k = W / e.currentTarget.getBoundingClientRect().width;
    const actual = { x: e.clientX, y: e.clientY };
    if (punteros.current.size === 1) {
      const dx = (actual.x - prev.x) * k, dy = (actual.y - prev.y) * k;
      setPos(p => limitar(img, { x: p.x + dx, y: p.y + dy }, zoom));
    }
    punteros.current.set(e.pointerId, actual);
    if (punteros.current.size === 2 && gesto.current) {
      const [a, b] = [...punteros.current.values()];
      cambiarZoom(gesto.current.z * Math.hypot(a.x - b.x, a.y - b.y) / gesto.current.d);
    }
  };
  const soltarEnc = (e) => { punteros.current.delete(e.pointerId); gesto.current = null; };

  // ---------- ETAPA 2: FONDO ----------
  const renderFondo = useCallback(() => {
    const d = datos.current, c = cvFondo.current, m = mascara.current;
    if (!d || !c || !m) return;
    const out = d.salida.data;
    for (let k = 0; k < m.length; k++) out[k * 4 + 3] = m[k];
    c.getContext("2d").putImageData(d.salida, 0, 0);
  }, []);

  useEffect(() => { if (etapa === "fondo") renderFondo(); }, [etapa, renderFondo]);

  const guardarPaso = () => {
    pilas.current.push(mascara.current.slice());
    if (pilas.current.length > 20) pilas.current.shift();
    setNiveles(pilas.current.length);
  };
  const calcular = (activo, t) =>
    activo ? mascaraAuto(datos.current.px, W, H, t) : new Uint8ClampedArray(W * H).fill(255);

  const aFondo = () => {
    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    dibujarMarco(ctx, img, zoom, limitar(img, pos, zoom), relleno);
    const id = ctx.getImageData(0, 0, W, H);
    datos.current = { px: new Uint8ClampedArray(id.data), salida: id };
    mascara.current = calcular(quitar, tol);
    pilas.current = [];
    setNiveles(0);
    setEtapa("fondo");
  };

  const alternarQuitar = (v) => {
    guardarPaso();
    setQuitar(v);
    mascara.current = calcular(v, tol);
    renderFondo();
  };
  const cambiarTol = (t) => {
    setTol(t);
    mascara.current = calcular(quitar, t);
    renderFondo();
  };
  const reiniciar = () => { guardarPaso(); mascara.current = calcular(quitar, tol); renderFondo(); };
  const deshacer = () => {
    const previa = pilas.current.pop();
    if (!previa) return;
    mascara.current = previa;
    setNiveles(pilas.current.length);
    renderFondo();
  };

  const coord = (e) => {
    const r = cvFondo.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height, rx: e.clientX - r.left, ry: e.clientY - r.top, k: r.width / W };
  };
  const valorPincel = () => (herramienta === "quitar" ? 0 : 255);
  const bajarFondo = (e) => {
    if (!quitar) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = coord(e);
    guardarPaso();
    if (herramienta === "varita") {
      varita(datos.current.px, W, H, p.x, p.y, tol, mascara.current);
      renderFondo();
      return;
    }
    pintando.current = { x: p.x, y: p.y };
    pintar(mascara.current, W, H, p.x, p.y, radio, valorPincel());
    renderFondo();
    setCursor({ x: p.rx, y: p.ry, k: p.k });
  };
  const moverFondo = (e) => {
    if (!quitar || herramienta === "varita") return;
    const p = coord(e);
    if (pintando.current) {
      const a = pintando.current;
      const pasos = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.y - a.y) / (radio / 2)));
      for (let i = 1; i <= pasos; i++) pintar(mascara.current, W, H, a.x + (p.x - a.x) * i / pasos, a.y + (p.y - a.y) * i / pasos, radio, valorPincel());
      pintando.current = { x: p.x, y: p.y };
      renderFondo();
    }
    if (pintando.current || e.pointerType === "mouse") setCursor({ x: p.rx, y: p.ry, k: p.k });
  };
  const soltarFondo = (e) => {
    pintando.current = null;
    if (e.pointerType !== "mouse") setCursor(null);
  };

  const terminar = () => {
    const d = datos.current;
    const out = document.createElement("canvas");
    out.width = W; out.height = H;
    const ctx = out.getContext("2d");
    if (!quitar || !hayTransparencia(mascara.current)) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(d.px), W, H), 0, 0);
      onListo(out.toDataURL("image/jpeg", 0.78));
    } else {
      renderFondo();
      ctx.putImageData(d.salida, 0, 0);
      onListo(out.toDataURL("image/webp", 0.85)); // WebP con transparencia: liviano
    }
  };

  const esPincel = herramienta !== "varita";

  return (
    <div className="ef" role="dialog" aria-modal="true" aria-label="Editar foto">
      <div className="ef-top">
        <h3>{etapa === "encuadre" ? "Encuadra el producto" : "Quita el fondo"}</h3>
        <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={onCancelar} aria-label="Cancelar"><FiX /></button>
      </div>

      <div className="ef-lienzo" style={{ "--reserva": etapa === "encuadre" ? "250px" : "372px" }}>
        {!img ? (
          <p className="texto-tenue">Cargando foto…</p>
        ) : etapa === "encuadre" ? (
          <div className="ef-marco ef-marco--enc">
            <canvas ref={cvEnc} width={W} height={H}
              onPointerDown={bajarEnc} onPointerMove={moverEnc} onPointerUp={soltarEnc} onPointerCancel={soltarEnc}
              onWheel={(e) => cambiarZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9))} />
            <i className="ef-guia" />
          </div>
        ) : (
          <div className="ef-marco ef-marco--fondo">
            <canvas ref={cvFondo} width={W} height={H}
              onPointerDown={bajarFondo} onPointerMove={moverFondo} onPointerUp={soltarFondo} onPointerCancel={soltarFondo}
              onPointerLeave={() => setCursor(null)} />
            {cursor && esPincel && quitar && (
              <span className={`ef-anillo ${herramienta}`} style={{ left: cursor.x, top: cursor.y, width: radio * 2 * cursor.k, height: radio * 2 * cursor.k }} />
            )}
          </div>
        )}
      </div>

      {img && etapa === "encuadre" && (
        <div className="ef-panel">
          <p className="ef-ayuda"><LuMove /> Arrastra para mover · pellizca para acercar</p>
          <div className="ef-zoom">
            <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={() => cambiarZoom(zoom - 0.25)} aria-label="Alejar"><LuZoomOut /></button>
            <input type="range" min={zoomMinimo(img)} max={ZOOM_MAX} step="0.01" value={zoom} onChange={(e) => cambiarZoom(Number(e.target.value))} aria-label="Zoom" />
            <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={() => cambiarZoom(zoom + 0.25)} aria-label="Acercar"><LuZoomIn /></button>
            <button type="button" className="btn btn--fantasma btn--chico" onClick={() => { setZoom(zoomMinimo(img)); setPos({ x: 0, y: 0 }); }}>Centrar</button>
          </div>
        </div>
      )}

      {img && etapa === "fondo" && (
        <div className="ef-panel">
          <label className="ef-check">
            <input type="checkbox" checked={quitar} onChange={(e) => alternarQuitar(e.target.checked)} />
            Quitar el fondo
          </label>
          {quitar && (
            <>
              <div className="ef-seg" role="group" aria-label="Herramienta">
                <button type="button" className={herramienta === "quitar" ? "activo" : ""} onClick={() => setHerramienta("quitar")}><LuEraser /> Quitar</button>
                <button type="button" className={herramienta === "conservar" ? "activo" : ""} onClick={() => setHerramienta("conservar")}><LuBrush /> Conservar</button>
                <button type="button" className={herramienta === "varita" ? "activo" : ""} onClick={() => setHerramienta("varita")}><LuWand /> Varita</button>
              </div>
              <p className="ef-ayuda">{AYUDA[herramienta]}</p>
              <div className="ef-fila">
                {esPincel ? (
                  <label>Tamaño del pincel<input type="range" min="4" max="48" value={radio} onChange={(e) => setRadio(Number(e.target.value))} /></label>
                ) : null}
                <label>Sensibilidad<input type="range" min="10" max="120" value={tol} onPointerDown={guardarPaso} onChange={(e) => cambiarTol(Number(e.target.value))} /></label>
              </div>
              <div className="ef-fila ef-acciones">
                <button type="button" className="btn btn--fantasma btn--chico" onClick={deshacer} disabled={niveles === 0}><LuUndo2 /> Deshacer</button>
                <button type="button" className="btn btn--fantasma btn--chico" onClick={reiniciar}><LuRotateCcw /> Automático</button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="ef-pie">
        {etapa === "encuadre" ? (
          <>
            <button type="button" className="btn btn--fantasma btn--grande" onClick={onCancelar}>Cancelar</button>
            <button type="button" className="btn btn--primario btn--grande" onClick={aFondo} disabled={!img}>Siguiente <FiChevronRight /></button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--fantasma btn--grande" onClick={() => setEtapa("encuadre")}><FiChevronLeft /> Encuadre</button>
            <button type="button" className="btn btn--primario btn--grande" onClick={terminar}><FiCheck /> Usar foto</button>
          </>
        )}
      </div>
    </div>
  );
};

EditorFoto.propTypes = {
  archivo: PropTypes.object.isRequired,
  onListo: PropTypes.func.isRequired,
  onCancelar: PropTypes.func.isRequired,
};

export default EditorFoto;
