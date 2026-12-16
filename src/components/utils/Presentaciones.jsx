import React, { useState } from "react";
import PropTypes from "prop-types";
import { FiPlus, FiCheck, FiChevronDown } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { armarNiveles, factoresDe, recalcularNiveles, nombreUnidades } from "./productos";

// Los tres pasos del formulario que manejan cómo viene, cuánto se compró y a cuánto se vende cada presentación.
// Todos escriben en form.niveles: [{ nombre, trae, cant, costo, precio, codigo }] ordenado de menor a mayor.

const cambiarNivel = (setForm, editando, i, campos) =>
  setForm(prev => recalcularNiveles({ ...prev, niveles: prev.niveles.map((n, j) => (j === i ? { ...n, ...campos } : n)) }, editando));

const minus = (t = "") => t.toLowerCase();

// ---------------------------------------------------------------- 3. PRESENTACIONES
export const PasoPresentaciones = ({ cfg, form, setForm, editando }) => {
  const [otra, setOtra] = useState("");
  const nombres = form.niveles.map(n => n.nombre);
  const opciones = [...new Set([...cfg.niveles, ...nombres])];
  const fs = factoresDe(form.niveles);
  const base = form.niveles[0]?.nombre || "Unidad";

  const alternar = (nombre) => {
    const sel = nombres.includes(nombre) ? nombres.filter(x => x !== nombre) : [...nombres, nombre];
    if (!sel.length) return; // siempre debe quedar al menos una
    setForm(prev => recalcularNiveles({ ...prev, niveles: armarNiveles(sel, prev.niveles, cfg.comunes) }, editando));
  };
  const agregarOtra = () => {
    const n = otra.trim();
    if (n && !nombres.includes(n)) alternar(n);
    setOtra("");
  };

  return (
    <div className="datos-section">
      <section className="seccion">
        <h4>¿En qué presentaciones viene?</h4>
        <p className="seccion-sub">Marca todas las que existan. Si no estás seguro, déjalo así: después lo puedes editar.</p>
        <div className="cat-chips">
          {opciones.map(nombre => (
            <button type="button" key={nombre} className={`chip chip-check ${nombres.includes(nombre) ? "chip--activo" : ""}`} onClick={() => alternar(nombre)} aria-pressed={nombres.includes(nombre)}>
              {nombres.includes(nombre) && <FiCheck />} {nombre}
            </button>
          ))}
        </div>
        <div className="campo-con-boton">
          <input className="input" type="text" maxLength={16} placeholder="Otra presentación (ej. Display)" value={otra}
            onChange={(e) => setOtra(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); agregarOtra(); } }} />
          <button type="button" className="btn btn--fantasma btn--icono" onClick={agregarOtra} aria-label="Agregar presentación"><FiPlus /></button>
        </div>
        {cfg.ayudaNiveles && <p className="texto-ayuda">{cfg.ayudaNiveles}</p>}
      </section>

      {base !== "Unidad" && cfg.niveles.includes("Unidad") && (
        <section className="seccion seccion-pregunta">
          <h4>¿También vendes por unidad suelta?</h4>
          <p className="seccion-sub">Por ejemplo, un solo cigarro o una sola botella, fuera de {nombreUnidades(base)}.</p>
          <div className="form-row">
            <button type="button" className="btn btn--activo" onClick={() => alternar("Unidad")}>Sí, también suelta</button>
            <button type="button" className="btn btn--fantasma" disabled>No, solo {nombreUnidades(base)}</button>
          </div>
        </section>
      )}

      {form.niveles.length > 1 ? (
        <section className="seccion">
          <h4>¿Cuántos trae cada uno?</h4>
          {form.niveles.map((n, i) => i > 0 && (
            <div className="campo" key={n.nombre}>
              <label>1 {minus(n.nombre)} trae</label>
              <div className="campo-con-boton">
                <input className="input" type="number" inputMode="numeric" min="2" step="1" value={n.trae} required
                  onChange={(e) => cambiarNivel(setForm, editando, i, { trae: e.target.value })} />
                <span className="trae-unidad">{nombreUnidades(n.antes)}</span>
              </div>
              {i === 1 && n.antes === "Unidad" && (
                <div className="cat-chips">
                  {[...new Set(cfg.comunes)].sort((a, b) => a - b).map(c => (
                    <button type="button" key={c} className={`chip ${String(n.trae) === String(c) ? "chip--activo" : ""}`} onClick={() => cambiarNivel(setForm, editando, i, { trae: String(c) })}>{c}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="resumen-total">
            {form.niveles.map((n, i) => i > 0 && (
              <div key={n.nombre}>1 {minus(n.nombre)} = <b>{fs[i]}</b> {nombreUnidades(base)}</div>
            ))}
          </div>
        </section>
      ) : (
        <p className="seccion-sub">Solo se maneja por {minus(base)}. Si luego aparece otra presentación (caja, cartón…), la agregas al editar.</p>
      )}
    </div>
  );
};
PasoPresentaciones.propTypes = { cfg: PropTypes.object.isRequired, form: PropTypes.object.isRequired, setForm: PropTypes.func.isRequired, editando: PropTypes.bool };

// ---------------------------------------------------------------- 4. COMPRA
export const PasoCompra = ({ form, setForm, editando }) => {
  const [abierto, setAbierto] = useState(0);
  const fs = factoresDe(form.niveles);
  const base = form.niveles[0]?.nombre || "Unidad";
  const total = form.niveles.reduce((a, n, i) => a + (parseFloat(n.cant) || 0) * fs[i], 0);
  const costoBase = parseFloat(form.costoUnitario) || 0;

  return (
    <div className="datos-section">
      <section className="seccion">
        <div className="seccion-cab">
          <h4>{editando ? "Stock y costos" : "¿Cuánto compraste y a cuánto?"}</h4>
          <label className="interruptor">
            <input type="checkbox" checked={form.controlaStock} onChange={(e) => setForm(prev => ({ ...prev, controlaStock: e.target.checked }))} />
            <i /> <span>Controlar stock</span>
          </label>
        </div>
        <p className="seccion-sub">
          {form.controlaStock ? "Llena lo que compraste de cada presentación. Lo que no compraste déjalo vacío; el costo lo puedes completar después." : "No se llevará la cuenta de cuántos hay: siempre se podrá vender."}
        </p>
      </section>

      {form.niveles.map((n, i) => (
        <section className={`seccion acordeon ${abierto === i ? "abierto" : ""}`} key={n.nombre}>
          <button type="button" className="acordeon-cab" onClick={() => setAbierto(abierto === i ? -1 : i)} aria-expanded={abierto === i}>
            <span className="acordeon-titulo">
              <b>{nombreUnidades(n.nombre)}</b>
              {i > 0 && <small>1 = {fs[i]} {nombreUnidades(base)}</small>}
            </span>
            {abierto !== i && (
              <span className="acordeon-resumen">
                {[parseFloat(n.cant) > 0 && `${n.cant} compradas`, parseFloat(n.precio) > 0 && `vende Bs ${parseFloat(n.precio).toFixed(2)}`].filter(Boolean).join(" · ") || "Toca para llenar"}
              </span>
            )}
            <FiChevronDown className="acordeon-flecha" />
          </button>
          {abierto === i && <div className="acordeon-cuerpo">
          {form.niveles.length > 1 && i === 0 && <p className="seccion-sub">Solo las que tienes sueltas, sin contar las que vienen dentro de {form.niveles.slice(1).map(x => nombreUnidades(x.nombre)).join(" ni ")}.</p>}
          <div className="campos-col">
            {form.controlaStock && (
              <div className="campo">
                <label>{editando ? `¿Cuántas ${minus(nombreUnidades(n.nombre))} hay ahora?` : `¿Cuántas ${minus(nombreUnidades(n.nombre))} compraste?`}</label>
                <input className="input" type="number" inputMode="numeric" min="0" step="1" placeholder="0" value={n.cant}
                  onChange={(e) => { const v = e.target.value; const c = parseFloat(v) || 0; cambiarNivel(setForm, editando, i, n.total && c > 0 ? { cant: v, costo: String(Math.round(parseFloat(n.total) / c * 10000) / 10000) } : { cant: v }); }} />
              </div>
            )}
            <div className="campo">
              <label>¿A cuánto compraste cada {minus(n.nombre)}? (Bs)</label>
              <input className="input" type="number" inputMode="decimal" step="0.01" min="0"
                placeholder={costoBase > 0 ? (costoBase * fs[i]).toFixed(2) : "0.00"} value={n.costo}
                onChange={(e) => cambiarNivel(setForm, editando, i, { costo: e.target.value, total: "" })} />
            </div>
            {form.controlaStock && (
              <div className="campo">
                <label>O: total que pagaste por las {parseFloat(n.cant) > 0 ? n.cant : "…"} {minus(nombreUnidades(n.nombre))} (Bs)</label>
                <input className="input" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Total de la compra" disabled={!(parseFloat(n.cant) > 0)}
                  value={n.total ? n.total : ((parseFloat(n.cant) > 0 && parseFloat(n.costo) > 0) ? String(Math.round(parseFloat(n.cant) * parseFloat(n.costo) * 100) / 100) : "")}
                  onChange={(e) => { const v = e.target.value; const c = parseFloat(n.cant) || 0; cambiarNivel(setForm, editando, i, { total: v, costo: c > 0 && v !== "" ? String(Math.round(parseFloat(v) / c * 10000) / 10000) : "" }); }} />
                <p className="texto-ayuda">Llena el costo de cada uno <b>o</b> el total de la compra: el otro se calcula solo.</p>
              </div>
            )}
            <div className="campo">
              <label>¿A cuánto vas a vender cada {minus(n.nombre)}? (Bs)</label>
              <input className="input price-input-highlight" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Sin venta"
                value={n.precio} onChange={(e) => cambiarNivel(setForm, editando, i, { precio: e.target.value, precioEditado: true })} />
              {(() => { const c = (parseFloat(n.costo) || 0) > 0 ? parseFloat(n.costo) : costoBase * fs[i]; const v = parseFloat(n.precio) || 0; return v > 0 && c > 0 ? <p className="resumen-total">Ganas <b>Bs {(v - c).toFixed(2)}</b> por cada {minus(n.nombre)}</p> : null; })()}
            </div>
          </div>
          {i < form.niveles.length - 1 && (
            <button type="button" className="btn btn--fantasma acordeon-sig" onClick={() => setAbierto(i + 1)}>Siguiente: {minus(nombreUnidades(form.niveles[i + 1].nombre))}</button>
          )}
          </div>}
        </section>
      ))}

      <section className="seccion">
        {form.controlaStock && (
          <div className="resumen-total">
            <div>Tendrás en total: <b>{Math.round(total)}</b> {nombreUnidades(base)}</div>
            {form.niveles.length > 1 && form.niveles.some(n => parseFloat(n.cant) > 0) && (
              <div className="seccion-nota">{form.niveles.filter(n => parseFloat(n.cant) > 0).map(n => `${n.cant} ${minus(nombreUnidades(n.nombre))}`).join(" + ")} = {Math.round(total)} {minus(nombreUnidades(base))}</div>
            )}
          </div>
        )}
        <p className="resumen-total">Costo promedio por {minus(base)}: <b>Bs {form.costoUnitario}</b></p>
        {form.controlaStock && (
          <div className="campo">
            <label>Avisarme cuando queden</label>
            <div className="campo-con-boton">
              <input className="input" type="number" inputMode="numeric" min="0" value={form.stockMinimo} onChange={(e) => setForm(prev => ({ ...prev, stockMinimo: e.target.value }))} />
              {form.niveles.length > 1 ? (
                <select className="input unidad-select" value={form.niveles.some(n => n.nombre === form.avisoEn) ? form.avisoEn : base}
                  onChange={(e) => setForm(prev => ({ ...prev, avisoEn: e.target.value }))}>
                  {form.niveles.map(n => <option key={n.nombre} value={n.nombre}>{nombreUnidades(n.nombre)}</option>)}
                </select>
              ) : <span className="unidad-fija">{nombreUnidades(base)}</span>}
            </div>
            <p className="texto-ayuda">Elige en qué te conviene el aviso: por ejemplo, cajetillas en vez de cigarros sueltos.</p>
          </div>
        )}
      </section>
    </div>
  );
};
PasoCompra.propTypes = { form: PropTypes.object.isRequired, setForm: PropTypes.func.isRequired, editando: PropTypes.bool };

// ---------------------------------------------------------------- 5. PRECIOS
export const PasoPrecios = ({ form, setForm, editando, onEscanear, sinCodigo }) => {
  const fs = factoresDe(form.niveles);
  const costoBase = parseFloat(form.costoUnitario) || 0;

  return (
    <div className="datos-section">
      <section className="seccion">
        <h4>¿A cuánto vas a vender?</h4>
        <p className="seccion-sub">Los precios se sugieren con tu margen de ganancia. Cámbialos si quieres; lo que dejes vacío no se venderá por esa presentación.</p>
        <div className="campo">
          <label>Margen de ganancia (%)</label>
          <input className="input" type="number" inputMode="decimal" step="0.01" name="margen" value={form.margen}
            onChange={(e) => setForm(prev => recalcularNiveles({ ...prev, margen: e.target.value }, editando))} />
        </div>
      </section>

      <section className="seccion">
        <h4>Resumen: compras, vendes y ganas</h4>
        {form.niveles.map((n, i) => {
          const c = (parseFloat(n.costo) || 0) > 0 ? parseFloat(n.costo) : costoBase * fs[i];
          const v = parseFloat(n.precio) || 0;
          return (
            <div className="resumen-fila" key={n.nombre}>
              <b>{n.nombre}</b>
              <span>Compras a Bs {c > 0 ? c.toFixed(2) : "—"}</span>
              <span>Vendes a Bs {v > 0 ? v.toFixed(2) : "—"}</span>
              <span className="gana">{v > 0 && c > 0 ? `Ganas Bs ${(v - c).toFixed(2)}` : "—"}</span>
            </div>
          );
        })}
      </section>

      {form.niveles.map((n, i) => {
        const costoNivel = (parseFloat(n.costo) || 0) > 0 ? parseFloat(n.costo) : costoBase * fs[i];
        const precio = parseFloat(n.precio) || 0;
        const gana = precio - costoNivel;
        return (
          <section className="seccion" key={n.nombre}>
            <div className="seccion-cab">
              <h4>Por {minus(n.nombre)}</h4>
              {i > 0 && <span className="seccion-nota">= {fs[i]} {nombreUnidades(form.niveles[0].nombre)}</span>}
            </div>
            <div className="campo">
              <label>Precio de venta (Bs)</label>
              <input className="input price-input-highlight" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Sin venta"
                value={n.precio} onChange={(e) => cambiarNivel(setForm, editando, i, { precio: e.target.value, precioEditado: true })} />
            </div>
            {precio > 0 && costoNivel > 0 && (
              <p className="resumen-total">Cuesta Bs {costoNivel.toFixed(2)} · ganas <b>Bs {gana.toFixed(2)}</b> ({((gana / costoNivel) * 100).toFixed(0)} %)</p>
            )}
            {i > 0 && !sinCodigo && (
              <div className="campo">
                <label>Código de barras del {minus(n.nombre)} <small>(opcional)</small></label>
                <div className="campo-con-boton">
                  <input className="input" type="text" placeholder="Escanea o escribe el código" value={n.codigo}
                    onChange={(e) => cambiarNivel(setForm, editando, i, { codigo: e.target.value })}
                    onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
                  <button type="button" className="btn btn--activo btn--icono" onClick={() => onEscanear(i)} aria-label={`Escanear código del ${minus(n.nombre)}`}><MdQrCodeScanner size={22} /></button>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
PasoPrecios.propTypes = { form: PropTypes.object.isRequired, setForm: PropTypes.func.isRequired, editando: PropTypes.bool, onEscanear: PropTypes.func.isRequired, sinCodigo: PropTypes.bool };

