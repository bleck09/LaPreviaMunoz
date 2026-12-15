import React, { useState } from "react";
import PropTypes from "prop-types";
import { FiCamera, FiChevronRight, FiRotateCw, FiSun } from "react-icons/fi";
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
        <div className="gf-giro">
          <div className="gf-celular"><i /></div>
        </div>
        <FiRotateCw className="gf-flecha" />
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
        <div className="gf-marco gf-fondo-verde">
          <i className="esq a" /><i className="esq b" /><i className="esq c" /><i className="esq d" />
          <Botella />
        </div>
        <FiSun className="gf-sol" />
      </div>
    )
  }
];

// Mini tutorial animado antes de abrir la cámara. Se puede omitir en cualquier momento.
const GuiaFoto = ({ onDone }) => {
  const [i, setI] = useState(0);
  const [noMas, setNoMas] = useState(false);
  const ultimo = i === PASOS.length - 1;
  const paso = PASOS[i];

  return (
    <div className="cat-fondo" onClick={() => onDone(noMas)}>
      <div className="cat-hoja gf-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Cómo tomar la foto">
        <button type="button" className="gf-omitir" onClick={() => onDone(noMas)}>Omitir</button>
        <div key={i} className="gf-paso">
          {paso.escena()}
          <h3>{paso.titulo}</h3>
          <p>{paso.texto}</p>
        </div>
        <div className="gf-puntos">
          {PASOS.map((_, n) => <button type="button" key={n} className={n === i ? "activo" : ""} onClick={() => setI(n)} aria-label={`Paso ${n + 1}`} />)}
        </div>
        <label className="gf-nomas"><input type="checkbox" checked={noMas} onChange={(e) => setNoMas(e.target.checked)} /> No volver a mostrar</label>
        {ultimo ? (
          <button type="button" className="btn btn--primario btn--bloque btn--grande" onClick={() => onDone(noMas)}><FiCamera /> Abrir cámara</button>
        ) : (
          <button type="button" className="btn btn--primario btn--bloque btn--grande" onClick={() => setI(i + 1)}>Siguiente <FiChevronRight /></button>
        )}
      </div>
    </div>
  );
};

GuiaFoto.propTypes = { onDone: PropTypes.func.isRequired };

export default GuiaFoto;
