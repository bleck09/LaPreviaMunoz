import { confirmar } from "./Confirmar";
import React, { useState } from "react";
import PropTypes from "prop-types";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiCheck, FiX, FiSettings, FiSearch } from "react-icons/fi";
import { TIPOS, CATEGORIAS_SUGERIDAS, tipoDeCategoria } from "./productos";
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
const MAX_CHIPS = 8;

// Categoría del producto, filtrada por el tipo elegido (licor → Whisky, Ron…; sin alcohol → Gaseosas, Aguas…).
// Pocas opciones salen como botones; con muchas hay buscador. Las sugeridas se crean al elegirlas.
export const SelectorCategoria = ({ valor, onChange, categorias, crear, onAdministrar, tipo }) => {
  const [panel, setPanel] = useState(false);
  const [texto, setTexto] = useState("");
  const [verTodas, setVerTodas] = useState(false);

  const existentes = new Set(categorias.map(c => sinAcentos(c.nombre)));
  const propias = categorias.filter(c => { const t = tipoDeCategoria(c); return t === tipo || t === "todos"; });
  const sugeridas = (CATEGORIAS_SUGERIDAS[tipo] || []).filter(n => !existentes.has(sinAcentos(n))).map(n => ({ id: `sug-${n}`, nombre: n, sugerida: true }));
  const base = [...propias, ...sugeridas];
  const lista = verTodas ? [...base, ...categorias.filter(c => !propias.includes(c))] : base;

  // Elegir una sugerida la crea; si no hay permiso para crear, igual queda elegida en el producto
  const elegir = async (c) => {
    if (c.sugerida) { try { await crear(c.nombre, tipo); } catch { /* se usa igual solo en el producto */ } }
    onChange(c.nombre);
    setTexto(""); setPanel(false); setVerTodas(false);
  };
  const crearNueva = async () => {
    let creada = "";
    const ok = await intentar(async () => { creada = await crear(texto, tipo); });
    if (ok) { onChange(creada); setTexto(""); setPanel(false); setVerTodas(false); }
  };

  if (!panel) {
    const actual = valor && !base.some(c => c.nombre === valor) ? [{ id: "actual", nombre: valor }] : [];
    const chips = [...actual, ...base].slice(0, MAX_CHIPS + actual.length);
    return (
      <div className="cat-selector">
        <div className="cat-chips">
          {chips.map(c => (
            <button type="button" key={c.id} className={`chip ${valor === c.nombre ? "chip--activo" : ""}`} onClick={() => elegir(c)}>{c.nombre}</button>
          ))}
          <button type="button" className="chip chip-nueva" onClick={() => setPanel(true)}>
            <FiSearch /> {base.length > MAX_CHIPS ? `Más (${base.length - MAX_CHIPS})` : "Buscar o crear"}
          </button>
        </div>
      </div>
    );
  }

  const q = sinAcentos(texto);
  const coinciden = lista.filter(c => !q || sinAcentos(c.nombre).includes(q));
  const visibles = coinciden.slice(0, MAX_OPCIONES);
  const exacta = lista.some(c => sinAcentos(c.nombre) === q);
  const ejemplos = (CATEGORIAS_SUGERIDAS[tipo] || []).slice(0, 2).join(", ");

  return (
    <div className="cat-selector">
      <div className="buscador">
        <FiSearch className="search-icon" />
        <input autoFocus type="text" placeholder={`Buscar o crear${ejemplos ? ` (ej. ${ejemplos})` : ""}`} value={texto} maxLength={30}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (visibles.length === 1) elegir(visibles[0]); else if (texto.trim() && !exacta) crearNueva(); }
            if (e.key === "Escape") { e.stopPropagation(); setPanel(false); }
          }} />
      </div>
      <ul className="cat-opciones">
        {texto.trim() && !exacta && (
          <li><button type="button" className="cat-crear" onClick={crearNueva}><FiPlus /> Crear «{texto.trim()}»</button></li>
        )}
        {visibles.map(c => (
          <li key={c.id}><button type="button" className={valor === c.nombre ? "activa" : ""} onClick={() => elegir(c)}>{c.nombre}{valor === c.nombre && <FiCheck />}</button></li>
        ))}
        {visibles.length === 0 && !texto.trim() && <li className="cat-vacio">Aún no hay categorías. Escribe una para crearla.</li>}
        {coinciden.length > MAX_OPCIONES && <li className="cat-vacio">{coinciden.length - MAX_OPCIONES} más… sigue escribiendo para filtrar</li>}
      </ul>
      <div className="cat-pie">
        <button type="button" className="cat-admin" onClick={() => setPanel(false)}><FiX /> Cerrar</button>
        <button type="button" className="cat-admin" onClick={() => setVerTodas(v => !v)}>{verTodas ? "Solo de este tipo" : "Ver todas"}</button>
        {onAdministrar && <button type="button" className="cat-admin" onClick={onAdministrar}><FiSettings /> Administrar</button>}
      </div>
    </div>
  );
};
SelectorCategoria.propTypes = {
  valor: PropTypes.string, onChange: PropTypes.func.isRequired, categorias: PropTypes.array.isRequired,
  crear: PropTypes.func.isRequired, onAdministrar: PropTypes.func, tipo: PropTypes.string,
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
                  <span>{c.nombre} <small className="cat-tipo">{TIPOS[tipoDeCategoria(c)]?.etiqueta || "Todos los tipos"}</small></span>
                  <button className="btn btn--fantasma btn--icono btn--chico" aria-label={`Renombrar ${c.nombre}`} onClick={() => { setEditando(c.id); setTexto(c.nombre); }}><FiEdit2 /></button>
                  <button className="btn btn--peligro btn--icono btn--chico" aria-label={`Eliminar ${c.nombre}`}
                    onClick={async () => (await confirmar({ titulo: "¿Eliminar la categoría?", mensaje: `«${c.nombre}» se quitará de la lista. Los productos no se borran.`, textoOk: "Sí, eliminar", peligro: true })) && intentar(() => eliminar(c), "Categoría eliminada")}><FiTrash2 /></button>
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
