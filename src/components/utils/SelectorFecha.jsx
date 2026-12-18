import React, { useState } from "react";
import PropTypes from "prop-types";
import { FiChevronLeft, FiChevronRight, FiCalendar } from "react-icons/fi";
import { MESES, hoyStr, restarDias, DIAS_LIBRES, DIAS_MAXIMO } from "./fechas";

// Calendario propio (el del navegador se sale de la pantalla en el celular). No permite fechas futuras.
const SelectorFecha = ({ valor, onCambio, libre }) => {
  const [abierto, setAbierto] = useState(false);
  const [ampliado, setAmpliado] = useState(false);
  const minimo = libre ? "0000-01-01" : restarDias(ampliado ? DIAS_MAXIMO : DIAS_LIBRES);
  const [a, m, d] = valor.split("-").map(Number);
  const [vista, setVista] = useState({ a, m: m - 1 });
  const hoy = hoyStr();
  const primero = new Date(vista.a, vista.m, 1);
  const vacios = (primero.getDay() + 6) % 7; // semana desde lunes
  const dias = new Date(vista.a, vista.m + 1, 0).getDate();
  const mover = (delta) => { const f = new Date(vista.a, vista.m + delta, 1); setVista({ a: f.getFullYear(), m: f.getMonth() }); };
  const futuroMes = new Date(vista.a, vista.m + 1, 1) > new Date();
  const ultimoAnterior = `${new Date(vista.a, vista.m, 0).getFullYear()}-${String(new Date(vista.a, vista.m, 0).getMonth() + 1).padStart(2, "0")}-${String(new Date(vista.a, vista.m, 0).getDate()).padStart(2, "0")}`;
  const hora = new Date().toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
  const texto = valor === hoy ? (libre ? "Hoy" : `Hoy · ${hora}`) : `${d} de ${MESES[m - 1].toLowerCase()} de ${a}`;
  return (
    <div className="gs-fecha">
      <button type="button" className="gs-fecha-btn" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
        <span>{texto}</span><FiCalendar />
      </button>
      {abierto && (
        <div className="gs-cal">
          <div className="gs-cal-cab">
            <button type="button" onClick={() => mover(-1)} disabled={ultimoAnterior < minimo} aria-label="Mes anterior"><FiChevronLeft /></button>
            <b>{MESES[vista.m]} {vista.a}</b>
            <button type="button" onClick={() => mover(1)} disabled={futuroMes} aria-label="Mes siguiente"><FiChevronRight /></button>
          </div>
          <div className="gs-cal-sem">{["L", "M", "M", "J", "V", "S", "D"].map((x, i) => <span key={i}>{x}</span>)}</div>
          <div className="gs-cal-dias">
            {Array.from({ length: vacios }, (_, i) => <i key={`v${i}`} />)}
            {Array.from({ length: dias }, (_, i) => {
              const f = `${vista.a}-${String(vista.m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
              return <button type="button" key={f} disabled={f > hoy || f < minimo} className={`${f === valor ? "sel" : ""} ${f === hoy ? "hoy" : ""}`} onClick={() => { onCambio(f); setAbierto(false); }}>{i + 1}</button>;
            })}
          </div>
          {libre ? null : !ampliado
            ? <button type="button" className="gs-cal-mas" onClick={() => setAmpliado(true)}>¿Más de {DIAS_LIBRES} días atrás? Habilitar fechas anteriores</button>
            : <p className="gs-cal-aviso">Fechas habilitadas hasta {DIAS_MAXIMO} días atrás. Bajo tu responsabilidad: cambia los cálculos de esos días.</p>}
        </div>
      )}
    </div>
  );
};
SelectorFecha.propTypes = { valor: PropTypes.string.isRequired, onCambio: PropTypes.func.isRequired, libre: PropTypes.bool };

export default SelectorFecha;
