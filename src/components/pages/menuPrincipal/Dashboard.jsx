import { pagosDe } from "../../utils/gastosModelo";
import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect, useMemo } from "react";
import { useRefrescar } from "../../utils/useRefrescar";
import { db } from "../../../firebase";
import { collection, getDocs, query, where, Timestamp } from "firebase/firestore";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { FiTrendingUp, FiTrendingDown, FiAlertTriangle, FiRefreshCw, FiShoppingBag, FiTag, FiFileText, FiDollarSign, FiCalendar } from "react-icons/fi";
import { MdQrCodeScanner } from "react-icons/md";
import { LuCrown } from "react-icons/lu";
import SelectorFecha from "../../utils/SelectorFecha";
import { hoyStr, restarDias, fechaCorta } from "../../utils/fechas";
import toast from "react-hot-toast";
import "./Gastos.css";
import "./Resumen.css";

const PERIODOS = [
  { id: "hoy", etiqueta: "Hoy" },
  { id: "7d", etiqueta: "7 días" },
  { id: "mes", etiqueta: "Mes" },
  { id: "rango", etiqueta: "Fechas" }
];

const aFecha = (str) => { const [a, m, d] = str.split("-").map(Number); return new Date(a, m - 1, d, 0, 0, 0, 0); };
const inicioPeriodo = (periodo, desdeStr) => {
  if (periodo === "rango") return aFecha(desdeStr);
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (periodo === "7d") d.setDate(d.getDate() - 6);
  if (periodo === "mes") d.setDate(1);
  return d;
};
// Final (exclusivo): el día siguiente al último día; sin límite si no es un rango
const finPeriodo = (periodo, hastaStr) => {
  if (periodo !== "rango") return null;
  const d = aFecha(hastaStr);
  d.setDate(d.getDate() + 1);
  return d;
};

const claveDia = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;

const bs = (n) => `Bs ${(Number(n) || 0).toFixed(2)}`;

const Dashboard = () => {
  const [periodo, setPeriodo] = useState("hoy");
  const [desdeStr, setDesdeStr] = useState(restarDias(6));
  const [hastaStr, setHastaStr] = useState(hoyStr());
  const [ventas, setVentas] = useState([]);
  const [gastos, setGastos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargar = async (p = periodo) => {
    setCargando(true);
    try {
      const desde = Timestamp.fromDate(inicioPeriodo(p, desdeStr));
      const fin = finPeriodo(p, hastaStr);
      const filtros = [where("fecha", ">=", desde), ...(fin ? [where("fecha", "<", Timestamp.fromDate(fin))] : [])];
      const [ventasSnap, gastosSnap, invSnap] = await Promise.all([
        getDocs(query(collection(db, "ventas"), ...filtros)),
        getDocs(collection(db, "gastos_operativos")),
        getDocs(collection(db, "inventario"))
      ]);
      setVentas(ventasSnap.docs.map(d => {
        const data = d.data();
        return { id: d.id, ...data, fecha: data.fecha?.toDate ? data.fecha.toDate() : new Date(data.fecha) };
      }));
      setGastos(gastosSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      setProductos(invSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (error) {
      console.error(error);
      toast.error("No se pudo cargar el resumen.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar(periodo);
  }, [periodo, desdeStr, hastaStr]);
  useRefrescar(() => cargar(periodo));

  const r = useMemo(() => {
    const desde = inicioPeriodo(periodo, desdeStr);
    const fin = finPeriodo(periodo, hastaStr);
    const vendido = ventas.reduce((a, v) => a + (v.total || 0), 0);
    const costo = ventas.reduce((a, v) => a + (v.costoTotal || 0), 0);
    const gananciaBruta = vendido - costo;

    const gastosPagados = gastos
      .filter(g => !g.personal)
      .flatMap(pagosDe)
      .filter(p => p.fecha && new Date(p.fecha) >= desde && (!fin || new Date(p.fecha) < fin))
      .reduce((a, p) => a + p.monto, 0);
    const gananciaNeta = gananciaBruta - gastosPagados;

    const efectivo = ventas.reduce((a, v) => a + Math.max(0, (v.montoEfectivo || 0) - (v.cambioEntregado || 0)), 0);
    const qr = ventas.reduce((a, v) => a + (v.montoQR || 0), 0);

    // Productos más vendidos (en unidades sueltas)
    const porProducto = {};
    ventas.forEach(v => (v.articulos || []).forEach(a => {
      const u = (a.cantidad || 0) * (a.unidadesPorVenta || 1);
      const fila = porProducto[a.id] || { id: a.id, nombre: a.nombre, unidades: 0, monto: 0 };
      fila.unidades += u;
      fila.monto += a.subtotal || 0;
      porProducto[a.id] = fila;
    }));
    const top = Object.values(porProducto).sort((a, b) => b.unidades - a.unidades).slice(0, 10).map(t => ({ ...t, foto: productos.find(p => p.id === t.id)?.fotoUrl || "" }));

    // Ventas por día para el gráfico
    const dias = {};
    const cursor = new Date(desde);
    const hoy = fin ? new Date(fin.getTime() - 1) : new Date();
    while (cursor <= hoy) {
      dias[claveDia(cursor)] = { dia: String(cursor.getDate()).padStart(2, "0"), total: 0 };
      cursor.setDate(cursor.getDate() + 1);
    }
    ventas.forEach(v => {
      const k = claveDia(v.fecha);
      if (dias[k]) dias[k].total += v.total || 0;
    });

    const bajos = productos
      .filter(p => Number(p.stockUnidades) <= Number(p.stockMinimo ?? 5))
      .sort((a, b) => Number(a.stockUnidades) - Number(b.stockUnidades));

    const valorCosto = productos.reduce((a, p) => a + (Number(p.costoUnitario) || 0) * (Number(p.stockUnidades) || 0), 0);
    const valorVenta = productos.reduce((a, p) => a + (Number(p.precioVenta) || 0) * (Number(p.stockUnidades) || 0), 0);

    return {
      vendido, costo, gananciaBruta, gastosPagados, gananciaNeta, efectivo, qr, top,
      grafico: Object.values(dias), bajos, valorCosto, valorVenta,
      cantidadVentas: ventas.length,
      ticket: ventas.length ? vendido / ventas.length : 0
    };
  }, [ventas, gastos, productos, periodo, desdeStr, hastaStr]);

  const ganando = r.gananciaNeta >= 0;
  const ultimas = [...ventas].sort((a, b) => b.fecha - a.fecha).slice(0, 8);

  return (
    <div className="resumen">
      <div className={`resumen-hero ${cargando ? "" : ganando ? "gana" : "pierde"}`}>
        <div className="resumen-hero-cab">
          <div className="resumen-hero-tit">
            <span className="resumen-hero-ico">{ganando ? <FiTrendingUp /> : <FiTrendingDown />}</span>
            <div><h3>Resumen</h3><p>{periodo === "rango" ? `${fechaCorta(aFecha(desdeStr))} – ${fechaCorta(aFecha(hastaStr))}` : { hoy: "Cómo va hoy", "7d": "Últimos 7 días", mes: "Este mes" }[periodo]}</p></div>
          </div>
          <button type="button" className="resumen-refrescar" onClick={() => cargar()} aria-label="Actualizar"><FiRefreshCw /></button>
        </div>
        {!cargando && (
          <div className="resumen-hero-gana">
            <small>{ganando ? "Ganando" : "Perdiendo"}</small>
            <b>{bs(r.gananciaNeta)}</b>
          </div>
        )}
        <div className="resumen-periodos">
          {PERIODOS.map(p => (
            <button key={p.id} className={periodo === p.id ? "activo" : ""} onClick={() => setPeriodo(p.id)}>{p.id === "rango" && <FiCalendar />}{p.etiqueta}</button>
          ))}
        </div>
        {periodo === "rango" && (
          <div className="resumen-rango">
            <label><small>Desde</small><SelectorFecha libre valor={desdeStr} onCambio={(v) => { setDesdeStr(v); if (v > hastaStr) setHastaStr(v); }} /></label>
            <label><small>Hasta</small><SelectorFecha libre valor={hastaStr} onCambio={(v) => { setHastaStr(v > hoyStr() ? hoyStr() : v); if (v < desdeStr) setDesdeStr(v); }} /></label>
          </div>
        )}
      </div>

      {cargando ? (
        <PantallaCarga enLinea />
      ) : (
        <>
          <div className="resumen-tarjetas">
            <div className="resumen-tarjeta resumen-t--grande">
              <i className="resumen-ico"><FiShoppingBag /></i>
              <span>Vendido</span>
              <strong>{bs(r.vendido)}</strong>
              <small>{r.cantidadVentas} {r.cantidadVentas === 1 ? "venta" : "ventas"}</small>
            </div>
            <div className="resumen-tarjeta resumen-t--c2">
              <i className="resumen-ico"><FiTag /></i>
              <span>Costo</span>
              <strong>{bs(r.costo)}</strong>
            </div>
            <div className="resumen-tarjeta resumen-t--c2">
              <i className="resumen-ico verde"><FiTrendingUp /></i>
              <span>Ganancia</span>
              <strong>{bs(r.gananciaBruta)}</strong>
            </div>
            <div className="resumen-tarjeta resumen-t--c2">
              <i className="resumen-ico rojo"><FiFileText /></i>
              <span>Gastos</span>
              <strong>{bs(r.gastosPagados)}</strong>
            </div>
            <div className="resumen-tarjeta resumen-t--c3">
              <i className="resumen-ico verde"><FiDollarSign /></i>
              <span>Efectivo</span>
              <strong>{bs(r.efectivo)}</strong>
            </div>
            <div className="resumen-tarjeta resumen-t--c3">
              <i className="resumen-ico rosa"><MdQrCodeScanner /></i>
              <span>QR</span>
              <strong>{bs(r.qr)}</strong>
            </div>
          </div>

          {periodo !== "hoy" && (
            <section className="resumen-bloque">
              <h3>Ventas por día</h3>
              <div className="resumen-grafico">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={r.grafico}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                    <XAxis dataKey="dia" stroke="#8BA1B7" fontSize={12} />
                    <YAxis stroke="#8BA1B7" fontSize={12} width={40} />
                    <Tooltip formatter={(v) => bs(v)} labelFormatter={(d) => `Día ${d}`} contentStyle={{ background: "#0A0E17", border: "1px solid #00E5FF" }} />
                    <Bar dataKey="total" fill="#00E5FF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          <section className="resumen-bloque">
            <h3>Lo más vendido · Top 10</h3>
            {r.top.length === 0 ? (
              <p className="resumen-vacio">Aún no hay ventas en este período.</p>
            ) : (
              <>
                <div className="resumen-podio">
                  {[1, 0, 2].filter(i => r.top[i]).map(i => {
                    const t = r.top[i];
                    return (
                      <div key={t.id || i} className={`resumen-podio-item puesto-${i + 1}`}>
                        {i === 0 && <LuCrown className="resumen-corona" />}
                        <span className="resumen-podio-foto">{t.foto ? <img src={t.foto} alt="" /> : <FiShoppingBag />}<i>{i + 1}</i></span>
                        <b className="resumen-podio-nombre">{t.nombre}</b>
                        <small>{t.unidades} u.</small>
                        <strong>{bs(t.monto)}</strong>
                      </div>
                    );
                  })}
                </div>
                {r.top.slice(3).map((t, i) => (
                  <div key={(t.id || "") + i} className="resumen-fila">
                    <span className="resumen-pos resumen-pos--gris">{i + 4}</span>
                    <span className="resumen-nombre">{t.nombre}</span>
                    <span>{t.unidades} u.</span>
                    <strong>{bs(t.monto)}</strong>
                  </div>
                ))}
              </>
            )}
          </section>

          <section className="resumen-bloque">
            <h3><FiAlertTriangle /> Para pedir ({r.bajos.length})</h3>
            {r.bajos.length === 0 ? (
              <p className="resumen-vacio">Todo el stock está bien.</p>
            ) : (
              r.bajos.map(p => (
                <div key={p.id} className="resumen-fila">
                  <span className="resumen-nombre">{p.nombre}{p.presentacion ? ` · ${p.presentacion}` : ""}</span>
                  <span className={Number(p.stockUnidades) <= 0 ? "resumen-agotado" : "resumen-bajo"}>
                    {Number(p.stockUnidades) <= 0 ? "Agotado" : `Quedan ${p.stockUnidades}`}
                  </span>
                </div>
              ))
            )}
          </section>

          {periodo === "hoy" && (
            <section className="resumen-bloque">
              <h3>Ventas de hoy</h3>
              {ultimas.length === 0 ? (
                <p className="resumen-vacio">Todavía no hay ventas hoy.</p>
              ) : (
                ultimas.map(v => (
                  <div key={v.id} className="resumen-fila">
                    <span>{v.fecha.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" })}</span>
                    <span className="resumen-nombre">{(v.articulos || []).map(a => `${a.cantidad}× ${a.nombre}`).join(", ")}</span>
                    <strong>{bs(v.total)}</strong>
                  </div>
                ))
              )}
            </section>
          )}

          <section className="resumen-bloque">
            <h3>Inventario</h3>
            <div className="resumen-fila"><span className="resumen-nombre">Productos registrados</span><strong>{productos.length}</strong></div>
            <div className="resumen-fila"><span className="resumen-nombre">Vale a costo</span><strong>{bs(r.valorCosto)}</strong></div>
            <div className="resumen-fila"><span className="resumen-nombre">Vale a precio de venta</span><strong>{bs(r.valorVenta)}</strong></div>
          </section>
        </>
      )}
    </div>
  );
};

export default Dashboard;
