import { pagosDe } from "../../utils/gastosModelo";
import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect, useMemo } from "react";
import { useRefrescar } from "../../utils/useRefrescar";
import { db } from "../../../firebase";
import { collection, getDocs, query, where, Timestamp } from "firebase/firestore";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { FiTrendingUp, FiTrendingDown, FiAlertTriangle, FiRefreshCw } from "react-icons/fi";
import toast from "react-hot-toast";
import "./Resumen.css";

const PERIODOS = [
  { id: "hoy", etiqueta: "Hoy" },
  { id: "7d", etiqueta: "7 días" },
  { id: "mes", etiqueta: "Este mes" }
];

const inicioPeriodo = (periodo) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (periodo === "7d") d.setDate(d.getDate() - 6);
  if (periodo === "mes") d.setDate(1);
  return d;
};

const claveDia = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;

const bs = (n) => `Bs ${(Number(n) || 0).toFixed(2)}`;

const Dashboard = () => {
  const [periodo, setPeriodo] = useState("hoy");
  const [ventas, setVentas] = useState([]);
  const [gastos, setGastos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargar = async (p = periodo) => {
    setCargando(true);
    try {
      const desde = Timestamp.fromDate(inicioPeriodo(p));
      const [ventasSnap, gastosSnap, invSnap] = await Promise.all([
        getDocs(query(collection(db, "ventas"), where("fecha", ">=", desde))),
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
  }, [periodo]);
  useRefrescar(() => cargar(periodo));

  const r = useMemo(() => {
    const desde = inicioPeriodo(periodo);
    const vendido = ventas.reduce((a, v) => a + (v.total || 0), 0);
    const costo = ventas.reduce((a, v) => a + (v.costoTotal || 0), 0);
    const gananciaBruta = vendido - costo;

    const gastosPagados = gastos
      .filter(g => !g.personal)
      .flatMap(pagosDe)
      .filter(p => p.fecha && new Date(p.fecha) >= desde)
      .reduce((a, p) => a + p.monto, 0);
    const gananciaNeta = gananciaBruta - gastosPagados;

    const efectivo = ventas.reduce((a, v) => a + Math.max(0, (v.montoEfectivo || 0) - (v.cambioEntregado || 0)), 0);
    const qr = ventas.reduce((a, v) => a + (v.montoQR || 0), 0);

    // Productos más vendidos (en unidades sueltas)
    const porProducto = {};
    ventas.forEach(v => (v.articulos || []).forEach(a => {
      const u = (a.cantidad || 0) * (a.unidadesPorVenta || 1);
      const fila = porProducto[a.id] || { nombre: a.nombre, unidades: 0, monto: 0 };
      fila.unidades += u;
      fila.monto += a.subtotal || 0;
      porProducto[a.id] = fila;
    }));
    const top = Object.values(porProducto).sort((a, b) => b.unidades - a.unidades).slice(0, 5);

    // Ventas por día para el gráfico
    const dias = {};
    const cursor = new Date(desde);
    const hoy = new Date();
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
  }, [ventas, gastos, productos, periodo]);

  const ganando = r.gananciaNeta >= 0;
  const ultimas = [...ventas].sort((a, b) => b.fecha - a.fecha).slice(0, 8);

  return (
    <div className="resumen">
      <div className="resumen-cabecera">
        <h2 className="solo-pc">Resumen</h2>
        <button className="resumen-refrescar solo-pc" onClick={() => cargar()} aria-label="Actualizar"><FiRefreshCw /></button>
      </div>

      <div className="resumen-periodos">
        {PERIODOS.map(p => (
          <button key={p.id} className={periodo === p.id ? "activo" : ""} onClick={() => setPeriodo(p.id)}>{p.etiqueta}</button>
        ))}
      </div>

      {cargando ? (
        <PantallaCarga enLinea />
      ) : (
        <>
          <div className={`resumen-estado ${ganando ? "gana" : "pierde"}`}>
            {ganando ? <FiTrendingUp size={30} /> : <FiTrendingDown size={30} />}
            <div>
              <span>{ganando ? "Ganando" : "Perdiendo"}</span>
              <strong>{bs(r.gananciaNeta)}</strong>
            </div>
          </div>

          <div className="resumen-tarjetas">
            <div className="resumen-tarjeta">
              <span>Vendido</span>
              <strong>{bs(r.vendido)}</strong>
              <small>{r.cantidadVentas} {r.cantidadVentas === 1 ? "venta" : "ventas"}</small>
            </div>
            <div className="resumen-tarjeta">
              <span>Costo de lo vendido</span>
              <strong>{bs(r.costo)}</strong>
            </div>
            <div className="resumen-tarjeta">
              <span>Ganancia de ventas</span>
              <strong>{bs(r.gananciaBruta)}</strong>
              <small>Vendido − costo</small>
            </div>
            <div className="resumen-tarjeta">
              <span>Gastos pagados</span>
              <strong>{bs(r.gastosPagados)}</strong>
              <small>Luz, alquiler, etc.</small>
            </div>
            <div className="resumen-tarjeta">
              <span>En efectivo</span>
              <strong>{bs(r.efectivo)}</strong>
            </div>
            <div className="resumen-tarjeta">
              <span>Por QR</span>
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
            <h3>Lo más vendido</h3>
            {r.top.length === 0 ? (
              <p className="resumen-vacio">Aún no hay ventas en este período.</p>
            ) : (
              r.top.map((t, i) => (
                <div key={t.nombre + i} className="resumen-fila">
                  <span className="resumen-pos">{i + 1}</span>
                  <span className="resumen-nombre">{t.nombre}</span>
                  <span>{t.unidades} u.</span>
                  <strong>{bs(t.monto)}</strong>
                </div>
              ))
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
