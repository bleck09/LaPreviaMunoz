import React, { useState, useRef, useEffect } from "react";
import PropTypes from "prop-types";
import { FiCamera, FiChevronLeft, FiChevronRight, FiRotateCw, FiSun } from "react-icons/fi";
import "./GuiaFoto.css";

const Botella = () => (
  <svg className="gf-botella" viewBox="0 0 40 110" aria-hidden="true">
    <path d="M16 2h8v6c0 3 1 5 3 8 3 4 5 8 5 14v70a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V30c0-6 2-10 5-14 2-3 3-5 3-8z" />
    <rect x="12" y="52" width="16" height="30" rx="2" className="gf-etiqueta" />
  </svg>
);

const PASOS = [
  {
    titulo: "Toma la foto en vertical",
    texto: "Así el producto sale entero.",
    escena: () => (
      <div className="gf-escena">
        <div className="gf-envoltura">
          <div className="gf-giro">
            <div className="gf-celular"><i /></div>
          </div>
          <FiRotateCw className="gf-flecha" />
        </div>
      </div>
    )
  },
  {
    titulo: "Usa un fondo de un solo color",
    texto: "El verde es lo mejor. Azul o blanco también sirven.",
    escena: () => (
      <div className="gf-escena">
        <div className="gf-marco gf-fondo-ciclo"><Botella /></div>
        <div className="gf-muestras">
          <span className="verde" /><span className="azul" /><span className="blanco" />
        </div>
      </div>
    )
  },
  {
    titulo: "Centrado y con luz pareja",
    texto: "Sin sombras fuertes ni flash.",
    escena: () => (
      <div className="gf-escena">
        <div className="gf-envoltura">
          <div className="gf-marco gf-fondo-verde">
            <i className="esq a" /><i className="esq b" /><i className="esq c" /><i className="esq d" />
            <Botella />
          </div>
          <FiSun className="gf-sol" />
        </div>
      </div>
    )
  }
];

// Mini tutorial animado antes de abrir la cámara. Se puede omitir en cualquier momento.
const GuiaFoto = ({ onDone }) => {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1); // 1 = viene de la derecha, -1 = de la izquierda
  const [noMas, setNoMas] = useState(false);
  const inicio = useRef(null);
  const ultimo = i === PASOS.length - 1;
  const paso = PASOS[i];

  const ir = (n) => {
    if (n < 0 || n >= PASOS.length || n === i) return;
    setDir(n > i ? 1 : -1);
    setI(n);
  };

  // Deslizar a izquierda/derecha (dedo o mouse) y flechas del teclado
  const alBajar = (e) => { inicio.current = { x: e.clientX, y: e.clientY }; };
  const alSoltar = (e) => {
    const o = inicio.current; inicio.current = null;
    if (!o) return;
    const dx = e.clientX - o.x, dy = e.clientY - o.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) ir(dx < 0 ? i + 1 : i - 1);
  };
  useEffect(() => {
    const tecla = (e) => { if (e.key === "ArrowRight") ir(i + 1); else if (e.key === "ArrowLeft") ir(i - 1); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  return (
    <div className="gf" role="dialog" aria-modal="true" aria-label="Cómo tomar la foto">
      <div className="gf-arriba">
        <span className="gf-contador">{i + 1} / {PASOS.length}</span>
        <button type="button" className="gf-omitir" onClick={() => onDone(noMas)}>Omitir</button>
      </div>

      <div key={i} className={`gf-paso ${dir > 0 ? "desde-der" : "desde-izq"}`}
        onPointerDown={alBajar} onPointerUp={alSoltar} onPointerCancel={() => { inicio.current = null; }}>
        {paso.escena()}
        <div className="gf-textos">
          <h3>{paso.titulo}</h3>
          <p>{paso.texto}</p>
        </div>
      </div>

      <div className="gf-abajo">
        <div className="gf-puntos">
          {PASOS.map((_, n) => <button type="button" key={n} className={n === i ? "activo" : ""} onClick={() => ir(n)} aria-label={`Paso ${n + 1}`} />)}
        </div>
        {ultimo ? (
          <>
            <label className="gf-nomas"><input type="checkbox" checked={noMas} onChange={(e) => setNoMas(e.target.checked)} /> No volver a mostrar</label>
            <button type="button" className="btn btn--primario btn--bloque btn--grande" onClick={() => onDone(noMas)}><FiCamera /> Abrir cámara</button>
          </>
        ) : (
          <p className="gf-desliza"><FiChevronLeft /> Desliza para continuar <FiChevronRight /></p>
        )}
      </div>
    </div>
  );
};

GuiaFoto.propTypes = { onDone: PropTypes.func.isRequired };

export default GuiaFoto;
