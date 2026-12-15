import React, { useState } from "react";
import PropTypes from "prop-types";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiCheck, FiX, FiSettings, FiSearch, FiChevronDown } from "react-icons/fi";
import "./Categorias.css";

const intentar = async (accion, exito) => {
  try {
    await accion();
    if (exito) toast.success(exito);
    return true;
  } catch (e) {
    toast.error(e.message || "No se pudo completar.");
    return false;
  }
};

const sinAcentos = (t = "") => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const MAX_OPCIONES = 30;

// Selector con buscador: sirve igual con 5 categorías que con 1000. Escribes, eliges o creas al momento.
export const SelectorCategoria = ({ valor, onChange, categorias, crear, onAdministrar }) => {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");

  const q = sinAcentos(texto);
  const coinciden = categorias.filter(c => !q || sinAcentos(c.nombre).includes(q));
  const visibles = coinciden.slice(0, MAX_OPCIONES);
  const exacta = categorias.some(c => sinAcentos(c.nombre) === q);

  const elegir = (nombre) => { onChange(nombre); setTexto(""); setAbierto(false); };
  const crearNueva = async () => {
    let creada = "";
    const ok = await intentar(async () => { creada = await crear(texto); });
    if (ok) elegir(creada);
  };

  if (!abierto) {
    return (
      <div className="cat-selector">
        <button type="button" className={`cat-valor ${valor ? "" : "vacio"}`} onClick={() => setAbierto(true)}>
          <span>{valor || "Elegir categoría"}</span><FiChevronDown />
        </button>
      </div>
    );
  }

  return (
    <div className="cat-selector">
      <div className="buscador">
        <FiSearch className="search-icon" />
        <input autoFocus type="text" placeholder="Buscar o crear categoría" value={texto} maxLength={30}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (visibles.length === 1) elegir(visibles[0].nombre); else if (texto.trim() && !exacta) crearNueva(); }
            if (e.key === "Escape") { e.stopPropagation(); setAbierto(false); }
          }} />
      </div>
      <ul className="cat-opciones">
        {texto.trim() && !exacta && (
          <li><button type="button" className="cat-crear" onClick={crearNueva}><FiPlus /> Crear «{texto.trim()}»</button></li>
        )}
        {visibles.map(c => (
          <li key={c.id}><button type="button" className={valor === c.nombre ? "activa" : ""} onClick={() => elegir(c.nombre)}>{c.nombre}{valor === c.nombre && <FiCheck />}</button></li>
        ))}
        {visibles.length === 0 && !texto.trim() && <li className="cat-vacio">Aún no hay categorías. Escribe una para crearla.</li>}
        {coinciden.length > MAX_OPCIONES && <li className="cat-vacio">{coinciden.length - MAX_OPCIONES} más… sigue escribiendo para filtrar</li>}
      </ul>
      <div className="cat-pie">
        <button type="button" className="cat-admin" onClick={() => setAbierto(false)}><FiX /> Cerrar</button>
        {onAdministrar && <button type="button" className="cat-admin" onClick={onAdministrar}><FiSettings /> Administrar</button>}
      </div>
    </div>
  );
};
SelectorCategoria.propTypes = {
  valor: PropTypes.string, onChange: PropTypes.func.isRequired, categorias: PropTypes.array.isRequired,
  crear: PropTypes.func.isRequired, onAdministrar: PropTypes.func,
};

// Pantalla para crear, renombrar y borrar categorías
export const GestorCategorias = ({ categorias, sinPermiso, crear, renombrar, eliminar, onClose }) => {
  const [nuevo, setNuevo] = useState("");
  const [editando, setEditando] = useState(null); // id
  const [texto, setTexto] = useState("");

  return (
    <div className="cat-fondo" onClick={onClose}>
      <div className="cat-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Categorías">
        <div className="modal-titulo">
          <h3>Categorías</h3>
          <button type="button" className="btn btn--fantasma btn--icono btn--chico" onClick={onClose} aria-label="Cerrar"><FiX /></button>
        </div>
        {sinPermiso && <p className="cat-aviso">Para crear o editar categorías falta pegar la regla de «categorias» en Firestore (te la dio el asistente).</p>}

        <form className="campo-con-boton" onSubmit={async (e) => { e.preventDefault(); if (await intentar(() => crear(nuevo), "Categoría creada")) setNuevo(""); }}>
          <input className="input" placeholder="Buscar o crear categoría" value={nuevo} maxLength={30} onChange={(e) => setNuevo(e.target.value)} />
          <button type="submit" className="btn btn--primario btn--icono" aria-label="Agregar"><FiPlus /></button>
        </form>

        <ul className="cat-lista">
          {categorias.filter(c => !nuevo.trim() || sinAcentos(c.nombre).includes(sinAcentos(nuevo))).slice(0, 60).map(c => (
            <li key={c.id}>
              {editando === c.id ? (
                <>
                  <input className="input" autoFocus value={texto} maxLength={30} onChange={(e) => setTexto(e.target.value)} />
                  <button className="btn btn--primario btn--icono btn--chico" aria-label="Guardar"
                    onClick={async () => { if (await intentar(() => renombrar(c, texto), "Categoría actualizada")) setEditando(null); }}><FiCheck /></button>
                  <button className="btn btn--fantasma btn--icono btn--chico" aria-label="Cancelar" onClick={() => setEditando(null)}><FiX /></button>
                </>
              ) : (
                <>
                  <span>{c.nombre}</span>
                  <button className="btn btn--fantasma btn--icono btn--chico" aria-label={`Renombrar ${c.nombre}`} onClick={() => { setEditando(c.id); setTexto(c.nombre); }}><FiEdit2 /></button>
                  <button className="btn btn--peligro btn--icono btn--chico" aria-label={`Eliminar ${c.nombre}`}
                    onClick={() => window.confirm(`¿Eliminar la categoría "${c.nombre}"?`) && intentar(() => eliminar(c), "Categoría eliminada")}><FiTrash2 /></button>
                </>
              )}
            </li>
          ))}
        </ul>
        {categorias.length > 60 && !nuevo.trim() && <p className="cat-vacio">Mostrando 60 de {categorias.length}. Escribe arriba para buscar.</p>}
      </div>
    </div>
  );
};
GestorCategorias.propTypes = {
  categorias: PropTypes.array.isRequired, sinPermiso: PropTypes.bool, crear: PropTypes.func.isRequired,
  renombrar: PropTypes.func.isRequired, eliminar: PropTypes.func.isRequired, onClose: PropTypes.func.isRequired,
};
