import React, { useState } from "react";
import PropTypes from "prop-types";
import { createPortal } from "react-dom";
import { FiPlus, FiCheck, FiChevronRight } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { armarNiveles, factoresDe, recalcularNiveles, nombreUnidades, esNivelPropio, NIVELES_ORDEN } from "./productos";

// Los tres pasos del formulario que manejan cómo viene, cuánto se compró y a cuánto se vende cada presentación.
// Todos escriben en form.niveles: [{ nombre, trae, cant, costo, precio, codigo }] ordenado de menor a mayor.

const cambiarNivel = (setForm, editando, i, campos) =>
  setForm(prev => recalcularNiveles({ ...prev, niveles: prev.niveles.map((n, j) => (j === i ? { ...n, ...campos } : n)) }, editando));

const minus = (t = "") => t.toLowerCase();

// ---------------------------------------------------------------- 3. PRESENTACIONES
export const PasoPresentaciones = ({ cfg, form, setForm, editando }) => {
  const [otra, setOtra] = useState("");
  const [verOtra, setVerOtra] = useState(false);
  const nombres = form.niveles.map(n => n.nombre);
  const opciones = [...new Set([...cfg.niveles, ...nombres])];
  const fs = factoresDe(form.niveles);
  const base = form.niveles[0]?.nombre || "Unidad";

  const alternar = (nombre) => {
    const sel = nombres.includes(nombre) ? nombres.filter(x => x !== nombre) : [...nombres, nombre];
    if (!sel.length) return; // siempre debe quedar al menos una
    setForm(prev => recalcularNiveles({ ...prev, niveles: armarNiveles(sel, prev.niveles, cfg.comunes) }, editando));
  };
  // Mueve una presentación propia (ej. "Bolsa") un lugar: dir = +1 más grande, -1 más chica
  const mover = (i, dir) => {
    const lista = form.niveles.map(n => ({ ...n, rank: NIVELES_ORDEN.includes(n.nombre) ? NIVELES_ORDEN.indexOf(n.nombre) : (n.rank ?? 99) }));
    const j = i + dir;
    if (j < 1 || j >= lista.length) return;
    const vecino = lista[j].rank;
    const mas = lista[j + dir]?.rank;
    const nuevo = mas === undefined ? vecino + dir : (vecino + mas) / 2;
    lista[i] = { ...lista[i], rank: nuevo };
    setForm(prev => recalcularNiveles({ ...prev, niveles: armarNiveles(lista.map(n => n.nombre), lista, cfg.comunes) }, editando));
  };
  const agregarOtra = () => {
    const n = otra.trim();
    if (n && !nombres.includes(n)) alternar(n);
    setOtra("");
    setVerOtra(false);
  };

  return (
    <div className="datos-section">
      <section className="seccion">
        <h4>¿Cómo viene?</h4>
        <p className="seccion-sub">Marca todas las que apliquen</p>
        <div className="cat-chips">
          {opciones.map(nombre => (
            <button type="button" key={nombre} className={`chip chip-check ${nombres.includes(nombre) ? "chip--activo" : ""}`} onClick={() => alternar(nombre)} aria-pressed={nombres.includes(nombre)}>
              {nombres.includes(nombre) && <FiCheck />} {nombre}
            </button>
          ))}
          <button type="button" className={`chip chip-check ${verOtra ? "chip--activo" : ""}`} onClick={() => setVerOtra(v => !v)}><FiPlus /> Otra</button>
        </div>
        {verOtra && (
          <div className="campo-con-boton">
            <input className="input" type="text" maxLength={16} placeholder="Ej. Display" value={otra} autoFocus
              onChange={(e) => setOtra(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); agregarOtra(); } }} />
            <button type="button" className="btn btn--activo btn--icono" onClick={agregarOtra} aria-label="Agregar presentación"><FiCheck /></button>
          </div>
        )}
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

      {form.niveles.length > 1 && (
        <section className="seccion">
          <h4>¿Cuántos trae cada uno?</h4>
          <div className="trae-grid">
          {form.niveles.map((n, i) => ({ n, i })).filter(x => x.i > 0).reverse().map(({ n, i }) => (
            <div className="trae-fila" key={n.nombre}>
              <span className="trae-que"><em>1</em> <b>{minus(n.nombre)}</b> <span>trae…</span></span>
              {esNivelPropio(n.nombre) && (
                <span className="trae-mover" aria-label={`Lugar de ${n.nombre}`}>
                  <button type="button" disabled={i >= form.niveles.length - 1} onClick={() => mover(i, 1)}>▲ Más grande</button>
                  <button type="button" disabled={i <= 1} onClick={() => mover(i, -1)}>▼ Más chica</button>
                </span>
              )}
              <div className="trae-stepper">
                <button type="button" aria-label="Menos" onClick={() => cambiarNivel(setForm, editando, i, { trae: String(Math.max(2, (parseInt(n.trae) || 2) - 1)) })}>−</button>
                <input type="number" inputMode="numeric" min="2" step="1" value={n.trae} required aria-label={`Cuántos ${minus(nombreUnidades(n.antes))} trae un ${minus(n.nombre)}`}
                  onChange={(e) => cambiarNivel(setForm, editando, i, { trae: e.target.value })} />
                <button type="button" aria-label="Más" onClick={() => cambiarNivel(setForm, editando, i, { trae: String((parseInt(n.trae) || 1) + 1) })}>+</button>
              </div>
              <span className="trae-unidad">{nombreUnidades(n.antes)}</span>
            </div>
          ))}
          </div>
          <div className="trae-cadena">
            {form.niveles.map((n, i) => ({ n, i })).filter(x => x.i > 0).reverse().map(({ n }) => (
              <div className="frase-fila" key={n.nombre}><FiCheck /><span>Cada <b>{minus(n.nombre)}</b> trae <b>{n.trae || "?"}</b> {minus(nombreUnidades(n.antes))}</span></div>
            ))}
            {form.niveles.length > 2 && (
              <div className="frase-fila frase-total"><FiCheck /><span>Entonces un <b>{minus(form.niveles[form.niveles.length - 1].nombre)}</b> trae <b>{fs[fs.length - 1]}</b> {minus(nombreUnidades(base))}</span></div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
PasoPresentaciones.propTypes = { cfg: PropTypes.object.isRequired, form: PropTypes.object.isRequired, setForm: PropTypes.func.isRequired, editando: PropTypes.bool };

// ---------------------------------------------------------------- 4. COMPRA
// Una tarjeta por presentación; al tocarla se abre una hoja con solo tres datos: cuántas, a cuánto compré, a cuánto vendo.
export const PasoCompra = ({ form, setForm, editando }) => {
  const [abierto, setAbierto] = useState(-1);
  const [modoTotal, setModoTotal] = useState(false);
  const fs = factoresDe(form.niveles);
  const base = form.niveles[0]?.nombre || "Unidad";
  const total = form.niveles.reduce((a, n, i) => a + (parseFloat(n.cant) || 0) * fs[i], 0);
  const costoBase = parseFloat(form.costoUnitario) || 0;
  const costoDe = (n, i) => ((parseFloat(n.costo) || 0) > 0 ? parseFloat(n.costo) : costoBase * fs[i]);
  const listo = (n, i) => (n.noVende || (parseFloat(n.precio) || 0) > 0) && (costoDe(n, i) > 0 || (parseFloat(n.precio) || 0) > 0);
  const faltan = form.niveles.filter((n, i) => !listo(n, i)).length;

  const n = abierto >= 0 ? form.niveles[abierto] : null;
  const cerrar = () => { setAbierto(-1); setModoTotal(false); };
  const pone = (campos) => cambiarNivel(setForm, editando, abierto, campos);
  const cambiaCant = (v) => { const c = parseFloat(v) || 0; const x = form.niveles[abierto]; pone(x.total && c > 0 ? { cant: v, costo: String(Math.round(parseFloat(x.total) / c * 10000) / 10000) } : { cant: v }); };

  return (
    <div className="datos-section">
      <div className="paso-titulo">
        <h4>Compra y precios</h4>
        <label className="interruptor">
          <input type="checkbox" checked={form.controlaStock} onChange={(e) => setForm(prev => ({ ...prev, controlaStock: e.target.checked }))} />
          <i /> <span>Controlar stock</span>
        </label>
      </div>
      <p className="seccion-sub">Toca cada presentación para llenarla.</p>

      <div className="pres-lista">
        {form.niveles.map((x, i) => {
          const ok = listo(x, i);
          const precio = parseFloat(x.precio) || 0;
          return (
            <button type="button" key={x.nombre} className={`pres-card ${ok ? "pres-ok" : ""}`} onClick={() => setAbierto(i)}>
              <span className="pres-estado">{ok ? <FiCheck /> : i + 1}</span>
              <span className="pres-texto">
                <span className="pres-cab">
                  <b>{nombreUnidades(x.nombre)}</b>
                  {form.controlaStock && parseFloat(x.cant) > 0 && <em>{x.cant} compradas</em>}
                </span>
                {ok || costoDe(x, i) > 0 || precio > 0 ? (
                  <span className="pres-cajas">
                    <span className="caja caja-compra"><small>Compra</small><b>{costoDe(x, i) > 0 ? `Bs ${costoDe(x, i).toFixed(2)}` : "—"}</b></span>
                    {x.noVende
                      ? <span className="caja caja-no"><small>Venta</small><b>No se vende</b></span>
                      : <>
                          <span className="caja caja-vende"><small>Vende</small><b>{precio > 0 ? `Bs ${precio.toFixed(2)}` : "—"}</b></span>
                          <span className={`caja caja-gana ${precio - costoDe(x, i) < 0 ? "perdida" : ""}`}><small>{precio - costoDe(x, i) < 0 ? "Pierdes" : "Ganas"}</small><b>{precio > 0 && costoDe(x, i) > 0 ? `Bs ${Math.abs(precio - costoDe(x, i)).toFixed(2)}` : "—"}</b></span>
                        </>}
                  </span>
                ) : (
                  <small>{i > 0 ? `Toca para llenar` : "Toca para llenar"}</small>
                )}
              </span>
              <FiChevronRight className="pres-flecha" />
            </button>
          );
        })}
      </div>

      <div className="resumen-cajas">
        {form.controlaStock && <div className="rc rc-total"><small>Tendrás</small><b>{Math.round(total)}</b><span>{minus(nombreUnidades(base))}</span></div>}
        {costoBase > 0 && <div className="rc rc-costo"><small>Costo por {minus(base)}</small><b>Bs {form.costoUnitario}</b></div>}
      </div>

      {form.controlaStock && (() => {
        const sel = form.niveles.find(x => x.nombre === form.avisoEn) ? form.avisoEn : base;
        const j = form.niveles.findIndex(x => x.nombre === sel);
        const cant = parseFloat(form.stockMinimo) || 0;
        const poner = (v) => setForm(prev => ({ ...prev, stockMinimo: String(Math.max(0, v)) }));
        return (
          <div className="bloque bloque-aviso">
            <span className="bloque-tit">🔔 Avisarme cuando queden</span>
            <div className="cant-stepper">
              <button type="button" aria-label="Menos" onClick={() => poner(cant - 1)}>−</button>
              <input type="number" inputMode="numeric" min="0" value={form.stockMinimo} onChange={(e) => setForm(prev => ({ ...prev, stockMinimo: e.target.value }))} aria-label="Cantidad para avisar" />
              <button type="button" aria-label="Más" onClick={() => poner(cant + 1)}>+</button>
            </div>
            {form.niveles.length > 1 && (
              <div className="cat-chips">
                {form.niveles.map(x => (
                  <button type="button" key={x.nombre} className={`chip ${x.nombre === sel ? "chip--activo" : ""}`} onClick={() => setForm(prev => ({ ...prev, avisoEn: x.nombre, stockMinimo: x.nombre === base ? "5" : "1" }))}>{nombreUnidades(x.nombre)}</button>
                ))}
              </div>
            )}
            {cant > 0 && <span className="pista">Avisará cuando queden {Math.round(cant * fs[j])} {minus(nombreUnidades(base))} o menos</span>}
            {cant * fs[j] >= total && total > 0 && <span className="pista pista-alerta">Ojo: ahora tienes {Math.round(total)} {minus(nombreUnidades(base))}, el aviso ya saltaría desde el inicio.</span>}
          </div>
        );
      })()}
      {faltan > 0 && <p className="seccion-nota">Faltan datos en {faltan} {faltan === 1 ? "presentación" : "presentaciones"}. Puedes completarlos después.</p>}

      {n && createPortal(
        <div className="cat-fondo" onClick={cerrar}>
          <div className="cat-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={n.nombre}>
            <div className="pres-modal-cab">
              <h3>{nombreUnidades(n.nombre)}</h3>
              {abierto > 0 && <span className="seccion-nota">1 = {fs[abierto]} {minus(nombreUnidades(base))}</span>}
            </div>

            {form.controlaStock && (
              <div className="bloque">
                <span className="bloque-tit">{editando ? "Cantidad que hay" : "Cantidad comprada"}</span>
                <div className="cant-stepper">
                  <button type="button" aria-label="Menos" onClick={() => cambiaCant(String(Math.max(0, (parseInt(n.cant) || 0) - 1)))}>−</button>
                  <input type="number" inputMode="numeric" min="0" step="1" placeholder="0" value={n.cant} onChange={(e) => cambiaCant(e.target.value)} autoFocus aria-label="Cantidad" />
                  <button type="button" aria-label="Más" onClick={() => cambiaCant(String((parseInt(n.cant) || 0) + 1))}>+</button>
                </div>
              </div>
            )}

            <div className="bloque">
              <span className="bloque-tit">Lo que pagaste</span>
              {form.controlaStock && (
                <div className="seg" role="tablist">
                  <button type="button" className={!modoTotal ? "activo" : ""} onClick={() => setModoTotal(false)}>Cada {minus(n.nombre)}</button>
                  <button type="button" className={modoTotal ? "activo" : ""} onClick={() => setModoTotal(true)}>Total</button>
                </div>
              )}
              {modoTotal && form.controlaStock ? (
                <>
                  <div className="con-bs">
                    <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" aria-label="Total pagado"
                      value={n.total ? n.total : ((parseFloat(n.cant) > 0 && parseFloat(n.costo) > 0) ? String(Math.round(parseFloat(n.cant) * parseFloat(n.costo) * 100) / 100) : "")}
                      onChange={(e) => { const v = e.target.value; const c = parseFloat(n.cant) || 0; pone({ total: v, costo: c > 0 && v !== "" ? String(Math.round(parseFloat(v) / c * 10000) / 10000) : "" }); }} />
                  </div>
                  {parseFloat(n.cant) > 0 && parseFloat(n.costo) > 0 && <span className="pista">Cada {minus(n.nombre)}: <b>Bs {parseFloat(n.costo).toFixed(2)}</b></span>}
                </>
              ) : (
                <div className="con-bs">
                  <input type="number" inputMode="decimal" step="0.01" min="0" aria-label={`Costo de cada ${minus(n.nombre)}`}
                    placeholder={costoBase > 0 ? (costoBase * fs[abierto]).toFixed(2) : "0.00"} value={n.costo}
                    onChange={(e) => pone({ costo: e.target.value, total: "" })} />
                </div>
              )}
            </div>

            <div className={`bloque bloque-venta ${n.noVende ? "apagado" : ""}`}>
              <div className="bloque-cab">
                <span className="bloque-tit">Precio de venta</span>
                <label className="interruptor">
                  <input type="checkbox" checked={!n.noVende} onChange={(e) => pone(e.target.checked ? { noVende: false, precioEditado: false } : { noVende: true, precio: "", precioEditado: true })} />
                  <i /> <span>{n.noVende ? "No se vende" : "Se vende"}</span>
                </label>
              </div>
              {!n.noVende && (
                <>
                  <div className="con-bs">
                    <input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" aria-label={`Precio de venta de cada ${minus(n.nombre)}`}
                      value={n.precio} onChange={(e) => pone({ precio: e.target.value, precioEditado: true })} />
                  </div>
                  {(() => { const c = costoDe(n, abierto); const v = parseFloat(n.precio) || 0; return v > 0 && c > 0 ? <span className={`ganancia ${v - c < 0 ? "perdida" : ""}`}>{v - c < 0 ? "Pierdes" : "Ganas"} Bs {Math.abs(v - c).toFixed(2)}</span> : null; })()}
                </>
              )}
            </div>

            <div className="pres-modal-botones">
              {abierto < form.niveles.length - 1
                ? <><button type="button" className="btn btn--fantasma" onClick={cerrar}>Listo</button>
                    <button type="button" className="btn btn--primario" onClick={() => { setModoTotal(false); setAbierto(abierto + 1); }}>Siguiente <FiChevronRight /></button></>
                : <button type="button" className="btn btn--primario btn--bloque" onClick={cerrar}><FiCheck /> Listo</button>}
            </div>
          </div>
        </div>,
        document.body
      )}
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
                value={n.precio} onChange={(e) => cambiarNivel(setForm, editando, i, { precio: e.target.value, precioEditado: true, noVende: false })} />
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

