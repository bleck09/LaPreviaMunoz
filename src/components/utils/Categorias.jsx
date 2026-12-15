import React, { useState } from "react";
import PropTypes from "prop-types";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiCheck, FiX, FiSettings } from "react-icons/fi";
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

// Selector para el formulario del producto: chips + "Nueva" al momento
export const SelectorCategoria = ({ valor, onChange, categorias, crear, onAdministrar }) => {
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState("");

  const guardar = async () => {
    let creada = "";
    const ok = await intentar(async () => { creada = await crear(nombre); });
    if (ok) { onChange(creada); setNombre(""); setCreando(false); }
  };

  return (
    <div className="cat-selector">
      <div className="cat-chips">
        {categorias.map(c => (
          <button type="button" key={c.id} className={`chip ${valor === c.nombre ? "chip--activo" : ""}`} onClick={() => onChange(c.nombre)}>{c.nombre}</button>
        ))}
        {!creando && <button type="button" className="chip chip-nueva" onClick={() => setCreando(true)}><FiPlus /> Nueva</button>}
      </div>
      {creando && (
        <div className="campo-con-boton cat-nueva">
          <input className="input" autoFocus placeholder="Nombre de la nueva categoría" value={nombre} maxLength={30}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); guardar(); } }} />
          <button type="button" className="btn btn--primario btn--icono" onClick={guardar} aria-label="Crear categoría"><FiCheck /></button>
          <button type="button" className="btn btn--fantasma btn--icono" onClick={() => { setCreando(false); setNombre(""); }} aria-label="Cancelar"><FiX /></button>
        </div>
      )}
      {onAdministrar && <button type="button" className="cat-admin" onClick={onAdministrar}><FiSettings /> Administrar categorías</button>}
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
          <input className="input" placeholder="Nueva categoría (ej. Espumantes)" value={nuevo} maxLength={30} onChange={(e) => setNuevo(e.target.value)} />
          <button type="submit" className="btn btn--primario btn--icono" aria-label="Agregar"><FiPlus /></button>
        </form>

        <ul className="cat-lista">
          {categorias.map(c => (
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
      </div>
    </div>
  );
};
GestorCategorias.propTypes = {
  categorias: PropTypes.array.isRequired, sinPermiso: PropTypes.bool, crear: PropTypes.func.isRequired,
  renombrar: PropTypes.func.isRequired, eliminar: PropTypes.func.isRequired, onClose: PropTypes.func.isRequired,
};
