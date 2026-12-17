import React, { useState, useEffect, useMemo, lazy, Suspense } from "react";
import PropTypes from "prop-types";
import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc, increment, Timestamp } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import toast from "react-hot-toast";
import { FiShoppingBag, FiChevronLeft, FiPlus, FiX, FiCheck, FiTrash2, FiEdit2, FiPhone, FiMapPin, FiSearch, FiTruck, FiNavigation } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { db } from "../../../firebase";
import PantallaCarga from "../../utils/PantallaCarga";
import { confirmar } from "../../utils/Confirmar";
import { useRefrescar } from "../../utils/useRefrescar";
import EscanerCodigo from "../../utils/EscanerCodigo";
import SelectorFecha from "../../utils/SelectorFecha";
import MapaUbicacion from "../../utils/MapaUbicacion";
import { leerCoordenadas, urlIr } from "../../utils/ubicacion";
import { hoyStr, fechaCorta } from "../../utils/fechas";
import { presentacionesDe, coincideBusqueda, llevaStock } from "../../utils/productos";
import "./Gastos.css";

// El formulario de producto nuevo es el mismo de Productos (se carga solo cuando hace falta)
const Inventario = lazy(() => import("./Inventario"));

const NINGUNO = "__ninguno";
const num = (n) => Number(n) || 0;
const bs = (n) => `Bs ${num(n).toFixed(2)}`;
const bsCorto = (n) => `Bs ${Number(num(n).toFixed(2))}`;
const uid = () => Math.random().toString(36).slice(2, 10);
// Hoy se guarda con la hora real; otro día, al mediodía.
const aISO = (f) => (f === hoyStr() ? new Date().toISOString() : new Date(`${f}T12:00:00`).toISOString());
const nombreProd = (p) => [p.marca, p.nombre, p.tamano].filter(Boolean).join(" ");
const claveMes = (iso) => String(iso).slice(0, 7);

const totalDe = (c) => (c.items || []).reduce((a, i) => a + num(i.cantidad) * num(i.precio), 0);
const resumenCompra = (c) => {
  const total = totalDe(c);
  const pagado = (c.pagos || []).reduce((a, p) => a + num(p.monto), 0);
  const falta = Math.max(0, total - pagado);
  const estado = total > 0 && pagado >= total ? "pagado" : pagado > 0 ? "parcial" : "pendiente";
  return { total, pagado, falta, estado };
};
const etiquetaCompra = (r) => (r.estado === "pagado" ? "Pagada" : r.estado === "parcial" ? `Falta ${bsCorto(r.falta)}` : "Por pagar");

// Último precio de cada proveedor para un producto (compras y cotizaciones), por presentación; el más barato primero.
const preciosDe = (productoId, compras, cotizaciones) => {
  const todas = [];
  compras.forEach(c => (c.items || []).forEach(l => {
    if (l.productoId === productoId) todas.push({ clave: `c${c.id}${l.id}`, provId: c.proveedorId, proveedor: c.proveedorNombre, precio: num(l.precio), factor: num(l.factor) || 1, presentacion: l.presentacion, fecha: c.fecha, origen: "Compra" });
  }));
  cotizaciones.forEach(q => { if (q.productoId === productoId) todas.push({ clave: `q${q.id}`, cotId: q.id, provId: q.proveedorId, proveedor: q.proveedorNombre, precio: num(q.precio), factor: num(q.factor) || 1, presentacion: q.presentacion, fecha: q.fecha, origen: "Cotización", nota: q.nota }); });
  const ult = {};
  todas.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(f => { ult[`${f.provId || f.proveedor}|${f.presentacion}`] = f; });
  return Object.values(ult).map(f => ({ ...f, unidad: f.precio / f.factor })).sort((a, b) => a.unidad - b.unidad);
};

// Lo que te vende un proveedor: su último precio por producto y presentación.
const catalogoDe = (provId, compras, cotizaciones) => {
  const todas = [];
  compras.filter(c => c.proveedorId === provId).forEach(c => (c.items || []).forEach(l => todas.push({ id: l.productoId || l.nombre, nombre: l.nombre, presentacion: l.presentacion, factor: num(l.factor) || 1, precio: num(l.precio), fecha: c.fecha })));
  cotizaciones.filter(q => q.proveedorId === provId).forEach(q => todas.push({ id: q.productoId, nombre: q.productoNombre, presentacion: q.presentacion, factor: num(q.factor) || 1, precio: num(q.precio), fecha: q.fecha }));
  const ult = {};
  todas.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).forEach(f => { ult[`${f.id}|${f.presentacion}`] = f; });
  return Object.values(ult).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
};

const CampoMonto = ({ valor, onCambio, placeholder, autoFocus }) => (
  <div className="con-bs"><input type="number" inputMode="decimal" step="0.01" min="0" placeholder={placeholder || "0.00"} value={valor} onChange={(e) => onCambio(e.target.value)} autoFocus={autoFocus} aria-label="Monto" /></div>
);
CampoMonto.propTypes = { valor: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), onCambio: PropTypes.func.isRequired, placeholder: PropTypes.string, autoFocus: PropTypes.bool };

// Busca un producto del inventario por código de barras (de la unidad o de la caja).
const buscarPorCodigo = (inventario, codigo) => {
  for (const p of inventario) {
    if (p.codigoBarras === codigo) return { p, pres: presentacionesDe(p)[0] };
    const pr = presentacionesDe(p).find(x => x.codigo && x.codigo === codigo);
    if (pr) return { p, pres: pr };
  }
  return null;
};

const Compras = ({ onVolver }) => {
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [proveedores, setProveedores] = useState([]);
  const [compras, setCompras] = useState([]);
  const [cotizaciones, setCotizaciones] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [pestana, setPestana] = useState("compras");
  const [nueva, setNueva] = useState(false);
  const [abierta, setAbierta] = useState(null);     // id de la compra abierta
  const [provForm, setProvForm] = useState(null);   // null | {} | proveedor a editar
  const [provAbierto, setProvAbierto] = useState(null);
  const usuario = getAuth().currentUser;
  const quien = () => usuario?.displayName || usuario?.email || "Usuario";

  const cargar = async () => {
    const sinPermiso = [];
    const leer = async (nombre) => {
      try {
        const snap = await getDocs(collection(db, nombre));
        return snap.docs.map(x => ({ id: x.id, ...x.data() }));
      } catch (e) {
        if (e?.code === "permission-denied") sinPermiso.push(nombre); else console.error(nombre, e);
        return [];
      }
    };
    const [a, b, c, d] = await Promise.all(["proveedores", "compras_proveedor", "cotizaciones", "inventario"].map(leer));
    setProveedores(a.sort((x, y) => String(x.nombre).localeCompare(String(y.nombre))));
    setCompras(b.sort((x, y) => String(y.fecha).localeCompare(String(x.fecha))));
    setCotizaciones(c);
    setInventario(d);
    if (sinPermiso.length) toast.error(`Firebase no deja leer: ${sinPermiso.join(", ")}. Hay que habilitarlo en las reglas.`, { id: "reglas-compras", duration: 8000 });
    setCargando(false);
  };
  useEffect(() => { cargar(); }, []);
  useRefrescar(cargar);

  const ejecutar = async (fn, ok) => {
    setProcesando(true);
    try { await fn(); if (ok) toast.success(ok); await cargar(); return true; }
    catch (e) {
      toast.error(e?.code === "permission-denied" ? "Firebase no deja guardar aquí todavía. Hay que habilitar las reglas de compras." : "No se pudo guardar. Intenta de nuevo.");
      return false;
    }
    finally { setProcesando(false); }
  };

  const movimiento = async (concepto, monto, fechaISO) => {
    const r = await addDoc(collection(db, "movimientos_financieros"), { tipo: "Egreso - Compra de mercadería", concepto, totalPagado: monto, fecha: fechaISO, registradoPor: quien() });
    return r.id;
  };
  const quitarMov = async (movId) => { if (movId) { try { await deleteDoc(doc(db, "movimientos_financieros", movId)); } catch { /* ya no existe */ } } };

  // ----- resúmenes -----
  const deudaPorProv = useMemo(() => {
    const m = {};
    compras.forEach(c => { m[c.proveedorId] = (m[c.proveedorId] || 0) + resumenCompra(c).falta; });
    return m;
  }, [compras]);
  const deudaTotal = Object.values(deudaPorProv).reduce((a, n) => a + n, 0);
  const mesActual = hoyStr().slice(0, 7);
  const compradoMes = compras.filter(c => claveMes(c.fecha) === mesActual).reduce((a, c) => a + totalDe(c), 0);

  // ----- acciones: proveedores -----
  const guardarProveedor = (datos, id) => ejecutar(async () => {
    if (id) await updateDoc(doc(db, "proveedores", id), datos);
    else await addDoc(collection(db, "proveedores"), { ...datos, creado: new Date().toISOString() });
  }, id ? "Proveedor actualizado" : "Proveedor guardado");
  const eliminarProveedor = async (p) => {
    if (!(await confirmar({ titulo: "¿Eliminar este proveedor?", mensaje: `${p.nombre}. Sus compras anteriores se conservan.`, textoOk: "Sí, eliminar", peligro: true }))) return;
    setProvAbierto(null);
    ejecutar(() => deleteDoc(doc(db, "proveedores", p.id)), "Proveedor eliminado");
  };

  // ----- acciones: compras -----
  const guardarCompra = ({ proveedor, fecha, lineas, pagarYa, sumarStock }) => ejecutar(async () => {
    const iso = aISO(fecha);
    const total = lineas.reduce((a, l) => a + l.cantidad * l.precio, 0);
    const pagos = [];
    if (pagarYa) {
      const movId = await movimiento(`Compra a ${proveedor.nombre}`, total, iso);
      pagos.push({ id: uid(), monto: total, fecha: iso, movId });
    }
    for (const l of lineas) {
      const p = inventario.find(x => x.id === l.productoId);
      if (!p || l.yaEnStock) continue;
      const pres = presentacionesDe(p);
      const antes = num(pres.find(x => x.nombre === l.presentacion)?.costo);
      const cambios = {
        actualizado: Timestamp.now(),
        presentaciones: pres.map(x => (x.nombre === l.presentacion ? { ...x, costo: l.precio } : x))
      };
      // Si pagaste más que la vez anterior, el producto queda marcado para revisar su precio de venta
      if (antes > 0 && l.precio > antes + 0.004) cambios.costoSubio = { antes, ahora: l.precio, presentacion: l.presentacion, fecha: iso };
      const unidades = Math.round(l.cantidad * l.factor);
      if (sumarStock && llevaStock(p) && unidades > 0) {
        const costoUnidad = l.precio / l.factor;
        const hay = Math.max(0, num(p.stockUnidades));
        const viejo = num(p.costoUnitario);
        cambios.stockUnidades = increment(unidades);
        cambios.costoUnitario = Number((((hay * viejo) + (unidades * costoUnidad)) / (hay + unidades)).toFixed(2));
      }
      await updateDoc(doc(db, "inventario", p.id), cambios);
    }
    await addDoc(collection(db, "compras_proveedor"), {
      proveedorId: proveedor.id || null, proveedorNombre: proveedor.nombre, fecha: iso, items: lineas, pagos,
      sumoStock: Boolean(sumarStock), creado: new Date().toISOString(), registradoPor: quien()
    });
    setNueva(false);
  }, "Compra guardada");

  const agregarPago = (c, monto, fecha) => ejecutar(async () => {
    const iso = aISO(fecha);
    const movId = await movimiento(`Pago a ${c.proveedorNombre}`, monto, iso);
    await updateDoc(doc(db, "compras_proveedor", c.id), { pagos: [...(c.pagos || []), { id: uid(), monto, fecha: iso, movId }] });
  }, "Pago registrado");
  const quitarPago = async (c, p) => {
    if (!(await confirmar({ titulo: "¿Quitar este pago?", mensaje: `${bs(p.monto)} · ${fechaCorta(p.fecha)}`, textoOk: "Sí, quitar", peligro: true }))) return;
    ejecutar(async () => { await quitarMov(p.movId); await updateDoc(doc(db, "compras_proveedor", c.id), { pagos: c.pagos.filter(x => x.id !== p.id) }); }, "Pago quitado");
  };
  const eliminarCompra = async (c) => {
    if (!(await confirmar({ titulo: "¿Eliminar esta compra?", mensaje: `${c.proveedorNombre} · ${bs(totalDe(c))}. No cambia el stock ya sumado.`, textoOk: "Sí, eliminar", peligro: true }))) return;
    setAbierta(null);
    ejecutar(async () => { for (const p of c.pagos || []) await quitarMov(p.movId); await deleteDoc(doc(db, "compras_proveedor", c.id)); }, "Compra eliminada");
  };

  // ----- acciones: cotizaciones -----
  const guardarCotizacion = (datos) => ejecutar(() => addDoc(collection(db, "cotizaciones"), { ...datos, fecha: new Date().toISOString() }), "Cotización guardada");
  const quitarCotizacion = async (q) => {
    if (!(await confirmar({ titulo: "¿Eliminar esta cotización?", mensaje: `${q.proveedorNombre} · ${bsCorto(q.precio)}`, textoOk: "Sí, eliminar", peligro: true }))) return;
    ejecutar(() => deleteDoc(doc(db, "cotizaciones", q.id)), "Cotización eliminada");
  };

  if (cargando) return <PantallaCarga enLinea />;

  const compraAbierta = compras.find(c => c.id === abierta);
  const provSel = proveedores.find(p => p.id === provAbierto);
  const PESTANAS = [["compras", "Compras"], ["proveedores", "Proveedores"], ["comparar", "Comparar"]];

  return (
    <div className="gs gs--meses">
      <div className="gs-hero">
        <button type="button" className="gs-hero-volver" onClick={onVolver}><FiChevronLeft /> Gastos</button>
        <div className="gs-hero-tit">
          <span className="gs-hero-ico"><FiShoppingBag /></span>
          <div><h3>Compras</h3><p>Mercadería a tus proveedores</p></div>
        </div>
        <div className="gs-hero-tiles">
          <div><small>Por pagar</small><b>{bsCorto(deudaTotal)}</b></div>
          <div><small>Este mes</small><b>{bsCorto(compradoMes)}</b></div>
          <div><small>Proveedores</small><b>{proveedores.length}</b></div>
        </div>
      </div>

      <div className="gs-pestanas" role="tablist">
        {PESTANAS.map(([id, nombre]) => (
          <button type="button" key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? "activa" : ""} onClick={() => setPestana(id)}>{nombre}</button>
        ))}
      </div>

      {pestana === "compras" && (
        compras.length === 0 ? (
          <button type="button" className="gs-vacio-grande" onClick={() => setNueva(true)}>
            <span className="gs-vacio-icono"><FiPlus size={72} /></span>
            <b>Toca para registrar una compra</b>
            <small>Lo que compras a tus proveedores o a quien te venda</small>
          </button>
        ) : (
          <div className="cp-lista">
            {compras.map(c => {
              const r = resumenCompra(c);
              return (
                <button type="button" key={c.id} className={`cp-card ${r.estado}`} onClick={() => setAbierta(c.id)}>
                  <span className="cp-ico"><FiTruck /></span>
                  <span className="cp-info"><b>{c.proveedorNombre}</b><small>{fechaCorta(c.fecha)} · {(c.items || []).length} {(c.items || []).length === 1 ? "producto" : "productos"}</small></span>
                  <span className="cp-monto"><b>{bsCorto(r.total)}</b><em>{r.estado === "pagado" && <FiCheck />}{etiquetaCompra(r)}</em></span>
                </button>
              );
            })}
          </div>
        )
      )}

      {pestana === "proveedores" && (
        proveedores.length === 0 ? (
          <button type="button" className="gs-vacio-grande" onClick={() => setProvForm({})}>
            <span className="gs-vacio-icono"><FiPlus size={72} /></span>
            <b>Toca para agregar un proveedor</b>
            <small>Nombre, teléfono y ubicación</small>
          </button>
        ) : (
          <div className="cp-lista">
            {proveedores.map(p => (
              <button type="button" key={p.id} className="cp-card" onClick={() => setProvAbierto(p.id)}>
                <span className="cp-ico"><FiTruck /></span>
                <span className="cp-info"><b>{p.nombre}</b><small>{[p.ubicacion, p.telefono].filter(Boolean).join(" · ") || "Sin datos de contacto"}</small></span>
                {deudaPorProv[p.id] > 0 && <span className="cp-monto"><em className="deuda">Debes {bsCorto(deudaPorProv[p.id])}</em></span>}
              </button>
            ))}
          </div>
        )
      )}

      {pestana === "comparar" && (
        <Comparar proveedores={proveedores} compras={compras} cotizaciones={cotizaciones} inventario={inventario} procesando={procesando} onGuardarCotizacion={guardarCotizacion} onQuitarCotizacion={quitarCotizacion} />
      )}

      {((pestana === "compras" && compras.length > 0) || (pestana === "proveedores" && proveedores.length > 0)) && (
        <button type="button" className="gs-fab" aria-label={pestana === "compras" ? "Nueva compra" : "Nuevo proveedor"}
          onClick={() => (pestana === "compras" ? setNueva(true) : setProvForm({}))}><FiPlus size={28} /></button>
      )}

      {nueva && <FormCompra onProductoNuevo={(p) => setInventario(prev => [...prev, p])} proveedores={proveedores} inventario={inventario} compras={compras} cotizaciones={cotizaciones} procesando={procesando} onNuevoProveedor={() => setProvForm({})} onGuardar={guardarCompra} onCerrar={() => setNueva(false)} />}
      {compraAbierta && <HojaCompra c={compraAbierta} procesando={procesando} onPagar={agregarPago} onQuitarPago={quitarPago} onEliminar={eliminarCompra} onCerrar={() => setAbierta(null)} />}
      {provForm && <FormProveedor inicial={provForm.id ? provForm : null} onGuardar={(d) => guardarProveedor(d, provForm.id)} onCerrar={() => setProvForm(null)} />}
      {provSel && (
        <HojaProveedor p={provSel} deuda={deudaPorProv[provSel.id] || 0} compras={compras.filter(c => c.proveedorId === provSel.id).slice(0, 5)} catalogo={catalogoDe(provSel.id, compras, cotizaciones)}
          onEditar={() => { setProvAbierto(null); setProvForm(provSel); }} onEliminar={() => eliminarProveedor(provSel)} onCerrar={() => setProvAbierto(null)} />
      )}
    </div>
  );
};
Compras.propTypes = { onVolver: PropTypes.func.isRequired };

// ---------- Proveedor: alta / edición ----------
const FormProveedor = ({ inicial, onGuardar, onCerrar }) => {
  const [nombre, setNombre] = useState(inicial?.nombre || "");
  const [telefono, setTelefono] = useState(inicial?.telefono || "");
  const [ubicacion, setUbicacion] = useState(inicial?.ubicacion || "");
  const [notas, setNotas] = useState(inicial?.notas || "");
  const [punto, setPunto] = useState(Number.isFinite(inicial?.lat) && Number.isFinite(inicial?.lng) ? { lat: inicial.lat, lng: inicial.lng } : null);
  const [mapaUrl, setMapaUrl] = useState(inicial?.mapaUrl || "");
  const [verMapa, setVerMapa] = useState(false);
  const alPegarLink = (v) => {
    setMapaUrl(v);
    const c = leerCoordenadas(v);
    if (c) setPunto(c);
  };
  const enviar = (e) => {
    e.preventDefault();
    if (!nombre.trim()) { toast.error("Escribe el nombre del proveedor."); return; }
    onGuardar({ nombre: nombre.trim(), telefono: telefono.trim(), ubicacion: ubicacion.trim(), notas: notas.trim(), lat: punto ? punto.lat : null, lng: punto ? punto.lng : null, mapaUrl: mapaUrl.trim() });
    onCerrar();
  };
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <form className="gs-hoja gs-hoja--grande" onClick={(e) => e.stopPropagation()} onSubmit={enviar} role="dialog" aria-label="Proveedor" autoComplete="off">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>{inicial ? "Editar proveedor" : "Nuevo proveedor"}</b></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div className="gs-campo"><span className="gs-et">Nombre</span><input className="input" type="text" placeholder="Ej: Distribuidora Andina" value={nombre} maxLength={50} onChange={(e) => setNombre(e.target.value)} autoFocus /></div>
        <div className="gs-campo"><span className="gs-et">Teléfono (opcional)</span><input className="input" type="tel" inputMode="tel" placeholder="7xxxxxxx" value={telefono} maxLength={20} onChange={(e) => setTelefono(e.target.value)} /></div>
        <div className="gs-campo">
          <span className="gs-et">Ubicación (opcional)</span>
          <input className="input" type="text" placeholder="Zona, calle o referencia" value={ubicacion} maxLength={80} onChange={(e) => setUbicacion(e.target.value)} />
          <button type="button" className="gs-detalles" onClick={() => setVerMapa(true)}><FiMapPin /> {punto ? "Cambiar lugar en el mapa" : "Marcar en el mapa"}</button>
          {punto && <div className="cp-marcado"><FiMapPin /> Lugar marcado en el mapa <button type="button" onClick={() => { setPunto(null); setMapaUrl(""); }}>Quitar</button></div>}
          <input className="input" type="url" placeholder="O pega un link de Google Maps" value={mapaUrl} onChange={(e) => alPegarLink(e.target.value)} />
        </div>
        <div className="gs-campo"><span className="gs-et">Notas (opcional)</span><input className="input" type="text" placeholder="Días de entrega, contacto..." value={notas} maxLength={120} onChange={(e) => setNotas(e.target.value)} /></div>
        <div className="gs-pie"><button type="submit" className="btn btn--primario btn--bloque gs-guardar"><FiCheck /> Guardar</button></div>
      </form>
      {verMapa && <MapaUbicacion inicial={punto} onConfirmar={(c) => { setPunto(c); setVerMapa(false); }} onCerrar={() => setVerMapa(false)} />}
    </div>
  );
};
FormProveedor.propTypes = { inicial: PropTypes.object, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

const HojaProveedor = ({ p, deuda, compras, catalogo, onEditar, onEliminar, onCerrar }) => (
  <div className="gs-fondo" onClick={onCerrar}>
    <div className="gs-hoja gs-hoja--alta" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={p.nombre}>
      <div className="gs-hoja-cab">
        <div className="gs-hoja-tit"><b>{p.nombre}</b>{deuda > 0 && <small>Le debes {bs(deuda)}</small>}</div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
      </div>
      <div className="cp-datos">
        {p.telefono && <a href={`tel:${p.telefono}`} className="cp-dato"><FiPhone /> {p.telefono}</a>}
        {p.ubicacion && <span className="cp-dato"><FiMapPin /> {p.ubicacion}</span>}
        {urlIr(p) && <a href={urlIr(p)} target="_blank" rel="noopener noreferrer" className="cp-dato cp-ir"><FiNavigation /> Cómo llegar (Google Maps)</a>}
        {p.notas && <span className="cp-dato cp-dato--nota">{p.notas}</span>}
        {!p.telefono && !p.ubicacion && !p.notas && !urlIr(p) && <span className="cp-dato">Sin datos de contacto</span>}
      </div>
      {catalogo.length > 0 && (
        <>
          <span className="gs-et">Lo que te vende · último precio</span>
          <div className="gs-ticket gs-ticket--sin-total">
            {catalogo.map(f => (
              <div key={`${f.id}${f.presentacion}`} className="gs-item">
                <span className="gs-item-nombre"><b>{f.nombre}</b><small>por {f.presentacion.toLowerCase()}{f.factor > 1 ? ` · ${bsCorto(f.precio / f.factor)} c/u` : ""} · {fechaCorta(f.fecha)}</small></span>
                <span className="gs-item-precio"><i>Bs</i> {Number(f.precio.toFixed(2))}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {compras.length > 0 && (
        <>
          <span className="gs-et">Últimas compras</span>
          <div className="gs-ticket gs-ticket--sin-total">
            {compras.map(c => (
              <div key={c.id} className="gs-item"><span className="gs-item-nombre"><b>{fechaCorta(c.fecha)}</b><small>{(c.items || []).length} productos</small></span><span className="gs-item-precio"><i>Bs</i> {Number(totalDe(c).toFixed(2))}</span></div>
            ))}
          </div>
        </>
      )}
      <div className="gs-acciones">
        <button type="button" onClick={onEditar}><FiEdit2 /> Editar proveedor</button>
        <button type="button" className="gs-peligro" onClick={onEliminar}><FiTrash2 /> Eliminar</button>
      </div>
    </div>
  </div>
);
HojaProveedor.propTypes = { p: PropTypes.object.isRequired, deuda: PropTypes.number, compras: PropTypes.array.isRequired, catalogo: PropTypes.array.isRequired, onEditar: PropTypes.func.isRequired, onEliminar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

// ---------- Buscador de producto del inventario (con escáner) ----------
const BuscadorProducto = ({ inventario, onElegir, onNoEncontrado, autoFocus }) => {
  const [texto, setTexto] = useState("");
  const [escaner, setEscaner] = useState(false);
  const resultados = texto.trim().length >= 1 ? inventario.filter(p => coincideBusqueda(p, texto)).slice(0, 5) : [];
  const alEscanear = (codigo) => {
    setEscaner(false);
    const r = buscarPorCodigo(inventario, String(codigo).trim());
    if (r) onElegir(r.p, r.pres);
    else if (onNoEncontrado) onNoEncontrado(String(codigo).trim());
    else toast.error("Ese código no está en tus productos.");
  };
  return (
    <div className="cp-busca">
      <div className="cp-busca-fila">
        <div className="buscador"><FiSearch className="search-icon" /><input type="text" placeholder="Buscar producto o escanear" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus={autoFocus} /></div>
        <button type="button" className="cp-escaner" onClick={() => setEscaner(true)} aria-label="Escanear"><MdQrCodeScanner size={22} /></button>
      </div>
      {resultados.length > 0 && (
        <div className="cp-sugerencias">
          {resultados.map(p => <button type="button" key={p.id} onClick={() => { setTexto(""); onElegir(p, presentacionesDe(p)[0]); }}>{nombreProd(p)}</button>)}
        </div>
      )}
      {escaner && <EscanerCodigo enLinea onDetect={alEscanear} onClose={() => setEscaner(false)} mensaje="Apunta al código de barras" />}
    </div>
  );
};
BuscadorProducto.propTypes = { inventario: PropTypes.array.isRequired, onElegir: PropTypes.func.isRequired, onNoEncontrado: PropTypes.func, autoFocus: PropTypes.bool };

// Buscador + cuadrícula de productos con foto (3 columnas)
const GrillaProductos = ({ inventario, onElegir }) => {
  const [texto, setTexto] = useState("");
  const [camara, setCamara] = useState(false);
  const lista = inventario.filter(p => coincideBusqueda(p, texto)).sort((a, b) => nombreProd(a).localeCompare(nombreProd(b)));
  const alEscanear = (codigo) => {
    setCamara(false);
    const r = buscarPorCodigo(inventario, String(codigo).trim());
    if (r) onElegir(r.p); else toast.error("Ese código no está en tus productos.");
  };
  return (
    <>
      <div className="cp-busca-fila">
        <div className="buscador"><FiSearch className="search-icon" /><input type="text" placeholder="Buscar producto" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <button type="button" className="cp-escaner" onClick={() => setCamara(!camara)} aria-label="Escanear"><MdQrCodeScanner size={22} /></button>
      </div>
      {camara && <EscanerCodigo enLinea mensaje="Apunta al código de barras" onDetect={alEscanear} onClose={() => setCamara(false)} />}
      <div className="cp-grid">
        {lista.length === 0 && <p className="cp-grid-vacio">No hay productos con ese nombre.</p>}
        {lista.map(p => (
          <button type="button" key={p.id} className="cp-pc" onClick={() => onElegir(p)}>
            <span className="cp-pc-foto">{p.fotoUrl ? <img src={p.fotoUrl} alt="" loading="lazy" /> : <FiShoppingBag />}</span>
            <b>{nombreProd(p)}</b>
          </button>
        ))}
      </div>
    </>
  );
};
GrillaProductos.propTypes = { inventario: PropTypes.array.isRequired, onElegir: PropTypes.func.isRequired };

// ---------- Compra nueva ----------
const FormCompra = ({ onProductoNuevo, proveedores, inventario, compras, cotizaciones, procesando, onNuevoProveedor, onGuardar, onCerrar }) => {
  const [provId, setProvId] = useState(proveedores[0]?.id || NINGUNO);
  const [otroNombre, setOtroNombre] = useState("Ambulante");
  const [fecha, setFecha] = useState(hoyStr());
  const [lineas, setLineas] = useState([]);
  const [linea, setLinea] = useState(null); // null | { prod, pres } (nueva) | { prod, inicial } (editar)
  const [catalogo, setCatalogo] = useState(false);
  const [creando, setCreando] = useState(null); // null | { codigo } mientras se registra un producto nuevo
  const [pagarYa, setPagarYa] = useState(false);
  const [sumarStock, setSumarStock] = useState(true);
  const total = lineas.reduce((a, l) => a + l.cantidad * l.precio, 0);
  // Producto creado con el formulario completo: lo que puso en "Compra" pasa a ser las líneas de esta compra
  const alCrear = (prod, niveles) => {
    onProductoNuevo(prod);
    const nuevas = niveles.filter(n => n.cant > 0).map(n => ({ id: uid(), productoId: prod.id, nombre: nombreProd(prod), presentacion: n.nombre, factor: n.factor || 1, cantidad: n.cant, precio: n.costo, yaEnStock: true }));
    if (nuevas.length) { setLineas(ls => [...ls, ...nuevas]); toast.success("Producto agregado a la compra"); }
    else toast("Producto creado. Búscalo y agrégalo con su cantidad y precio.", { icon: "ℹ️" });
    setLinea(null);
  };
  const nombreProv = provId === NINGUNO ? (otroNombre.trim() || "Ambulante") : (proveedores.find(p => p.id === provId)?.nombre || "");
  const hayRegistrados = lineas.some(l => l.productoId);
  const guardar = () => {
    const proveedor = provId === NINGUNO ? { id: null, nombre: otroNombre.trim() || "Ambulante" } : proveedores.find(p => p.id === provId);
    if (!proveedor) { toast.error("Elige a quién le compraste."); return; }
    if (!lineas.length) { toast.error("Agrega al menos un producto."); return; }
    const sinPrecio = lineas.find(l => !(l.precio > 0));
    if (sinPrecio) { toast.error(`Falta el precio de compra de ${sinPrecio.nombre}.`); return; }
    onGuardar({ proveedor, fecha, lineas, pagarYa, sumarStock: sumarStock && hayRegistrados });
  };
  return (
    <>
    <div className="gs-fondo" onClick={onCerrar}>
      <div className="gs-hoja gs-hoja--grande" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Nueva compra">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>Nueva compra</b><small>A un proveedor</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div className="gs-campo">
          <span className="gs-et">¿A quién le compraste?</span>
          <div className="cp-prov-fila">
            <select className="input" value={provId} onChange={(e) => setProvId(e.target.value)} aria-label="Proveedor">
              {proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              <option value={NINGUNO}>Sin proveedor (ambulante, otro lugar)</option>
            </select>
            <button type="button" className="cp-escaner" onClick={onNuevoProveedor} aria-label="Nuevo proveedor"><FiPlus size={22} /></button>
          </div>
          {provId === NINGUNO && <input className="input" type="text" placeholder="Nombre o lugar (ej: Ambulante, Mercado Rodríguez)" value={otroNombre} maxLength={40} onChange={(e) => setOtroNombre(e.target.value)} />}
        </div>
        <div className="gs-campo"><span className="gs-et">Fecha</span><SelectorFecha valor={fecha} onCambio={setFecha} /></div>

        <div className="gs-campo">
          <span className="gs-et">Productos</span>
          {lineas.length > 0 && (
            <div className="gs-ticket">
              {lineas.map(l => (
                <div key={l.id} className="gs-item">
                  <span className="gs-item-nombre"><b>{l.nombre}</b><small>{l.cantidad} × {l.presentacion} a {bsCorto(l.precio)}</small></span>
                  <span className="gs-item-precio"><i>Bs</i> {Number((l.cantidad * l.precio).toFixed(2))}</span>
                  <button type="button" className="gs-item-x" onClick={() => setLinea({ prod: inventario.find(x => x.id === l.productoId), inicial: l })} aria-label={`Editar ${l.nombre}`}><FiEdit2 /></button>
                  <button type="button" className="gs-item-x gs-item-x--borrar" onClick={() => setLineas(ls => ls.filter(x => x.id !== l.id))} aria-label={`Quitar ${l.nombre}`}><FiTrash2 /></button>
                </div>
              ))}
              <div className="gs-total"><span>Total</span><b>{bs(total)}</b></div>
            </div>
          )}
          <button type="button" className="gs-detalles" onClick={() => setCatalogo(true)}><FiPlus /> Agregar producto</button>
        </div>

        {lineas.length > 0 && (
          <div className="gs-campo">
            <label className="interruptor gs-paga">
              <input type="checkbox" checked={pagarYa} onChange={(e) => setPagarYa(e.target.checked)} />
              <i /> <span>{pagarYa ? "Ya la pagué completa" : "Todavía no la pagué"}</span>
            </label>
            {hayRegistrados && (
              <label className="interruptor gs-paga">
                <input type="checkbox" checked={sumarStock} onChange={(e) => setSumarStock(e.target.checked)} />
                <i /> <span>{sumarStock ? "Sumar al stock de mis productos" : "No tocar el stock"}</span>
              </label>
            )}
          </div>
        )}
        <div className="gs-pie">
          <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando} onClick={guardar}>{procesando ? "Guardando..." : <><FiCheck /> Guardar compra</>}</button>
        </div>
      </div>
    </div>
      {catalogo && <CatalogoCompra proveedor={nombreProv} inventario={inventario} lineas={lineas} total={total} onElegir={(prod, pres) => setLinea({ prod, pres })} onCrear={(codigo) => setCreando({ codigo })} onCerrar={() => setCatalogo(false)} />}
      {linea && linea.prod && <HojaLinea prod={linea.prod} presInicial={linea.pres} inicial={linea.inicial || null} compras={compras} cotizaciones={cotizaciones} onGuardar={(l) => setLineas(ls => (linea.inicial ? ls.map(x => (x.id === linea.inicial.id ? l : x)) : [...ls, l]))} onCerrar={() => setLinea(null)} />}
      {creando && (
        <Suspense fallback={null}>
          <Inventario modoCompra={{ codigoInicial: creando.codigo, onCreado: alCrear, onCerrar: () => setCreando(null) }} />
        </Suspense>
      )}
    </>
  );
};
FormCompra.propTypes = { onProductoNuevo: PropTypes.func.isRequired, proveedores: PropTypes.array.isRequired, inventario: PropTypes.array.isRequired, compras: PropTypes.array.isRequired, cotizaciones: PropTypes.array.isRequired, procesando: PropTypes.bool, onNuevoProveedor: PropTypes.func.isRequired, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

// ---------- Catálogo para elegir lo que compras (página completa) ----------
const CatalogoCompra = ({ proveedor, inventario, lineas, total, onElegir, onCrear, onCerrar }) => {
  const [texto, setTexto] = useState("");
  const [camara, setCamara] = useState(false);
  const lista = inventario.filter(p => coincideBusqueda(p, texto)).sort((a, b) => nombreProd(a).localeCompare(nombreProd(b)));
  const cuantos = (id) => lineas.filter(l => l.productoId === id).reduce((a, l) => a + l.cantidad, 0);
  const alEscanear = (codigo) => {
    setCamara(false);
    const r = buscarPorCodigo(inventario, String(codigo).trim());
    if (r) onElegir(r.p, r.pres); else onCrear(String(codigo).trim());
  };
  return (
    <div className="cp-pagina" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Elegir productos">
      <div className="cp-pagina-cab">
        <button type="button" className="cp-pagina-x" onClick={onCerrar} aria-label="Volver"><FiChevronLeft /></button>
        <div className="gs-hoja-tit"><b>Comprando a {proveedor}</b><small>Toca un producto para agregarlo</small></div>
      </div>
      <div className="cp-busca-fila">
        <div className="buscador"><FiSearch className="search-icon" /><input type="text" placeholder="Buscar producto" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <button type="button" className="cp-escaner" onClick={() => setCamara(!camara)} aria-label="Escanear"><MdQrCodeScanner size={22} /></button>
      </div>
      {camara && <EscanerCodigo enLinea mensaje="Apunta al código de barras" onDetect={alEscanear} onClose={() => setCamara(false)} />}
      <button type="button" className="gs-detalles" onClick={() => onCrear("")}><FiPlus /> Registrar producto nuevo</button>
      <div className="cp-grid">
        {lista.length === 0 && <p className="cp-grid-vacio">No hay productos{texto ? " con ese nombre" : ""}. Puedes registrar uno nuevo.</p>}
        {lista.map(p => {
          const n = cuantos(p.id);
          return (
            <button type="button" key={p.id} className={`cp-pc ${n > 0 ? "en-compra" : ""}`} onClick={() => onElegir(p, presentacionesDe(p)[0])}>
              <span className="cp-pc-foto">{p.fotoUrl ? <img src={p.fotoUrl} alt="" loading="lazy" /> : <FiShoppingBag />}{n > 0 && <i>{n}</i>}</span>
              <b>{nombreProd(p)}</b>
            </button>
          );
        })}
      </div>
      <div className="cp-pagina-pie">
        <button type="button" className="btn btn--primario btn--bloque gs-guardar" onClick={onCerrar}><FiCheck /> {lineas.length ? `Listo · ${lineas.length} ${lineas.length === 1 ? "producto" : "productos"} · ${bs(total)}` : "Volver a la compra"}</button>
      </div>
    </div>
  );
};
CatalogoCompra.propTypes = { proveedor: PropTypes.string.isRequired, inventario: PropTypes.array.isRequired, lineas: PropTypes.array.isRequired, total: PropTypes.number.isRequired, onElegir: PropTypes.func.isRequired, onCrear: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

// Un producto de la compra: presentación, cantidad y precio (comparado con el de la vez anterior).
const HojaLinea = ({ prod, presInicial, inicial, compras, cotizaciones, onGuardar, onCerrar }) => {
  const pres = presentacionesDe(prod);
  const [presNombre, setPresNombre] = useState(inicial?.presentacion || presInicial?.nombre || pres[0].nombre);
  const [cantidad, setCantidad] = useState(inicial ? String(inicial.cantidad) : "1");
  const [precio, setPrecio] = useState(inicial ? String(inicial.precio) : "");
  const presSel = pres.find(x => x.nombre === presNombre) || pres[0];
  const anteriores = preciosDe(prod.id, compras, cotizaciones);
  // Lo que pagaste la última vez por esta presentación (el costo guardado en el producto)
  const antes = num(presSel.costo);
  const nuevo = parseFloat(precio);
  const dif = nuevo > 0 && antes > 0 ? nuevo - antes : 0;
  const enviar = (e) => {
    e.preventDefault();
    const c = parseFloat(cantidad);
    if (!(c > 0)) { toast.error("Escribe la cantidad."); return; }
    if (!(nuevo > 0)) { toast.error("Escribe el precio de compra."); return; }
    onGuardar({ id: inicial?.id || uid(), productoId: prod.id, nombre: nombreProd(prod), presentacion: presSel.nombre, factor: num(presSel.factor) || 1, cantidad: c, precio: nuevo, yaEnStock: Boolean(inicial?.yaEnStock) });
    onCerrar();
  };
  return (
    <div className="gs-fondo" style={{ zIndex: 2250 }} onClick={(e) => { e.stopPropagation(); onCerrar(); }}>
      <form className="gs-hoja gs-hoja--grande" onClick={(e) => e.stopPropagation()} onSubmit={enviar} role="dialog" aria-label="Producto de la compra" autoComplete="off">
        <div className="gs-hoja-cab">
          <div className="cp-linea-prod">
            <span className="cp-pc-foto cp-pc-foto--mini">{prod.fotoUrl ? <img src={prod.fotoUrl} alt="" /> : <FiShoppingBag />}</span>
            <div className="gs-hoja-tit"><b>{nombreProd(prod)}</b><small>{inicial ? "Editar en la compra" : "Agregar a la compra"}</small></div>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>

        {pres.length > 1 && (
          <div className="gs-campo">
            <span className="gs-et">¿Cómo lo compraste?</span>
            <div className="cp-chips">
              {pres.map(x => (
                <button type="button" key={x.nombre} className={x.nombre === presSel.nombre ? "activo" : ""} onClick={() => setPresNombre(x.nombre)}>
                  {x.nombre}{num(x.factor) > 1 ? <small>{x.factor} unidades</small> : null}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="gs-campo"><span className="gs-et">Cantidad</span><input className="input" type="number" inputMode="decimal" min="0" step="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} /></div>
        <div className="gs-campo">
          <span className="gs-et">Precio ahora, por {presSel.nombre.toLowerCase()}</span>
          <CampoMonto valor={precio} onCambio={setPrecio} autoFocus />
          {antes > 0 && (
            <div className="cp-antes">
              <span>La vez anterior: <b>{bs(antes)}</b></span>
              {nuevo > 0 && dif === 0 && <em className="igual">Mismo precio</em>}
              {dif > 0 && <em className="sube">▲ Subió {bsCorto(dif)}</em>}
              {dif < 0 && <em className="baja">▼ Bajó {bsCorto(-dif)}</em>}
              {!(nuevo > 0) && <button type="button" onClick={() => setPrecio(String(antes))}>Usar el mismo</button>}
            </div>
          )}
          {dif > 0 && <small className="gs-nota">El producto quedará marcado en Productos para que revises su precio de venta.</small>}
        </div>
        {anteriores.length > 0 && (
          <div className="gs-campo">
            <span className="gs-et">Lo que te cobran otros proveedores</span>
            <div className="cp-mini">
              {anteriores.map((f, i) => (
                <div key={f.clave} className={i === 0 && anteriores.length > 1 ? "mejor" : ""}>
                  <span>{f.proveedor}<small>{f.origen} · {fechaCorta(f.fecha)}</small></span>
                  <b>{bsCorto(f.precio)}<small>por {f.presentacion.toLowerCase()}{f.factor > 1 ? ` · ${bsCorto(f.unidad)} c/u` : ""}</small></b>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="gs-pie"><button type="submit" className="btn btn--primario btn--bloque gs-guardar"><FiCheck /> {inicial ? "Guardar cambios" : "Agregar a la compra"}</button></div>
      </form>
    </div>
  );
};
HojaLinea.propTypes = { prod: PropTypes.object.isRequired, presInicial: PropTypes.object, inicial: PropTypes.object, compras: PropTypes.array.isRequired, cotizaciones: PropTypes.array.isRequired, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

// ---------- Detalle de una compra: pagos ----------
const HojaCompra = ({ c, procesando, onPagar, onQuitarPago, onEliminar, onCerrar }) => {
  const r = resumenCompra(c);
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <div className="gs-hoja gs-hoja--alta" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Compra">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>{c.proveedorNombre}</b><small>{fechaCorta(c.fecha)}</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div className="gs-ticket gs-ticket--sin-total">
          {(c.items || []).map(l => (
            <div key={l.id} className="gs-item"><span className="gs-item-nombre"><b>{l.nombre}</b><small>{l.cantidad} × {l.presentacion} a {bsCorto(l.precio)}</small></span><span className="gs-item-precio"><i>Bs</i> {Number((l.cantidad * l.precio).toFixed(2))}</span></div>
          ))}
        </div>
        <div className="gs-trio">
          <div><small>Total</small><b>{bsCorto(r.total)}</b></div>
          <div className="v"><small>Pagado</small><b>{bsCorto(r.pagado)}</b></div>
          <div className="a"><small>Falta</small><b>{bsCorto(r.falta)}</b></div>
        </div>
        {r.estado === "pagado"
          ? <div className="gs-listo"><FiCheck /> Compra pagada</div>
          : <FormPagoCompra key={`${(c.pagos || []).length}-${r.falta}`} falta={r.falta} procesando={procesando} onPagar={(m, f) => onPagar(c, m, f)} />}
        {(c.pagos || []).length > 0 && (
          <>
            <span className="gs-et">Pagos realizados</span>
            <div className="gs-lista">
              {c.pagos.map(p => (
                <div key={p.id} className="gs-fila gs-fila--ok">
                  <span className="gs-fila-info"><b>{bs(p.monto)}</b><small>{fechaCorta(p.fecha)}</small></span>
                  <button type="button" className="gs-icono" onClick={() => onQuitarPago(c, p)} aria-label="Quitar pago"><FiTrash2 /></button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="gs-acciones"><button type="button" className="gs-peligro" onClick={() => onEliminar(c)}><FiTrash2 /> Eliminar compra</button></div>
      </div>
    </div>
  );
};
HojaCompra.propTypes = { c: PropTypes.object.isRequired, procesando: PropTypes.bool, onPagar: PropTypes.func.isRequired, onQuitarPago: PropTypes.func.isRequired, onEliminar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

const FormPagoCompra = ({ falta, procesando, onPagar }) => {
  const [monto, setMonto] = useState(String(Number(falta.toFixed(2))));
  const [fecha, setFecha] = useState(hoyStr());
  const enviar = (e) => {
    e.preventDefault();
    const m = parseFloat(monto);
    if (!(m > 0)) { toast.error("Escribe cuánto pagas."); return; }
    onPagar(m, fecha);
  };
  return (
    <form className="gs-caja-form" onSubmit={enviar}>
      <span className="gs-et">Registrar un pago</span>
      <CampoMonto valor={monto} onCambio={setMonto} />
      <SelectorFecha valor={fecha} onCambio={setFecha} />
      <small className="gs-nota">Puedes pagar en partes: baja el monto y registra cada pago.</small>
      <button type="submit" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando}><FiCheck /> Registrar pago</button>
    </form>
  );
};
FormPagoCompra.propTypes = { falta: PropTypes.number.isRequired, procesando: PropTypes.bool, onPagar: PropTypes.func.isRequired };

// ---------- Comparar precios entre proveedores ----------
const Comparar = ({ proveedores, compras, cotizaciones, inventario, procesando, onGuardarCotizacion, onQuitarCotizacion }) => {
  const [prod, setProd] = useState(null);
  const [cotizando, setCotizando] = useState(false);

  const filas = useMemo(() => (prod ? preciosDe(prod.id, compras, cotizaciones) : []), [prod, compras, cotizaciones]);

  const pres = prod ? presentacionesDe(prod) : [];
  const venta = pres[0] && num(pres[0].precio) > 0 ? num(pres[0].precio) : 0;
  const costoGuardado = pres[0] ? num(pres[0].costo) : 0;
  const masBarato = filas.length > 1 ? filas[0].clave : null;

  return (
    <>
      {!prod ? (
        <GrillaProductos inventario={inventario} onElegir={(p) => setProd(p)} />
      ) : (
        <>
          <div className="cp-prod cp-prod--foto">
            <span className="cp-pc-foto cp-pc-foto--mini">{prod.fotoUrl ? <img src={prod.fotoUrl} alt="" /> : <FiShoppingBag />}</span>
            <span className="cp-prod-txt">
              <b>{nombreProd(prod)}</b>
              {venta > 0 && <small>Lo vendes a {bs(venta)}</small>}
              {costoGuardado > 0 && <small>Costo anotado: {bs(costoGuardado)}</small>}
            </span>
            <button type="button" className="cp-cambiar" onClick={() => setProd(null)}>Cambiar</button>
          </div>
          {filas.length === 0 ? (
            <div className="gs-vacio"><b>Aún no tiene precios de proveedor</b><small>Es normal si ya lo tenías en tu licorería. Se llenará solo cuando lo compres a un proveedor, o agrega una cotización con el +</small></div>
          ) : (
            <div className="cp-lista">
              {filas.map(f => {
                const margen = venta > 0 ? venta - f.unidad : null;
                return (
                  <div key={f.clave} className={`cp-precio ${f.clave === masBarato ? "mejor" : ""}`}>
                    <span className="cp-info">
                      <b>{f.proveedor}</b>
                      <small>{f.origen} · {fechaCorta(f.fecha)}{f.nota ? ` · ${f.nota}` : ""}</small>
                      {margen !== null && <small className={margen >= 0 ? "cp-gana" : "cp-pierde"}>Ganas {bsCorto(margen)} por unidad</small>}
                    </span>
                    <span className="cp-monto">
                      <b>{bsCorto(f.precio)}</b>
                      <small>por {f.presentacion.toLowerCase()}{f.factor > 1 ? ` · ${bsCorto(f.unidad)} c/u` : ""}</small>
                      {f.clave === masBarato && <em>Más barato</em>}
                    </span>
                    {urlIr(proveedores.find(x => x.id === f.provId)) && <a className="gs-item-x cp-ir-btn" href={urlIr(proveedores.find(x => x.id === f.provId))} target="_blank" rel="noopener noreferrer" aria-label={`Ir a ${f.proveedor}`}><FiNavigation /></a>}
                    {f.cotId && <button type="button" className="gs-item-x gs-item-x--borrar" onClick={() => onQuitarCotizacion({ id: f.cotId, proveedorNombre: f.proveedor, precio: f.precio })} aria-label="Eliminar cotización"><FiTrash2 /></button>}
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" className="gs-fab" onClick={() => setCotizando(true)} aria-label="Agregar cotización"><FiPlus size={28} /></button>
        </>
      )}
      {cotizando && prod && <FormCotizacion prod={prod} proveedores={proveedores} procesando={procesando} onGuardar={onGuardarCotizacion} onCerrar={() => setCotizando(false)} />}
    </>
  );
};
Comparar.propTypes = { proveedores: PropTypes.array.isRequired, compras: PropTypes.array.isRequired, cotizaciones: PropTypes.array.isRequired, inventario: PropTypes.array.isRequired, procesando: PropTypes.bool, onGuardarCotizacion: PropTypes.func.isRequired, onQuitarCotizacion: PropTypes.func.isRequired };

const FormCotizacion = ({ prod, proveedores, onGuardar, onCerrar }) => {
  const pres = presentacionesDe(prod);
  const [provId, setProvId] = useState(proveedores[0]?.id || "");
  const [presNombre, setPresNombre] = useState(pres[0].nombre);
  const [precio, setPrecio] = useState("");
  const [nota, setNota] = useState("");
  const presSel = pres.find(x => x.nombre === presNombre) || pres[0];
  const enviar = (e) => {
    e.preventDefault();
    const proveedor = proveedores.find(p => p.id === provId);
    const pr = parseFloat(precio);
    if (!proveedor) { toast.error("Primero agrega un proveedor."); return; }
    if (!(pr > 0)) { toast.error("Escribe el precio que te dieron."); return; }
    onGuardar({ productoId: prod.id, productoNombre: nombreProd(prod), proveedorId: proveedor.id, proveedorNombre: proveedor.nombre, presentacion: presSel.nombre, factor: num(presSel.factor) || 1, precio: pr, nota: nota.trim() });
    onCerrar();
  };
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <form className="gs-hoja gs-hoja--grande" onClick={(e) => e.stopPropagation()} onSubmit={enviar} role="dialog" aria-label="Cotización" autoComplete="off">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>Agregar cotización</b><small>{nombreProd(prod)}</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div className="gs-campo">
          <span className="gs-et">Proveedor</span>
          {proveedores.length === 0
            ? <small className="gs-nota">Primero agrega un proveedor en la pestaña Proveedores.</small>
            : <select className="input" value={provId} onChange={(e) => setProvId(e.target.value)}>{proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>}
        </div>
        {pres.length > 1 && (
          <div className="gs-campo">
            <span className="gs-et">Precio por</span>
            <select className="input" value={presSel.nombre} onChange={(e) => setPresNombre(e.target.value)}>{pres.map(x => <option key={x.nombre} value={x.nombre}>{x.nombre}{num(x.factor) > 1 ? ` (${x.factor} unidades)` : ""}</option>)}</select>
          </div>
        )}
        <div className="gs-campo"><span className="gs-et">Precio que te dieron</span><CampoMonto valor={precio} onCambio={setPrecio} autoFocus /></div>
        <div className="gs-campo"><span className="gs-et">Nota (opcional)</span><input className="input" type="text" placeholder="Ej: precio por mayor, promo hasta el viernes" value={nota} maxLength={60} onChange={(e) => setNota(e.target.value)} /></div>
        <div className="gs-pie"><button type="submit" className="btn btn--primario btn--bloque gs-guardar"><FiCheck /> Guardar cotización</button></div>
      </form>
    </div>
  );
};
FormCotizacion.propTypes = { prod: PropTypes.object.isRequired, proveedores: PropTypes.array.isRequired, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

export default Compras;
