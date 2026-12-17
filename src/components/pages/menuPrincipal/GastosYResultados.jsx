import React, { useState, useEffect, useMemo } from "react";
import PropTypes from "prop-types";
import { collection, getDocs, addDoc, doc, setDoc, deleteDoc, updateDoc } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import toast from "react-hot-toast";
import {
  FiHome, FiZap, FiDroplet, FiWind, FiWifi, FiUsers, FiTruck, FiTool, FiFileText, FiUser, FiMoreHorizontal,
  FiChevronLeft, FiChevronRight, FiCheck, FiTrash2, FiX, FiRotateCcw, FiPlus, FiCalendar, FiEdit2, FiShoppingBag
} from "react-icons/fi";
import { db } from "../../../firebase";
import PantallaCarga from "../../utils/PantallaCarga";
import { confirmar } from "../../utils/Confirmar";
import { useRefrescar } from "../../utils/useRefrescar";
import { modoDe, normalizar } from "../../utils/gastosModelo";
import { MESES, hoyStr, fechaCorta, restarDias } from "../../utils/fechas";
import SelectorFecha from "../../utils/SelectorFecha";
import Compras from "./Compras";
import "./Gastos.css";

// "Retiro personal" NO cuenta como gasto del negocio: se anota aparte para no distorsionar la ganancia.
const TIPOS = [
  { id: "alquiler", etiqueta: "Alquiler", Icono: FiHome },
  { id: "luz", etiqueta: "Luz", Icono: FiZap },
  { id: "agua", etiqueta: "Agua", Icono: FiDroplet },
  { id: "gas", etiqueta: "Gas", Icono: FiWind },
  { id: "internet", etiqueta: "Internet / Teléfono", Icono: FiWifi },
  { id: "sueldos", etiqueta: "Sueldos", Icono: FiUsers, ph: "Nombre del empleado" },
  { id: "transporte", etiqueta: "Transporte / Flete", Icono: FiTruck, ph: "¿Qué flete o transporte?" },
  { id: "mantenimiento", etiqueta: "Mantenimiento", Icono: FiTool, ph: "¿Qué mantenimiento hay que hacer?" },
  { id: "impuestos", etiqueta: "Impuestos / Licencias", Icono: FiFileText, ph: "¿Qué impuesto o licencia?" },
  { id: "personal", etiqueta: "Retiro personal", Icono: FiUser, personal: true },
  { id: "otro", etiqueta: "Otro", Icono: FiMoreHorizontal, ph: "¿Qué gasto es?" }
];
const tipoDe = (id) => TIPOS.find(t => t.id === id) || TIPOS[TIPOS.length - 1];
const num = (n) => Number(n) || 0;
const bs = (n) => `Bs ${num(n).toFixed(2)}`;
const bsCorto = (n) => `Bs ${Number(num(n).toFixed(2))}`;
const clave = (anio, i) => `${anio}-${String(i + 1).padStart(2, "0")}`;
// Hoy se guarda con la hora real; un día anterior se guarda al mediodía (solo importa el día).
const aISO = (f) => (f === hoyStr() ? new Date().toISOString() : new Date(`${f}T12:00:00`).toISOString());
const fechaLarga = (iso) => { const t = new Date(iso).toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1); };
const uid = () => Math.random().toString(36).slice(2, 10);

// Totales y estado de un mes de un gasto: vacio | pendiente | parcial | pagado | gastado
const resumenDe = (reg) => {
  if (!reg) return { estado: "vacio", total: 0, pagado: 0, falta: 0 };
  if (reg.modo === "simple") {
    const total = num(reg.monto);
    const pagado = reg.pagos.reduce((a, p) => a + num(p.monto), 0);
    const falta = Math.max(0, total - pagado);
    const estado = total <= 0 && pagado <= 0 ? "vacio" : total > 0 && pagado >= total ? "pagado" : pagado > 0 ? "parcial" : "pendiente";
    return { estado, total: Math.max(total, pagado), pagado, falta };
  }
  if (reg.modo === "lista") {
    if (!reg.items.length) return { estado: "vacio", total: 0, pagado: 0, falta: 0 };
    const total = reg.items.reduce((a, i) => a + num(i.monto), 0);
    const pagado = reg.items.filter(i => i.pagado).reduce((a, i) => a + num(i.monto), 0);
    const todos = reg.items.every(i => i.pagado);
    return { estado: todos ? "pagado" : pagado > 0 ? "parcial" : "pendiente", total, pagado, falta: total - pagado };
  }
  const total = reg.items.reduce((a, i) => a + num(i.monto), 0);
  return { estado: reg.items.length ? "gastado" : "vacio", total, pagado: total, falta: 0 };
};

const etiquetaEstado = (r, personal) => {
  if (r.estado === "pagado") return "Pagado";
  if (r.estado === "parcial") return `Falta ${bsCorto(r.falta)}`;
  if (r.estado === "pendiente") return "Por pagar";
  if (r.estado === "gastado") return "Gastado";
  return personal ? "Sin gastos" : "Sin registrar";
};

const GastosYResultados = () => {
  const [gastos, setGastos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [tipo, setTipo] = useState(null);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState(null); // "YYYY-MM" del mes abierto
  const [pestana, setPestana] = useState("apuntar"); // retiro personal: apuntar | otro | detalle
  const usuario = getAuth().currentUser;
  const quien = () => usuario?.displayName || usuario?.email || "Usuario";

  const cargar = async () => {
    try {
      const snap = await getDocs(collection(db, "gastos_operativos"));
      const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      lista.sort((a, b) => String(b.fechaRegistro || "").localeCompare(String(a.fechaRegistro || "")));
      setGastos(lista);
    } catch {
      toast.error("No se pudieron cargar los gastos.");
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { cargar(); }, []);
  useRefrescar(cargar);

  // Un registro por (tipo, mes). Si hubiera documentos repetidos del formato anterior, se unen.
  const registros = useMemo(() => {
    const mapa = {};
    gastos.forEach(d => {
      const n = normalizar(d);
      const k = `${n.tipo}|${n.mesServicio}`;
      if (!mapa[k]) mapa[k] = { ...n, ids: [d.id], fechaRegistro: typeof d.fechaRegistro === "string" ? d.fechaRegistro : new Date().toISOString() };
      else {
        mapa[k].ids.push(d.id);
        mapa[k].pagos = [...mapa[k].pagos, ...n.pagos];
        mapa[k].items = [...mapa[k].items, ...n.items];
      }
    });
    return mapa;
  }, [gastos]);
  const regDe = (t, m) => registros[`${t}|${m}`];

  const guardarReg = async (t, m, cambios) => {
    const act = regDe(t, m);
    const tp = tipoDe(t);
    const id = act?.ids[0] || `${t}_${m}`;
    await setDoc(doc(db, "gastos_operativos", id), {
      tipo: t, mesServicio: m, concepto: tp.etiqueta, personal: Boolean(tp.personal), modo: modoDe(t),
      monto: act?.monto || 0, pagos: act?.pagos || [], items: act?.items || [],
      fechaRegistro: act?.fechaRegistro || new Date().toISOString(), ...cambios
    });
    await Promise.all((act?.ids || []).slice(1).map(x => deleteDoc(doc(db, "gastos_operativos", x))));
  };

  const movimiento = async (t, concepto, monto, fechaISO) => {
    const r = await addDoc(collection(db, "movimientos_financieros"), {
      tipo: tipoDe(t).personal ? "Egreso - Retiro personal" : "Egreso - Operativo",
      concepto, totalPagado: monto, fecha: fechaISO, registradoPor: quien()
    });
    return r.id;
  };
  const quitarMov = async (movId) => { if (movId) { try { await deleteDoc(doc(db, "movimientos_financieros", movId)); } catch { /* ya no existe */ } } };

  const ejecutar = async (fn, ok) => {
    setProcesando(true);
    try { await fn(); if (ok) toast.success(ok); await cargar(); return true; }
    catch { toast.error("No se pudo guardar. Intenta de nuevo."); return false; }
    finally { setProcesando(false); }
  };

  const tp = tipo ? tipoDe(tipo) : null;
  const hoyD = new Date();
  const mesEf = mes || clave(hoyD.getFullYear(), hoyD.getMonth());
  const reg = tipo && mes ? regDe(tipo, mes) : null;
  const A = tipo ? ((mes, reg) => ({
    fijarMonto: (monto) => ejecutar(() => guardarReg(tipo, mes, { monto }), "Monto guardado"),
    agregarPago: (monto, fecha) => ejecutar(async () => {
      const iso = aISO(fecha);
      const movId = await movimiento(tipo, `${tp.etiqueta} · ${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`, monto, iso);
      await guardarReg(tipo, mes, { pagos: [...(reg?.pagos || []), { id: uid(), monto, fecha: iso, movId }] });
    }, "Pago registrado"),
    quitarPago: async (p) => {
      if (!(await confirmar({ titulo: "¿Quitar este pago?", mensaje: `${bs(p.monto)} · ${fechaCorta(p.fecha)}`, textoOk: "Sí, quitar", peligro: true }))) return;
      ejecutar(async () => { await quitarMov(p.movId); await guardarReg(tipo, mes, { pagos: reg.pagos.filter(x => x.id !== p.id) }); }, "Pago quitado");
    },
    agregarItem: (nombre, monto) => ejecutar(() => guardarReg(tipo, mes, { items: [...(reg?.items || []), { id: uid(), nombre, monto, pagado: false, fechaPago: null, movId: null }] }), "Agregado"),
    pagarItem: async (it) => {
      if (!(await confirmar({ titulo: "¿Marcar como pagado?", mensaje: `${it.nombre} · ${bs(it.monto)}`, textoOk: "Sí, ya se pagó" }))) return;
      ejecutar(async () => {
        const ahora = new Date().toISOString();
        const movId = await movimiento(tipo, `${it.nombre} (${tp.etiqueta} ${mes})`, it.monto, ahora);
        await guardarReg(tipo, mes, { items: reg.items.map(x => x.id === it.id ? { ...x, pagado: true, fechaPago: ahora, movId } : x) });
      }, "Pago registrado");
    },
    deshacerItem: async (it) => {
      if (!(await confirmar({ titulo: "¿Marcar como no pagado?", mensaje: `${it.nombre} · ${bs(it.monto)}`, textoOk: "Sí, deshacer" }))) return;
      ejecutar(async () => { await quitarMov(it.movId); await guardarReg(tipo, mes, { items: reg.items.map(x => x.id === it.id ? { ...x, pagado: false, fechaPago: null, movId: null } : x) }); });
    },
    quitarItem: async (it) => {
      if (!(await confirmar({ titulo: "¿Eliminar?", mensaje: `${it.nombre} · ${bs(it.monto)}. No se puede deshacer.`, textoOk: "Sí, eliminar", peligro: true }))) return;
      ejecutar(async () => { await quitarMov(it.movId); await guardarReg(tipo, mes, { items: reg.items.filter(x => x.id !== it.id) }); }, "Eliminado");
    },
    agregarVarios: (lista) => ejecutar(async () => {
      const grupos = {};
      for (const x of lista) {
        const d = new Date(x.iso);
        const m2 = clave(d.getFullYear(), d.getMonth()); // cada gasto va al mes de su fecha
        const movId = await movimiento(tipo, x.nombre, x.monto, x.iso);
        (grupos[m2] = grupos[m2] || []).push({ id: uid(), nombre: x.nombre, monto: x.monto, fecha: x.iso, sinHora: Boolean(x.sinHora), movId });
      }
      for (const [m2, nuevos] of Object.entries(grupos)) await guardarReg(tipo, m2, { items: [...(regDe(tipo, m2)?.items || []), ...nuevos] });
    }, lista.length > 1 ? "Compra registrada" : "Gasto registrado"),
    editarItem: (it, nombre, monto) => ejecutar(async () => {
      if (it.movId) { try { await updateDoc(doc(db, "movimientos_financieros", it.movId), { concepto: nombre, totalPagado: monto }); } catch { /* el movimiento ya no existe */ } }
      await guardarReg(tipo, mes, { items: reg.items.map(x => x.id === it.id ? { ...x, nombre, monto } : x) });
    }, "Cambios guardados")
  }))(mesEf, regDe(tipo, mesEf)) : null;

  if (cargando) return <PantallaCarga enLinea />;

  // ---------- Pantalla 1: tipos de gasto ----------
  if (!tipo) {
    return (
      <div className="gs gs--inicio">
        <div className="gs-tipos gs-tipos--inicio">
          {TIPOS.map(t => (
            <button type="button" key={t.id} className="gs-tipo" onClick={() => { setTipo(t.id); setPestana("apuntar"); setMes(null); }}>
              <t.Icono /><span>{t.etiqueta}</span>
            </button>
          ))}
          <button type="button" className="gs-tipo gs-tipo--compras" onClick={() => { setTipo("compras"); setMes(null); }}>
            <FiShoppingBag /><span>Compras</span>
          </button>
        </div>
      </div>
    );
  }

  if (tipo === "compras") return <Compras onVolver={() => setTipo(null)} />;

  // ---------- Pantalla 2: los 12 meses ----------
  const personal = Boolean(tp.personal);
  const modo = modoDe(tipo);
  const hoy = new Date();
  const anioNum = anio;
  const mesesDelAnio = MESES.map((_, i) => resumenDe(regDe(tipo, clave(anioNum, i))));
  const totalAnio = mesesDelAnio.reduce((a, r) => a + (personal ? r.total : r.pagado), 0);
  const faltaAnio = mesesDelAnio.reduce((a, r) => a + r.falta, 0);
  const rMes = resumenDe(regDe(tipo, mesEf));
  const hoyTxt = hoyStr();
  const totalHoy = (regDe(tipo, mesEf)?.items || []).filter(i => String(i.fecha).slice(0, 10) === hoyTxt).reduce((a, i) => a + num(i.monto), 0);
  const tiles = personal
    ? [["Hoy", bsCorto(totalHoy)], ["Este mes", bsCorto(rMes.total)], [String(anioNum), bsCorto(totalAnio)]]
    : [["Este mes", etiquetaEstado(rMes, false)], [`Pagado ${anioNum}`, bsCorto(totalAnio)], ["Por pagar", bsCorto(faltaAnio)]];
  const subtitulo = personal ? "Lo que compras para ti" : modo === "simple" ? "Pago mes a mes" : "Lo que pagas cada mes";

  const cambiarPestana = async (p) => {
    if (p === "otro" && leerBorrador().length > 0) {
      await confirmar({ titulo: "Primero registra tu compra de hoy", mensaje: "Tienes productos apuntados sin registrar. En \"Apuntar\" toca \"Registrar compra\" y después podrás pasar la de otro día.", textoOk: "Entendido" });
      return;
    }
    setPestana(p);
  };
  const PESTANAS = [["apuntar", "Apuntar", FiPlus], ["otro", "Otro día", FiCalendar], ["detalle", "Detalles", FiFileText]];
  const verMeses = !personal || pestana === "detalle";
  return (
    <div className="gs gs--meses">
      <div className="gs-hero">
        <button type="button" className="gs-hero-volver" onClick={() => setTipo(null)}><FiChevronLeft /> Gastos</button>
        <div className="gs-hero-tit">
          <span className="gs-hero-ico"><tp.Icono /></span>
          <div><h3>{tp.etiqueta}</h3><p>{subtitulo}</p></div>
        </div>
        <div className="gs-hero-tiles">
          {tiles.map(([et, v]) => <div key={et}><small>{et}</small><b>{v}</b></div>)}
        </div>
      </div>

      {personal && (
        <div className="gs-pestanas" role="tablist">
          {PESTANAS.map(([id, nombre, Ico]) => (
            <button type="button" key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? "activa" : ""} onClick={() => cambiarPestana(id)}><Ico /> {nombre}</button>
          ))}
        </div>
      )}

      {personal && pestana === "apuntar" && <PersonalRapido regHoy={regDe(tipo, mesEf)} procesando={procesando} A={A} />}
      {personal && pestana === "otro" && <PaginaOtroDia procesando={procesando} A={A} onTerminar={() => setPestana("apuntar")} />}
      {verMeses && (
        <>
          <div className="gs-mes">
            <button type="button" onClick={() => setAnio(anio - 1)} aria-label="Año anterior"><FiChevronLeft /></button>
            <strong>{anio}</strong>
            <button type="button" onClick={() => setAnio(anio + 1)} aria-label="Año siguiente"><FiChevronRight /></button>
          </div>

          <div className="gs-meses">
            {MESES.map((nombre, i) => {
              const k = clave(anio, i);
              const r = mesesDelAnio[i];
              const actual = hoy.getFullYear() === anio && hoy.getMonth() === i;
              return (
                <button type="button" key={k} className={`gs-mescard ${r.estado} ${actual ? "actual" : ""}`} onClick={() => setMes(k)}>
                  <span className="gs-mescard-nom">{nombre}</span>
                  <b>{r.total > 0 ? bsCorto(r.total) : "—"}</b>
                  <em>{r.estado === "pagado" && <FiCheck />}{etiquetaEstado(r, personal)}</em>
                </button>
              );
            })}
          </div>
        </>
      )}

      {mes && (
        <HojaMes tp={tp} mes={mes} reg={reg} procesando={procesando} A={A} onCerrar={() => setMes(null)} />
      )}
    </div>
  );
};

// ---------- Pantalla 3: un mes ----------
const Cajas = ({ r, personal }) => (
  <div className="gs-trio">
    <div><small>{personal ? "Total" : "Total"}</small><b>{bsCorto(r.total)}</b></div>
    {!personal && <div className="v"><small>Pagado</small><b>{bsCorto(r.pagado)}</b></div>}
    {!personal && <div className="a"><small>Falta</small><b>{bsCorto(r.falta)}</b></div>}
  </div>
);
Cajas.propTypes = { r: PropTypes.object.isRequired, personal: PropTypes.bool };

const HojaMes = ({ tp, mes, reg, procesando, A, onCerrar }) => {
  const modo = modoDe(tp.id);
  const r = resumenDe(reg);
  const titulo = `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <div className="gs-hoja gs-hoja--alta" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${tp.etiqueta} ${titulo}`}>
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>{tp.etiqueta}</b><small>{titulo}</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        {modo === "simple" && <CuerpoSimple reg={reg} r={r} procesando={procesando} A={A} />}
        {modo === "lista" && <CuerpoLista tp={tp} reg={reg} r={r} procesando={procesando} A={A} />}
        {modo === "diario" && <CuerpoDiario reg={reg} r={r} A={A} />}
      </div>
    </div>
  );
};
HojaMes.propTypes = { tp: PropTypes.object.isRequired, mes: PropTypes.string.isRequired, reg: PropTypes.object, procesando: PropTypes.bool, A: PropTypes.object, onCerrar: PropTypes.func.isRequired };

const CampoBs = ({ valor, onCambio, autoFocus }) => (
  <div className="con-bs"><input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" value={valor} onChange={(e) => onCambio(e.target.value)} autoFocus={autoFocus} aria-label="Monto" /></div>
);
CampoBs.propTypes = { valor: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), onCambio: PropTypes.func.isRequired, autoFocus: PropTypes.bool };

const CuerpoSimple = ({ reg, r, procesando, A }) => {
  const [monto, setMonto] = useState(reg?.monto ? String(reg.monto) : "");
  const m = parseFloat(monto);
  const cambio = m > 0 && m !== (reg?.monto || 0);
  return (
    <>
      <span className="gs-et">¿Cuánto vas a pagar este mes?</span>
      <CampoBs valor={monto} onCambio={setMonto} autoFocus={!reg?.monto} />
      {cambio && <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando} onClick={() => A.fijarMonto(m)}>{reg?.monto ? "Actualizar monto" : "Guardar monto"}</button>}

      {r.total > 0 && !cambio && (
        <>
          <Cajas r={r} />
          {r.estado === "pagado"
            ? <div className="gs-listo"><FiCheck /> Este mes ya está pagado</div>
            : <FormPago key={`${reg.pagos.length}-${r.falta}`} falta={r.falta} procesando={procesando} onPagar={A.agregarPago} />}
          {reg.pagos.length > 0 && (
            <>
              <span className="gs-et">Pagos realizados</span>
              <div className="gs-lista">
                {reg.pagos.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).map(p => (
                  <div key={p.id} className="gs-fila gs-fila--ok">
                    <span className="gs-fila-info"><b>{bs(p.monto)}</b><small>{fechaCorta(p.fecha)}</small></span>
                    <button type="button" className="gs-icono" onClick={() => A.quitarPago(p)} aria-label="Quitar pago"><FiTrash2 /></button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
};
CuerpoSimple.propTypes = { reg: PropTypes.object, r: PropTypes.object.isRequired, procesando: PropTypes.bool, A: PropTypes.object.isRequired };

const FormPago = ({ falta, procesando, onPagar }) => {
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
      <CampoBs valor={monto} onCambio={setMonto} />
      <SelectorFecha valor={fecha} onCambio={setFecha} />
      <small className="gs-nota">Puedes pagar en partes: baja el monto y registra cada pago con su fecha.</small>
      <button type="submit" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando}><FiCheck /> Registrar pago</button>
    </form>
  );
};
FormPago.propTypes = { falta: PropTypes.number.isRequired, procesando: PropTypes.bool, onPagar: PropTypes.func.isRequired };

const CuerpoLista = ({ tp, reg, r, procesando, A }) => {
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  const items = reg?.items || [];
  const enviar = (e) => {
    e.preventDefault();
    const m = parseFloat(monto);
    if (!nombre.trim()) { toast.error("Escribe el nombre."); return; }
    if (!(m >= 0) || monto === "") { toast.error("Escribe el monto."); return; }
    A.agregarItem(nombre.trim(), m);
    setNombre(""); setMonto("");
  };
  return (
    <>
      {items.length > 0 && <Cajas r={r} />}
      {items.length > 0 && (
        <div className="gs-lista">
          {items.map(it => (
            <div key={it.id} className={`gs-fila ${it.pagado ? "gs-fila--ok" : ""}`}>
              <span className="gs-fila-info"><b>{it.nombre}</b><small>{bs(it.monto)}{it.pagado ? ` · Pagado ${fechaCorta(it.fechaPago)}` : ""}</small></span>
              {it.pagado
                ? <button type="button" className="gs-icono" onClick={() => A.deshacerItem(it)} aria-label="Marcar como no pagado"><FiRotateCcw /></button>
                : <button type="button" className="gs-pagar" disabled={procesando} onClick={() => A.pagarItem(it)}>Pagar</button>}
              <button type="button" className="gs-icono" onClick={() => A.quitarItem(it)} aria-label="Eliminar"><FiTrash2 /></button>
            </div>
          ))}
        </div>
      )}
      <form className="gs-caja-form" onSubmit={enviar}>
        <span className="gs-et">{items.length ? "Agregar otro" : "Agregar a este mes"}</span>
        <input className="input" type="text" placeholder={tp.ph} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} />
        <CampoBs valor={monto} onCambio={setMonto} />
        <button type="submit" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando}><FiPlus /> Agregar</button>
      </form>
    </>
  );
};
CuerpoLista.propTypes = { tp: PropTypes.object.isRequired, reg: PropTypes.object, r: PropTypes.object.isRequired, procesando: PropTypes.bool, A: PropTypes.object.isRequired };

const horaDe = (it) => {
  const d = new Date(it.fecha);
  if (it.sinHora || (d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0)) return "";
  return d.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
};

const FilaDiario = ({ it, A }) => {
  const [edita, setEdita] = useState(false);
  const hora = horaDe(it);
  return (
    <div className="gs-item">
      <span className="gs-item-nombre"><b>{it.nombre}</b>{hora && <small>{hora}</small>}</span>
      <span className="gs-item-precio"><i>Bs</i> {Number(num(it.monto).toFixed(2))}</span>
      <button type="button" className="gs-item-x" onClick={() => setEdita(true)} aria-label={`Editar ${it.nombre}`}><FiEdit2 /></button>
      <button type="button" className="gs-item-x gs-item-x--borrar" onClick={() => A.quitarItem(it)} aria-label={`Eliminar ${it.nombre}`}><FiTrash2 /></button>
      {edita && <HojaProducto titulo="Editar gasto" inicial={it} textoOk="Guardar cambios" precioObligatorio onGuardar={(n, m) => A.editarItem(it, n, parseFloat(m))} onQuitar={() => A.quitarItem(it)} onCerrar={() => setEdita(false)} />}
    </div>
  );
};
FilaDiario.propTypes = { it: PropTypes.object.isRequired, A: PropTypes.object.isRequired };

const ListaDiario = ({ items, A }) => {
  const dias = useMemo(() => {
    const g = {};
    items.forEach(i => { const k = String(i.fecha).slice(0, 10); (g[k] = g[k] || []).push(i); });
    return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0]));
  }, [items]);
  return dias.map(([dia, lista]) => (
    <div key={dia} className="gs-dia">
      <div className="gs-dia-cab"><b>{fechaLarga(`${dia}T12:00:00`)}</b><span>{bs(lista.reduce((a, i) => a + num(i.monto), 0))}</span></div>
      <div className="gs-ticket gs-ticket--sin-total">
        {lista.slice().sort((x, y) => String(y.fecha).localeCompare(String(x.fecha))).map(i => <FilaDiario key={i.id} it={i} A={A} />)}
      </div>
    </div>
  ));
};
ListaDiario.propTypes = { items: PropTypes.array.isRequired, A: PropTypes.object.isRequired };

// Detalle de un mes de retiro personal: solo ver (y borrar) lo anotado, agrupado por día.
const CuerpoDiario = ({ reg, r, A }) => {
  const items = reg?.items || [];
  return (
    <>
      {items.length > 0 ? <Cajas r={r} personal /> : <div className="gs-vacio"><b>Sin gastos este mes</b></div>}
      <ListaDiario items={items} A={A} />
    </>
  );
};
CuerpoDiario.propTypes = { reg: PropTypes.object, r: PropTypes.object.isRequired, A: PropTypes.object.isRequired };

// Producto apuntado: nombre y precio; el lápiz abre la ventana para corregirlo o eliminarlo.
const FilaBorrador = ({ x, falta, onCambiar, onQuitar, mostrarHora, conFecha }) => {
  const [edita, setEdita] = useState(false);
  const tienePrecio = parseFloat(x.monto) > 0;
  const hora = conFecha
    ? `${fechaCorta(`${x.fecha}T12:00:00`)}${x.sinHora ? "" : ` · ${x.hh}:${x.mm}`}`
    : mostrarHora && x.ts ? new Date(x.ts).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" }) : "";
  const quitar = async () => {
    if (await confirmar({ titulo: "¿Eliminar este producto?", mensaje: `${x.nombre}${tienePrecio ? ` · ${bs(x.monto)}` : ""}`, textoOk: "Sí, eliminar", peligro: true })) onQuitar();
  };
  return (
    <div className={`gs-item ${falta && !tienePrecio ? "gs-fila--falta" : ""}`}>
      <span className="gs-item-nombre"><b>{x.nombre}</b>{hora && <small>{hora}</small>}</span>
      <span className={`gs-item-precio ${tienePrecio ? "" : "falta"}`}>{tienePrecio ? <><i>Bs</i> {Number(parseFloat(x.monto).toFixed(2))}</> : "Sin precio"}</span>
      <button type="button" className="gs-item-x" onClick={() => setEdita(true)} aria-label={`Editar ${x.nombre}`}><FiEdit2 /></button>
      <button type="button" className="gs-item-x gs-item-x--borrar" onClick={quitar} aria-label={`Eliminar ${x.nombre}`}><FiTrash2 /></button>
      {edita && <HojaProducto titulo="Editar producto" inicial={x} textoOk="Guardar cambios" conFecha={conFecha} onGuardar={(n, m, ex) => onCambiar({ nombre: n, monto: parseFloat(m) > 0 ? String(parseFloat(m)) : "", ...ex })} onQuitar={quitar} onCerrar={() => setEdita(false)} />}
    </div>
  );
};
FilaBorrador.propTypes = { x: PropTypes.object.isRequired, falta: PropTypes.bool, onCambiar: PropTypes.func.isRequired, onQuitar: PropTypes.func.isRequired, mostrarHora: PropTypes.bool, conFecha: PropTypes.bool };

// Pantalla de entrada de Retiro personal: apuntes rápidos de la compra (se guardan en el celular)
// y, al terminar, "Registrar compra" los guarda de verdad con su fecha y hora.
const CLAVE_BORRADOR = "lpm-gastos-personal-borrador";
const leerBorrador = () => { try { const v = JSON.parse(localStorage.getItem(CLAVE_BORRADOR)); return Array.isArray(v) ? v : []; } catch { return []; } };
const horaAhora = () => new Date().toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });

const PersonalRapido = ({ regHoy, procesando, A }) => {
  const [borrador, setBorrador] = useState(leerBorrador);
  const [apuntando, setApuntando] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [faltan, setFaltan] = useState(false);
  useEffect(() => { try { localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador)); } catch { /* sin espacio */ } }, [borrador]);

  const anadir = (nombre, precio) => {
    const p = parseFloat(precio);
    setBorrador(b => [...b, { id: uid(), nombre, monto: p > 0 ? String(p) : "", ts: new Date().toISOString() }]);
  };
  const cambiar = (id, cambios) => setBorrador(b => b.map(x => x.id === id ? { ...x, ...cambios } : x));
  const quitar = (id) => setBorrador(b => b.filter(x => x.id !== id));
  const totalBorrador = borrador.reduce((a, x) => a + (parseFloat(x.monto) > 0 ? parseFloat(x.monto) : 0), 0);

  const intentarRegistrar = () => {
    const sin = borrador.filter(x => !(parseFloat(x.monto) > 0));
    if (sin.length) { setFaltan(true); toast.error(`Falta el precio de: ${sin.map(x => x.nombre).join(", ")}`); return; }
    setRegistrando(true);
  };
  const confirmar_ = async (fechaHora) => {
    const lista = borrador.map(x => ({ nombre: x.nombre, monto: parseFloat(x.monto), ...fechaHora(x) }));
    if (await A.agregarVarios(lista)) { setBorrador([]); setRegistrando(false); setFaltan(false); }
  };

  const hoy = hoyStr();
  const deHoy = (regHoy?.items || []).filter(i => String(i.fecha).slice(0, 10) === hoy);
  const totalHoy = deHoy.reduce((a, i) => a + num(i.monto), 0);
  const vacio = borrador.length === 0 && deHoy.length === 0;
  return (
    <>
      {borrador.length > 0 && (
        <div className="gs-borrador">
          <div className="gs-ticket">
            {borrador.map(x => <FilaBorrador key={x.id} x={x} falta={faltan} mostrarHora onCambiar={(c) => cambiar(x.id, c)} onQuitar={() => quitar(x.id)} />)}
            <div className="gs-total"><span>Total</span><b>{bs(totalBorrador)}</b></div>
          </div>
          <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando} onClick={intentarRegistrar}><FiCheck /> Registrar compra</button>
        </div>
      )}

      {deHoy.length > 0 && (
        <>
          <div className="gs-trio"><div><small>Hoy llevas gastado</small><b>{bs(totalHoy)}</b></div></div>
          <ListaDiario items={deHoy} A={A} />
        </>
      )}

      {vacio ? (
        <button type="button" className="gs-vacio-grande" onClick={() => setApuntando(true)}>
          <span className="gs-vacio-icono"><FiPlus size={72} /></span>
          <b>Toca para apuntar</b>
          <small>Anota lo que compras, producto por producto</small>
        </button>
      ) : (
        <button type="button" className="gs-fab" onClick={() => setApuntando(true)} aria-label="Apuntar producto"><FiPlus size={28} /></button>
      )}
      {apuntando && <HojaProducto titulo="Apuntar producto" subtitulo={`Hoy · ${horaAhora()}`} textoOk="Confirmar" onGuardar={anadir} onCerrar={() => setApuntando(false)} />}
      {registrando && <HojaRegistrar cantidad={borrador.length} total={totalBorrador} procesando={procesando} onConfirmar={confirmar_} onCerrar={() => setRegistrando(false)} />}
    </>
  );
};
PersonalRapido.propTypes = { regHoy: PropTypes.object, procesando: PropTypes.bool, A: PropTypes.object.isRequired };

// Ventana grande y limpia para apuntar o corregir un producto (con opción de eliminarlo al corregir).
const HojaProducto = ({ titulo, subtitulo, inicial, textoOk, precioObligatorio, conFecha, onGuardar, onQuitar, onCerrar }) => {
  const [nombre, setNombre] = useState(inicial?.nombre || "");
  const [precio, setPrecio] = useState(inicial?.monto ? String(inicial.monto) : "");
  const [fecha, setFecha] = useState(inicial?.fecha || restarDias(1));
  const [sinHora, setSinHora] = useState(inicial?.sinHora ?? true);
  const [hh, setHh] = useState(inicial?.hh || "12");
  const [mm, setMm] = useState(inicial?.mm || "00");
  const dosCifras = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
  const enviar = (e) => {
    e.preventDefault();
    if (!nombre.trim()) { toast.error("Escribe el nombre del producto."); return; }
    if (precioObligatorio && !(parseFloat(precio) > 0)) { toast.error("Escribe el precio."); return; }
    onGuardar(nombre.trim(), precio, conFecha ? { fecha, sinHora, hh, mm } : undefined);
    onCerrar();
  };
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <form className="gs-hoja gs-hoja--grande" onClick={(e) => e.stopPropagation()} onSubmit={enviar} role="dialog" aria-label={titulo} autoComplete="off">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>{titulo}</b>{subtitulo && <small>{subtitulo}</small>}</div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <div className="gs-campo">
          <span className="gs-et">Producto</span>
          <input className="input" type="text" placeholder="Pan, leche, queso..." value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} autoFocus />
        </div>
        <div className="gs-campo">
          <span className="gs-et">Precio {precioObligatorio ? "" : "(puedes ponerlo después)"}</span>
          <CampoBs valor={precio} onCambio={setPrecio} />
        </div>
        {conFecha && (
          <div className="gs-campo">
            <span className="gs-et">¿Qué día fue?</span>
            <SelectorFecha valor={fecha} onCambio={setFecha} />
            <label className="interruptor gs-paga">
              <input type="checkbox" checked={sinHora} onChange={(e) => setSinHora(e.target.checked)} />
              <i /> <span>{sinHora ? "No recuerdo la hora (solo el día)" : "Con hora"}</span>
            </label>
            {!sinHora && (
              <div className="gs-hora-sel">
                <select className="input" value={hh} onChange={(e) => setHh(e.target.value)} aria-label="Hora">{dosCifras.slice(0, 24).map(h => <option key={h} value={h}>{h}</option>)}</select>
                <b>:</b>
                <select className="input" value={mm} onChange={(e) => setMm(e.target.value)} aria-label="Minutos">{dosCifras.map(m => <option key={m} value={m}>{m}</option>)}</select>
              </div>
            )}
          </div>
        )}
        <div className="gs-pie">
          <button type="submit" className="btn btn--primario btn--bloque gs-guardar"><FiCheck /> {textoOk}</button>
          {onQuitar && <button type="button" className="gs-eliminar" onClick={() => { onCerrar(); onQuitar(); }}><FiTrash2 /> Eliminar</button>}
        </div>
      </form>
    </div>
  );
};
HojaProducto.propTypes = { titulo: PropTypes.string.isRequired, subtitulo: PropTypes.string, inicial: PropTypes.object, textoOk: PropTypes.string.isRequired, precioObligatorio: PropTypes.bool, conFecha: PropTypes.bool, onGuardar: PropTypes.func.isRequired, onQuitar: PropTypes.func, onCerrar: PropTypes.func.isRequired };

// Pantalla para pasar una compra de días atrás: se elige el día (y la hora, si se recuerda) y se apuntan los productos.
const PaginaOtroDia = ({ procesando, A, onTerminar }) => {
  const [lista, setLista] = useState([]);
  const [apuntando, setApuntando] = useState(false);
  const [faltan, setFaltan] = useState(false);
  const [ultima, setUltima] = useState({ fecha: restarDias(1), sinHora: true, hh: "12", mm: "00" }); // la próxima propone la misma fecha
  const total = lista.reduce((a, x) => a + (parseFloat(x.monto) > 0 ? parseFloat(x.monto) : 0), 0);
  const anadir = (nombre, precio, ex) => {
    const p = parseFloat(precio);
    setLista(l => [...l, { id: uid(), nombre, monto: p > 0 ? String(p) : "", ...ex }]);
    setUltima(ex);
  };
  const guardar = async () => {
    if (lista.some(x => !(parseFloat(x.monto) > 0))) { setFaltan(true); toast.error("Falta el precio de algún producto."); return; }
    const iso = (x) => (x.sinHora ? new Date(`${x.fecha}T12:00:00`).toISOString() : new Date(`${x.fecha}T${x.hh}:${x.mm}:00`).toISOString());
    if (await A.agregarVarios(lista.map(x => ({ nombre: x.nombre, monto: parseFloat(x.monto), iso: iso(x), sinHora: x.sinHora })))) onTerminar();
  };
  const ordenada = lista.slice().sort((x, y) => `${y.fecha}${y.sinHora ? "" : y.hh + y.mm}`.localeCompare(`${x.fecha}${x.sinHora ? "" : x.hh + x.mm}`));
  return (
    <>
      {lista.length === 0 ? (
        <button type="button" className="gs-vacio-grande" onClick={() => setApuntando(true)}>
          <span className="gs-vacio-icono"><FiPlus size={72} /></span>
          <b>Toca para apuntar</b>
          <small>Cada producto lleva su propio día</small>
        </button>
      ) : (
        <>
          <div className="gs-ticket">
            {ordenada.map(x => <FilaBorrador key={x.id} x={x} falta={faltan} conFecha onCambiar={(c) => setLista(l => l.map(y => y.id === x.id ? { ...y, ...c } : y))} onQuitar={() => setLista(l => l.filter(y => y.id !== x.id))} />)}
            <div className="gs-total"><span>Total</span><b>{bs(total)}</b></div>
          </div>
          <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando} onClick={guardar}>{procesando ? "Guardando..." : <><FiCheck /> Guardar compra</>}</button>
          <button type="button" className="gs-fab" onClick={() => setApuntando(true)} aria-label="Apuntar producto"><FiPlus size={28} /></button>
        </>
      )}
      {apuntando && <HojaProducto titulo="Apuntar producto" subtitulo="Compra de otro día" textoOk="Confirmar" conFecha inicial={ultima} onGuardar={anadir} onCerrar={() => setApuntando(false)} />}
    </>
  );
};
PaginaOtroDia.propTypes = { procesando: PropTypes.bool, A: PropTypes.object.isRequired, onTerminar: PropTypes.func.isRequired };

// Elegir con qué fecha y hora se guarda la compra.
const HojaRegistrar = ({ cantidad, total, procesando, onConfirmar, onCerrar }) => {
  const [modo, setModo] = useState("anotado"); // "anotado" = cada producto con la hora en que se apuntó
  const [fecha, setFecha] = useState(hoyStr());
  const [sinHora, setSinHora] = useState(false);
  const ahora = new Date();
  const [hh, setHh] = useState(String(ahora.getHours()).padStart(2, "0"));
  const [mm, setMm] = useState(String(ahora.getMinutes()).padStart(2, "0"));
  const guardar = () => onConfirmar((x) => {
    if (modo === "anotado") return { iso: x.ts, sinHora: false };
    if (sinHora) return { iso: new Date(`${fecha}T12:00:00`).toISOString(), sinHora: true };
    return { iso: new Date(`${fecha}T${hh}:${mm}:00`).toISOString(), sinHora: false };
  });
  const dosCifras = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <div className="gs-hoja gs-hoja--alta" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Registrar compra">
        <div className="gs-hoja-cab">
          <div className="gs-hoja-tit"><b>Registrar compra</b><small>{cantidad} {cantidad === 1 ? "producto" : "productos"} · {bs(total)}</small></div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button>
        </div>
        <span className="gs-et">¿Con qué fecha y hora?</span>
        <div className="gs-opciones">
          <button type="button" className={`gs-opcion ${modo === "anotado" ? "activo" : ""}`} onClick={() => setModo("anotado")}>
            <b>Como lo apunté</b><small>Cada producto con la hora en que lo apuntaste</small>
          </button>
          <button type="button" className={`gs-opcion ${modo === "otra" ? "activo" : ""}`} onClick={() => setModo("otra")}>
            <b>Elegir fecha y hora</b><small>Si lo estás pasando después</small>
          </button>
        </div>
        {modo === "otra" && (
          <>
            <SelectorFecha valor={fecha} onCambio={setFecha} />
            <label className="interruptor gs-paga">
              <input type="checkbox" checked={sinHora} onChange={(e) => setSinHora(e.target.checked)} />
              <i /> <span>{sinHora ? "Sin hora (solo la fecha)" : "Con hora"}</span>
            </label>
            {!sinHora && (
              <div className="gs-hora-sel">
                <select className="input" value={hh} onChange={(e) => setHh(e.target.value)} aria-label="Hora">{dosCifras.slice(0, 24).map(h => <option key={h} value={h}>{h}</option>)}</select>
                <b>:</b>
                <select className="input" value={mm} onChange={(e) => setMm(e.target.value)} aria-label="Minutos">{dosCifras.map(m => <option key={m} value={m}>{m}</option>)}</select>
              </div>
            )}
          </>
        )}
        <button type="button" className="btn btn--primario btn--bloque gs-guardar" disabled={procesando} onClick={guardar}>{procesando ? "Guardando..." : <><FiCheck /> Guardar {cantidad === 1 ? "gasto" : "compra"}</>}</button>
      </div>
    </div>
  );
};
HojaRegistrar.propTypes = { cantidad: PropTypes.number.isRequired, total: PropTypes.number.isRequired, procesando: PropTypes.bool, onConfirmar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

export default GastosYResultados;
