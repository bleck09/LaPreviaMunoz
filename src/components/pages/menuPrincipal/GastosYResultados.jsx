import React, { useState, useEffect } from "react";
import PropTypes from "prop-types";
import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import toast from "react-hot-toast";
import {
  FiHome, FiZap, FiDroplet, FiWind, FiWifi, FiUsers, FiTruck, FiTool, FiFileText, FiUser, FiMoreHorizontal,
  FiChevronLeft, FiChevronRight, FiPlus, FiCheck, FiEdit2, FiTrash2, FiX
} from "react-icons/fi";
import { db } from "../../../firebase";
import PantallaCarga from "../../utils/PantallaCarga";
import { confirmar } from "../../utils/Confirmar";
import { useRefrescar } from "../../utils/useRefrescar";
import "./Gastos.css";

// Gastos propios de una licorería. "Retiro personal" NO cuenta como gasto del negocio: se anota aparte
// para que la ganancia del Resumen no se distorsione.
const TIPOS = [
  { id: "alquiler", etiqueta: "Alquiler", Icono: FiHome },
  { id: "luz", etiqueta: "Luz", Icono: FiZap },
  { id: "agua", etiqueta: "Agua", Icono: FiDroplet },
  { id: "gas", etiqueta: "Gas", Icono: FiWind },
  { id: "internet", etiqueta: "Internet / Teléfono", Icono: FiWifi },
  { id: "sueldos", etiqueta: "Sueldos", Icono: FiUsers },
  { id: "transporte", etiqueta: "Transporte / Flete", Icono: FiTruck },
  { id: "mantenimiento", etiqueta: "Mantenimiento", Icono: FiTool },
  { id: "impuestos", etiqueta: "Impuestos / Licencias", Icono: FiFileText },
  { id: "personal", etiqueta: "Retiro personal", Icono: FiUser, personal: true },
  { id: "otro", etiqueta: "Otro", Icono: FiMoreHorizontal }
];
const tipoDe = (id) => TIPOS.find(t => t.id === id) || TIPOS[TIPOS.length - 1];
const bs = (n) => `Bs ${Number(n || 0).toFixed(2)}`;
const mesActual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const moverMes = (mes, delta) => { const [a, m] = mes.split("-").map(Number); const d = new Date(a, m - 1 + delta, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const nombreMes = (mes) => { const [a, m] = mes.split("-").map(Number); const t = new Date(a, m - 1, 1).toLocaleDateString("es-BO", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };

const GastosYResultados = () => {
  const [gastos, setGastos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [mes, setMes] = useState(mesActual());
  const [hoja, setHoja] = useState(null); // "nuevo" | { gasto } para editar el monto
  const [menu, setMenu] = useState(null); // gasto con opciones abiertas
  const usuario = getAuth().currentUser;

  const cargar = async () => {
    try {
      const snap = await getDocs(collection(db, "gastos_operativos"));
      const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      lista.sort((a, b) => new Date(b.fechaRegistro) - new Date(a.fechaRegistro));
      setGastos(lista);
    } catch {
      toast.error("No se pudieron cargar los gastos.");
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { cargar(); }, []);
  useRefrescar(cargar);

  const delMes = gastos.filter(g => g.mesServicio === mes || (!g.mesServicio && g.fechaRegistro?.startsWith(mes)));
  const negocio = delMes.filter(g => !g.personal);
  const pagado = negocio.filter(g => g.estado === "Pagado").reduce((a, g) => a + (Number(g.monto) || 0), 0);
  const porPagar = negocio.filter(g => g.estado !== "Pagado").reduce((a, g) => a + (Number(g.monto) || 0), 0);
  const personal = delMes.filter(g => g.personal).reduce((a, g) => a + (Number(g.monto) || 0), 0);

  const quien = () => usuario?.displayName || usuario?.email || "Usuario";

  const guardarNuevo = async ({ tipo, nombre, monto, mesServicio, yaPagado }) => {
    const t = tipoDe(tipo);
    const concepto = tipo === "otro" ? (nombre.trim() || "Otro gasto") : t.etiqueta;
    const ahora = new Date().toISOString();
    setProcesando(true);
    try {
      await addDoc(collection(db, "gastos_operativos"), {
        concepto, tipo, personal: Boolean(t.personal), mesServicio, monto, fechaRegistro: ahora,
        estado: yaPagado ? "Pagado" : "Pendiente",
        ...(yaPagado ? { fechaPago: ahora, pagadoPor: quien() } : {})
      });
      if (yaPagado) {
        await addDoc(collection(db, "movimientos_financieros"), {
          tipo: t.personal ? "Egreso - Retiro personal" : "Egreso - Operativo",
          concepto: `${concepto} (${mesServicio})`, totalPagado: monto, fecha: ahora, registradoPor: quien()
        });
      }
      toast.success(yaPagado ? "Gasto registrado y pagado" : "Gasto guardado como pendiente");
      setHoja(null);
      cargar();
    } catch {
      toast.error("No se pudo guardar el gasto.");
    } finally {
      setProcesando(false);
    }
  };

  const pagar = async (g) => {
    setMenu(null);
    if (!(await confirmar({ titulo: "¿Marcar como pagado?", mensaje: `${g.concepto} · ${bs(g.monto)}`, textoOk: "Sí, ya se pagó" }))) return;
    setProcesando(true);
    try {
      const ahora = new Date().toISOString();
      await updateDoc(doc(db, "gastos_operativos", g.id), { estado: "Pagado", fechaPago: ahora, pagadoPor: quien() });
      await addDoc(collection(db, "movimientos_financieros"), {
        tipo: g.personal ? "Egreso - Retiro personal" : "Egreso - Operativo",
        concepto: `Pago de ${g.concepto} (${g.mesServicio})`, totalPagado: g.monto, fecha: ahora, registradoPor: quien()
      });
      toast.success("Pago registrado");
      cargar();
    } catch {
      toast.error("No se pudo registrar el pago.");
    } finally {
      setProcesando(false);
    }
  };

  const cambiarMonto = async (g, monto) => {
    setProcesando(true);
    try {
      await updateDoc(doc(db, "gastos_operativos", g.id), { monto });
      toast.success("Monto actualizado");
      setHoja(null);
      cargar();
    } catch {
      toast.error("No se pudo actualizar.");
    } finally {
      setProcesando(false);
    }
  };

  const eliminar = async (g) => {
    setMenu(null);
    if (!(await confirmar({ titulo: "¿Eliminar este gasto?", mensaje: `${g.concepto} · ${bs(g.monto)}. No se puede deshacer.`, textoOk: "Sí, eliminar", peligro: true }))) return;
    try {
      await deleteDoc(doc(db, "gastos_operativos", g.id));
      toast.success("Gasto eliminado");
      cargar();
    } catch {
      toast.error("No se pudo eliminar.");
    }
  };

  if (cargando) return <PantallaCarga enLinea />;

  return (
    <div className="gs">
      <div className="gs-mes">
        <button type="button" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior"><FiChevronLeft /></button>
        <strong>{nombreMes(mes)}</strong>
        <button type="button" onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente"><FiChevronRight /></button>
      </div>

      <div className="gs-resumen">
        <div className="gs-caja gs-pagado"><small>Pagado</small><b>{bs(pagado)}</b></div>
        <div className="gs-caja gs-pendiente"><small>Por pagar</small><b>{bs(porPagar)}</b></div>
      </div>
      {personal > 0 && <p className="gs-personal">Retiros personales este mes: <b>{bs(personal)}</b> (no cuentan como gasto del negocio)</p>}

      {delMes.length === 0 ? (
        <div className="gs-vacio">
          <FiFileText size={42} />
          <b>No hay gastos en {nombreMes(mes).toLowerCase()}</b>
          <small>Toca + para anotar luz, agua, alquiler y otros pagos.</small>
        </div>
      ) : (
        <div className="gs-lista">
          {delMes.map(g => {
            const t = tipoDe(g.tipo);
            const pagadoOk = g.estado === "Pagado";
            return (
              <button type="button" key={g.id} className={`gs-card ${pagadoOk ? "pagado" : "pendiente"}`} onClick={() => setMenu(g)}>
                <span className="gs-ico"><t.Icono /></span>
                <span className="gs-info">
                  <b>{g.concepto}</b>
                  <small>{g.personal ? "Retiro personal" : pagadoOk ? `Pagado${g.fechaPago ? ` el ${new Date(g.fechaPago).toLocaleDateString("es-BO", { day: "numeric", month: "short" })}` : ""}` : "Pendiente de pago"}</small>
                </span>
                <span className="gs-monto">
                  <b>{bs(g.monto)}</b>
                  <em>{pagadoOk ? <><FiCheck /> Pagado</> : "Pendiente"}</em>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <button type="button" className="gs-fab" onClick={() => setHoja("nuevo")} aria-label="Nuevo gasto"><FiPlus size={28} /></button>

      {menu && (
        <div className="gs-fondo" onClick={() => setMenu(null)}>
          <div className="gs-hoja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Opciones del gasto">
            <div className="gs-hoja-cab"><b>{menu.concepto}</b><span>{bs(menu.monto)}</span></div>
            <div className="gs-acciones">
              {menu.estado !== "Pagado" && <button type="button" className="gs-ok" onClick={() => pagar(menu)} disabled={procesando}><FiCheck /> Marcar como pagado</button>}
              {menu.estado !== "Pagado" && <button type="button" onClick={() => { setHoja({ gasto: menu }); setMenu(null); }}><FiEdit2 /> Cambiar monto</button>}
              <button type="button" className="gs-peligro" onClick={() => eliminar(menu)}><FiTrash2 /> Eliminar</button>
            </div>
          </div>
        </div>
      )}

      {hoja === "nuevo" && <FormNuevo mesInicial={mes} guardando={procesando} onGuardar={guardarNuevo} onCerrar={() => setHoja(null)} />}
      {hoja?.gasto && <FormMonto gasto={hoja.gasto} guardando={procesando} onGuardar={(m) => cambiarMonto(hoja.gasto, m)} onCerrar={() => setHoja(null)} />}
    </div>
  );
};

const FormNuevo = ({ mesInicial, guardando, onGuardar, onCerrar }) => {
  const [tipo, setTipo] = useState("luz");
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  const [mesServicio, setMesServicio] = useState(mesInicial);
  const [yaPagado, setYaPagado] = useState(false);
  const enviar = (e) => {
    e.preventDefault();
    const m = parseFloat(monto);
    if (!(m > 0)) { toast.error("Escribe cuánto fue."); return; }
    onGuardar({ tipo, nombre, monto: m, mesServicio, yaPagado });
  };
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <form className="gs-hoja gs-hoja--alta" onClick={(e) => e.stopPropagation()} onSubmit={enviar} role="dialog" aria-label="Nuevo gasto" autoComplete="off">
        <div className="gs-hoja-cab"><b>Nuevo gasto</b><button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button></div>

        <span className="gs-et">¿Qué pagaste?</span>
        <div className="gs-tipos">
          {TIPOS.map(t => (
            <button type="button" key={t.id} className={`gs-tipo ${tipo === t.id ? "activo" : ""}`} onClick={() => setTipo(t.id)}>
              <t.Icono /><span>{t.etiqueta}</span>
            </button>
          ))}
        </div>
        {tipo === "otro" && <input className="input" type="text" placeholder="¿Qué gasto es?" value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} />}

        <span className="gs-et">Monto</span>
        <div className="con-bs"><input type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" value={monto} onChange={(e) => setMonto(e.target.value)} autoFocus aria-label="Monto" /></div>

        <span className="gs-et">Mes al que corresponde</span>
        <div className="gs-mes gs-mes--chico">
          <button type="button" onClick={() => setMesServicio(moverMes(mesServicio, -1))} aria-label="Mes anterior"><FiChevronLeft /></button>
          <strong>{nombreMes(mesServicio)}</strong>
          <button type="button" onClick={() => setMesServicio(moverMes(mesServicio, 1))} aria-label="Mes siguiente"><FiChevronRight /></button>
        </div>

        <label className="interruptor gs-paga">
          <input type="checkbox" checked={yaPagado} onChange={(e) => setYaPagado(e.target.checked)} />
          <i /> <span>{yaPagado ? "Ya está pagado" : "Todavía no se pagó"}</span>
        </label>

        <button type="submit" className="btn btn--primario btn--bloque gs-guardar" disabled={guardando}>{guardando ? "Guardando..." : <><FiCheck /> Guardar</>}</button>
      </form>
    </div>
  );
};
FormNuevo.propTypes = { mesInicial: PropTypes.string.isRequired, guardando: PropTypes.bool, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

const FormMonto = ({ gasto, guardando, onGuardar, onCerrar }) => {
  const [monto, setMonto] = useState(String(gasto.monto));
  return (
    <div className="gs-fondo" onClick={onCerrar}>
      <form className="gs-hoja" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); const m = parseFloat(monto); if (m > 0) onGuardar(m); else toast.error("Escribe un monto válido."); }} role="dialog" aria-label="Cambiar monto">
        <div className="gs-hoja-cab"><b>{gasto.concepto}</b><button type="button" onClick={onCerrar} aria-label="Cerrar"><FiX /></button></div>
        <span className="gs-et">Nuevo monto</span>
        <div className="con-bs"><input type="number" inputMode="decimal" step="0.01" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} autoFocus aria-label="Monto" /></div>
        <button type="submit" className="btn btn--primario btn--bloque gs-guardar" disabled={guardando}>{guardando ? "Guardando..." : <><FiCheck /> Guardar</>}</button>
      </form>
    </div>
  );
};
FormMonto.propTypes = { gasto: PropTypes.object.isRequired, guardando: PropTypes.bool, onGuardar: PropTypes.func.isRequired, onCerrar: PropTypes.func.isRequired };

export default GastosYResultados;
