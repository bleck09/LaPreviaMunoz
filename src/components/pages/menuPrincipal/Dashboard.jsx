/* eslint-disable react/prop-types */
import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase'; 
import { collection, getDocs, query, where } from 'firebase/firestore';
import { LineChart, Line, BarChart, Bar, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { FiShoppingCart, FiDollarSign, FiActivity, FiCalendar, FiAlertTriangle, FiPieChart, FiBarChart2, FiAward, FiClock, FiSmartphone, FiUsers, FiFileText } from 'react-icons/fi';
import toast from 'react-hot-toast';

const Dashboard = () => {
  const [datosGrafico, setDatosGrafico] = useState([]);
  const [datosListaDiaria, setDatosListaDiaria] = useState([]);
  const [alertasInventario, setAlertasInventario] = useState([]); 
  const [accionistas, setAccionistas] = useState([]); 
  
  const [ordenesMes, setOrdenesMes] = useState([]);
  const [topPlatos, setTopPlatos] = useState([]);
  const [datosHorasPico, setDatosHorasPico] = useState([]);
  const [filtroFechaRanking, setFiltroFechaRanking] = useState(""); 
  
  const [cargando, setCargando] = useState(true);

  const [totalesFinancieros, setTotalesFinancieros] = useState({
    ingresos: 0, ingresosEfectivo: 0, ingresosQR: 0,
    egresosPagados: 0, mercadoPagado: 0, nominaPagada: 0, fijosPagados: 0,
    pendientesMercado: 0, pendientesFijos: 0, pendientesNomina: 0,
    utilidadNeta: 0, cantidadOrdenes: 0, ticketPromedio: 0, costoInsumosPorcentaje: 0
  });

  const fechaHoy = new Date();
  const mesActual = `${fechaHoy.getFullYear()}-${String(fechaHoy.getMonth() + 1).padStart(2, '0')}`;
  const [filtroMes, setFiltroMes] = useState(mesActual);

  const nombresMeses = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const mesUI = nombresMeses[parseInt(filtroMes.split('-')[1]) - 1];

  const COLORES_BARRAS = ['#ff6b00', '#2196f3', '#4caf50', '#ffb300', '#9c27b0', '#ff4444', '#00bcd4', '#e91e63', '#009688', '#3f51b5'];

  // FUNCIÓN CLAVE PARA CORREGIR LA ZONA HORARIA Y EVITAR DESFASES
  const getLocalDateStr = (isoStr) => {
    if (!isoStr) return null;
    const date = new Date(isoStr);
    if (isNaN(date.getTime())) return isoStr.split('T')[0];
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const cargarEstadisticas = async () => {
    setCargando(true);
    try {
      const qOrdenes = query(collection(db, "ordenes"), where("estadoPago", "==", "Pagado"));
      
      const [ventasSnap, mercadoSnap, nominaSnap, gastosFijosSnap, invSnap, usuariosSnap] = await Promise.all([
        getDocs(qOrdenes),
        getDocs(collection(db, "compras_y_rendiciones")),
        getDocs(query(collection(db, "movimientos_financieros"), where("tipo", "==", "Egreso - Nómina"))),
        getDocs(collection(db, "gastos_operativos")),
        getDocs(collection(db, "inventario")),
        getDocs(collection(db, "usuario"))
      ]);

      const faltantes = [];
      invSnap.forEach(doc => {
        const data = doc.data();
        const stock = data.stockActual || 0;
        const min = data.alertaRoja || data.stockMinimo || 0;
        if (stock <= min) faltantes.push({ id: doc.id, ...data });
      });
      setAlertasInventario(faltantes);

      let sueldosBase = 0;
      const listaSocios = [];
      usuariosSnap.forEach(doc => {
        const data = doc.data();
        if (data.tipoPersonal === 'accionista' && data.estadoActivo !== false) listaSocios.push({ id: doc.id, ...data });
        if (data.estadoActivo !== false) sueldosBase += parseFloat(data.sueldo) || 0;
      });
      setAccionistas(listaSocios);

      const año = parseInt(filtroMes.split('-')[0]);
      const mes = parseInt(filtroMes.split('-')[1]);
      const diasDelMes = new Date(año, mes, 0).getDate();
      const mapaDias = {};
      for (let i = 1; i <= diasDelMes; i++) {
        const diaStr = String(i).padStart(2, '0');
        const fechaLlave = `${filtroMes}-${diaStr}`;
        mapaDias[fechaLlave] = { fecha: fechaLlave, diaUI: diaStr, ingresos: 0, egresosInsumos: 0, egresosFijos: 0 };
      }

      let ingEfectivo = 0, ingQR = 0, totalOrdenesMes = 0;
      let mercPagado = 0, mercPendiente = 0;
      let fijosPagado = 0, fijosPendiente = 0;
      let nominaPagada = 0;
      const listaOrdenesMes = [];

      ventasSnap.forEach(doc => {
        const data = doc.data();
        if (data.fechaPago) {
          const fechaLocal = getLocalDateStr(data.fechaPago);
          if (fechaLocal && fechaLocal.startsWith(filtroMes)) {
            listaOrdenesMes.push({ id: doc.id, ...data, fechaLocalParseada: fechaLocal });
            const total = data.total || 0;
            if (mapaDias[fechaLocal]) mapaDias[fechaLocal].ingresos += total;
            ingEfectivo += (data.pagoEfectivo || 0);
            ingQR += (data.pagoQR || 0);
            totalOrdenesMes++;
          }
        }
      });
      setOrdenesMes(listaOrdenesMes);

      mercadoSnap.forEach(doc => {
        const data = doc.data();
        if (data.fecha) {
          const fechaLocal = getLocalDateStr(data.fecha);
          if (fechaLocal && fechaLocal.startsWith(filtroMes)) {
            const monto = data.totalGeneral || 0;
            if (data.estado_reembolso === "Pagado") {
              mercPagado += monto;
              if (mapaDias[fechaLocal]) mapaDias[fechaLocal].egresosInsumos += monto;
            } else {
              mercPendiente += monto;
            }
          }
        }
      });

      nominaSnap.forEach(doc => {
        const data = doc.data();
        if (data.fecha) {
          const fechaLocal = getLocalDateStr(data.fecha);
          if (fechaLocal && fechaLocal.startsWith(filtroMes)) {
            const monto = data.totalPagado || data.montoSueldo || 0;
            nominaPagada += monto;
            if (mapaDias[fechaLocal]) mapaDias[fechaLocal].egresosFijos += monto;
          }
        }
      });

      gastosFijosSnap.forEach(doc => {
        const data = doc.data();
        const fechaRegLocal = getLocalDateStr(data.fechaRegistro);
        if (data.mesServicio === filtroMes || (fechaRegLocal && fechaRegLocal.startsWith(filtroMes))) {
          const monto = data.monto || 0;
          if (data.estado === "Pagado") {
            fijosPagado += monto;
            if (data.fechaPago) {
              const fechaPagoLocal = getLocalDateStr(data.fechaPago);
              if (fechaPagoLocal && mapaDias[fechaPagoLocal]) {
                mapaDias[fechaPagoLocal].egresosFijos += monto;
              }
            }
          } else {
            fijosPendiente += monto;
          }
        }
      });

      const arrayDatos = Object.values(mapaDias).map(item => ({ ...item, balanceOperativo: item.ingresos - item.egresosInsumos }));
      const totalIngresos = ingEfectivo + ingQR;
      const totalEgresosPagados = mercPagado + nominaPagada + fijosPagado;

      setTotalesFinancieros({
        ingresos: totalIngresos, ingresosEfectivo: ingEfectivo, ingresosQR: ingQR,
        egresosPagados: totalEgresosPagados, mercadoPagado: mercPagado, nominaPagada: nominaPagada, fijosPagados: fijosPagado,
        pendientesMercado: mercPendiente, pendientesFijos: fijosPendiente, pendientesNomina: Math.max(0, sueldosBase - nominaPagada),
        utilidadNeta: totalIngresos - totalEgresosPagados,
        cantidadOrdenes: totalOrdenesMes,
        ticketPromedio: totalOrdenesMes > 0 ? (totalIngresos / totalOrdenesMes) : 0,
        costoInsumosPorcentaje: totalIngresos > 0 ? (mercPagado / totalIngresos) * 100 : 0
      });

      setDatosGrafico(arrayDatos);
      setDatosListaDiaria(arrayDatos.filter(i => i.ingresos > 0 || i.egresosInsumos > 0).reverse());

    } catch {
      toast.error("Error al procesar las métricas analíticas.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarEstadisticas(); }, [filtroMes]);

  useEffect(() => {
    if (ordenesMes.length === 0) {
      setTopPlatos([]); setDatosHorasPico([]); return;
    }
    const contadorPlatos = {};
    const contadorHoras = {};
    
    // Filtrado inteligente usando la nueva fechaLocalParseada
    const ordenesFiltradas = filtroFechaRanking 
      ? ordenesMes.filter(o => o.fechaLocalParseada === filtroFechaRanking) 
      : ordenesMes;

    ordenesFiltradas.forEach(orden => {
      if (orden.productos && Array.isArray(orden.productos)) {
        orden.productos.forEach(prod => {
          const nombreLimpio = prod.nombre.split(' (')[0]; 
          if (!contadorPlatos[nombreLimpio]) contadorPlatos[nombreLimpio] = { nombre: nombreLimpio, cantidad: 0, ingresos: 0 };
          contadorPlatos[nombreLimpio].cantidad += (prod.cantidad || 1);
          contadorPlatos[nombreLimpio].ingresos += (prod.subtotal || 0);
        });
      }
      if (orden.fechaPago) {
        const horaFormato = `${String(new Date(orden.fechaPago).getHours()).padStart(2, '0')}:00`;
        if (!contadorHoras[horaFormato]) contadorHoras[horaFormato] = { hora: horaFormato, ordenes: 0, ingresos: 0 };
        contadorHoras[horaFormato].ordenes += 1;
        contadorHoras[horaFormato].ingresos += (orden.total || 0);
      }
    });

    setTopPlatos(Object.values(contadorPlatos).sort((a, b) => b.cantidad - a.cantidad).slice(0, 10));
    setDatosHorasPico(Object.values(contadorHoras).sort((a, b) => parseInt(a.hora) - parseInt(b.hora)));
  }, [ordenesMes, filtroFechaRanking]);

  const calcularNivelAlerta = (insumo) => {
    const stock = insumo.stockActual || 0;
    const min = insumo.alertaRoja || insumo.stockMinimo || 0;
    if (stock === 0 || stock <= min * 0.3) return { color: "#ff4444", texto: "Crítico" };
    return { color: "#ffb300", texto: "Bajo" };
  };

  if (cargando) return <div style={{ padding: '2rem', color: '#fff' }}>Analizando métricas de La Previa Muñoz...</div>;

  const CustomTooltipRanking = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div style={{ background: '#111', border: '1px solid #444', borderRadius: '8px', padding: '10px', color: '#fff' }}>
          <strong style={{ display: 'block', color: '#2196f3', marginBottom: '5px' }}>{data.nombre}</strong>
          <div>Cantidad vendida: <strong>{data.cantidad} u.</strong></div>
          <div style={{ color: '#4caf50', marginTop: '4px' }}>Generó: <strong>{data.ingresos.toFixed(2)} Bs</strong></div>
        </div>
      );
    }
    return null;
  };

  return (
    <div style={{ padding: '2rem', color: '#fff', maxWidth: '1400px', margin: 'auto' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}><FiActivity color="#ff6b00"/> Inteligencia de Negocio & Métricas</h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Análisis de rentabilidad comercial, compras y cuentas por pagar.</p>
        </div>
        <div style={{ background: '#1a1a1a', padding: '5px', borderRadius: '8px', border: '1px solid #444', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FiCalendar color="#ff6b00" style={{marginLeft: '10px'}}/>
          <input type="month" value={filtroMes} onChange={(e) => { setFiltroMes(e.target.value); setFiltroFechaRanking(""); }} style={{ background: 'transparent', color: '#fff', border: 'none', padding: '10px', fontSize: '1rem', cursor: 'pointer', outline: 'none', fontWeight: 'bold' }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
        
        <div style={{ background: 'rgba(76, 175, 80, 0.1)', border: '1px solid rgba(76, 175, 80, 0.3)', padding: '1.5rem', borderRadius: '12px', borderTop: '4px solid #4caf50' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#b3b3b3', display: 'block', marginBottom: '5px', fontSize: '0.9rem', fontWeight: 'bold' }}>VENTAS (INGRESOS)</span>
            <span style={{ color: '#aaa', fontSize: '0.75rem', fontWeight: 'bold' }}>Ticket Prom: {totalesFinancieros.ticketPromedio.toFixed(2)} Bs</span>
          </div>
          <strong style={{ color: '#4caf50', fontSize: '2.2rem', display: 'block', marginBottom: '15px' }}>{totalesFinancieros.ingresos.toFixed(2)} <span style={{fontSize:'1.2rem'}}>Bs</span></strong>
          <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(76,175,80,0.2)' }}>
            <div><span style={{ color: '#888', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}><FiDollarSign/> Efectivo</span><strong style={{ color: '#fff', fontSize: '1rem' }}>{totalesFinancieros.ingresosEfectivo.toFixed(2)}</strong></div>
            <div style={{ textAlign: 'right' }}><span style={{ color: '#888', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px', justifyContent: 'flex-end' }}><FiSmartphone/> QR / Trans.</span><strong style={{ color: '#fff', fontSize: '1rem' }}>{totalesFinancieros.ingresosQR.toFixed(2)}</strong></div>
          </div>
        </div>

        <div style={{ background: totalesFinancieros.utilidadNeta >= 0 ? 'rgba(33, 150, 243, 0.15)' : 'rgba(255, 68, 68, 0.15)', border: `1px solid ${totalesFinancieros.utilidadNeta >= 0 ? '#2196f3' : '#ff4444'}`, padding: '1.5rem', borderRadius: '12px', borderTop: `4px solid ${totalesFinancieros.utilidadNeta >= 0 ? '#2196f3' : '#ff4444'}`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <span style={{ color: '#b3b3b3', display: 'block', marginBottom: '5px', fontSize: '0.9rem', fontWeight: 'bold' }}>GANANCIA LÍQUIDA (CAJA)</span>
          <strong style={{ color: totalesFinancieros.utilidadNeta >= 0 ? '#2196f3' : '#ff4444', fontSize: '2.5rem', display: 'block', marginBottom: '5px' }}>{totalesFinancieros.utilidadNeta.toFixed(2)} <span style={{fontSize:'1.2rem'}}>Bs</span></strong>
          <small style={{ color: '#aaa', fontSize: '0.85rem' }}>Ingresos Brutos menos Egresos Pagados</small>
        </div>

        <div style={{ background: '#1a1a1a', border: '1px solid #333', padding: '1.5rem', borderRadius: '12px', borderLeft: '4px solid #888' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#b3b3b3', display: 'block', marginBottom: '5px', fontSize: '0.9rem', fontWeight: 'bold' }}>EGRESOS YA PAGADOS</span>
            <span style={{ color: '#ff6b00', fontSize: '0.75rem', fontWeight: 'bold' }}>Costo Insumos: {totalesFinancieros.costoInsumosPorcentaje.toFixed(1)}%</span>
          </div>
          <strong style={{ color: '#fff', fontSize: '1.8rem', display: 'block', marginBottom: '15px' }}>- {totalesFinancieros.egresosPagados.toFixed(2)} <span style={{fontSize:'1rem'}}>Bs</span></strong>
          <div style={{ fontSize: '0.85rem', color: '#888', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiShoppingCart/> Compras Mercado: <strong style={{color:'#ccc'}}>{totalesFinancieros.mercadoPagado.toFixed(2)} Bs</strong></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiUsers/> Sueldos Pagados: <strong style={{color:'#ccc'}}>{totalesFinancieros.nominaPagada.toFixed(2)} Bs</strong></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiFileText/> Facturas/Servicios: <strong style={{color:'#ccc'}}>{totalesFinancieros.fijosPagados.toFixed(2)} Bs</strong></span>
          </div>
        </div>

        <div style={{ background: 'rgba(255, 179, 0, 0.05)', border: '1px solid rgba(255, 179, 0, 0.3)', padding: '1.5rem', borderRadius: '12px', borderLeft: '4px solid #ffb300' }}>
          <span style={{ color: '#b3b3b3', display: 'block', marginBottom: '5px', fontSize: '0.9rem', fontWeight: 'bold' }}>CUENTAS POR PAGAR (DEUDAS)</span>
          <strong style={{ color: '#ffb300', fontSize: '1.8rem', display: 'block', marginBottom: '15px' }}>{(totalesFinancieros.pendientesMercado + totalesFinancieros.pendientesNomina + totalesFinancieros.pendientesFijos).toFixed(2)} <span style={{fontSize:'1rem'}}>Bs</span></strong>
          <div style={{ fontSize: '0.85rem', color: '#888', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiShoppingCart/> Debes al Mercado: <strong style={{color:'#ccc'}}>{totalesFinancieros.pendientesMercado.toFixed(2)} Bs</strong></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px', color: totalesFinancieros.pendientesNomina > 0 ? '#ffb300' : '#888' }}><FiUsers/> Sueldos por Pagar: <strong style={{color: totalesFinancieros.pendientesNomina > 0 ? '#ffb300' : '#ccc'}}>{totalesFinancieros.pendientesNomina.toFixed(2)} Bs</strong></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FiFileText/> Facturas Pendientes: <strong style={{color:'#ccc'}}>{totalesFinancieros.pendientesFijos.toFixed(2)} Bs</strong></span>
          </div>
        </div>

      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem', marginBottom: '2.5rem' }}>
        <div style={{ background: '#16161a', padding: '25px', borderRadius: '16px', border: '1px solid #333' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #333', paddingBottom: '15px' }}>
            <h3 style={{ margin: 0, color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem' }}><FiBarChart2 color="#2196f3" size={24}/> Comportamiento del Consumidor</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ color: '#888', fontSize: '0.85rem' }}>Filtrar analítica por:</span>
              <input type="date" value={filtroFechaRanking} onChange={(e) => setFiltroFechaRanking(e.target.value)} style={{ background: '#222', border: '1px solid #444', color: '#fff', padding: '8px 12px', borderRadius: '6px', outline: 'none', cursor: 'pointer' }} />
              {filtroFechaRanking && <button onClick={() => setFiltroFechaRanking("")} style={{ background: 'transparent', border: '1px solid #555', color: '#aaa', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer' }}>Restablecer</button>}
            </div>
          </div>

          {(topPlatos.length === 0 && datosHorasPico.length === 0) ? (
            <div style={{ textAlign: 'center', color: '#666', padding: '3rem', fontStyle: 'italic' }}>No hay ventas registradas para la fecha seleccionada.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem' }}>
              <div>
                <h4 style={{ color: '#ffb300', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '5px' }}><FiAward /> Top Platos Más Vendidos</h4>
                <div style={{ height: '280px', width: '100%', marginBottom: '15px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topPlatos} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#252529" vertical={false} />
                      <XAxis dataKey="nombre" stroke="#888" fontSize={11} tick={{fill: '#888'}} tickFormatter={(v) => v.length > 8 ? `${v.substring(0, 8)}.` : v} />
                      <YAxis stroke="#888" fontSize={11} allowDecimals={false} />
                      <Tooltip content={<CustomTooltipRanking />} cursor={{fill: '#222'}} />
                      <Bar dataKey="cantidad" radius={[4, 4, 0, 0]} barSize={35}>
                        {topPlatos.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORES_BARRAS[index % COLORES_BARRAS.length]} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div>
                <h4 style={{ color: '#4caf50', marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '5px' }}><FiClock /> Horas Pico (Flujo de Ingresos)</h4>
                <div style={{ height: '280px', width: '100%' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={datosHorasPico} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorIngresos" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#4caf50" stopOpacity={0.3}/><stop offset="95%" stopColor="#4caf50" stopOpacity={0}/></linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#252529" vertical={false} />
                      <XAxis dataKey="hora" stroke="#888" fontSize={11} />
                      <YAxis stroke="#888" fontSize={11} />
                      <Tooltip contentStyle={{ background: '#111', border: '1px solid #444', borderRadius: '8px', color: '#fff' }} itemStyle={{ fontSize: '13px', fontWeight: 'bold' }} formatter={(value, name) => [name === 'ingresos' ? `${value.toFixed(2)} Bs` : `${value} tickets`, name === 'ingresos' ? 'Ingreso Generado' : 'Órdenes Pagadas']} />
                      <Area type="monotone" dataKey="ingresos" stroke="#4caf50" strokeWidth={3} fillOpacity={1} fill="url(#colorIngresos)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                {topPlatos.slice(0, 4).map((plato, idx) => (
                  <div key={idx} style={{ background: '#222', padding: '12px', borderRadius: '8px', borderLeft: `4px solid ${COLORES_BARRAS[idx % COLORES_BARRAS.length]}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div><strong style={{ color: COLORES_BARRAS[idx % COLORES_BARRAS.length], fontSize: '0.9rem', display: 'block' }}>{idx + 1}. {plato.nombre}</strong><span style={{ color: '#4caf50', fontSize: '0.8rem', fontWeight: 'bold' }}>{plato.ingresos.toFixed(2)} Bs</span></div>
                    <div style={{ background: '#111', color: COLORES_BARRAS[idx % COLORES_BARRAS.length], fontWeight: 'bold', padding: '4px 8px', borderRadius: '6px', fontSize: '0.85rem' }}>{plato.cantidad} u.</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2rem' }}>
        
        <div style={{ background: '#16161a', padding: '20px', borderRadius: '16px', border: '1px solid #333' }}>
          <h3 style={{ marginTop: 0, fontSize: '1.1rem', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '20px' }}>
            <FiActivity color="#4caf50"/> Curva Comercial: Ventas vs Compras de Almacén
          </h3>
          <div style={{ width: '100%', height: '450px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={datosGrafico} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#252529" vertical={false} />
                <XAxis dataKey="diaUI" stroke="#666" fontSize={11} tickMargin={10} />
                <YAxis stroke="#666" fontSize={11} />
                <Tooltip contentStyle={{ background: '#111', border: '1px solid #444', borderRadius: '8px', color: '#fff' }} itemStyle={{ fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '15px' }} />
                <Line type="monotone" name="Ingresos (Ventas)" dataKey="ingresos" stroke="#4caf50" strokeWidth={3} dot={{ r: 2 }} activeDot={{ r: 5 }} />
                <Line type="monotone" name="Costos Insumos (Mercado)" dataKey="egresosInsumos" stroke="#ff6b00" strokeWidth={3} dot={{ r: 2 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div style={{ background: '#16161a', padding: '20px', borderRadius: '16px', border: '1px solid #333', borderLeft: alertasInventario.length > 0 ? '4px solid #ffb300' : '1px solid #333' }}>
            <h3 style={{ margin: '0 0 15px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.05rem' }}><FiAlertTriangle color="#ffb300"/> Faltantes del Sistema</h3>
            {alertasInventario.length === 0 ? <p style={{ color: '#666', fontStyle: 'italic', margin: 0, fontSize: '0.85rem' }}>El almacén se encuentra estable.</p> : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', paddingRight: '5px' }}>
                {alertasInventario.map(insumo => {
                  const alerta = calcularNivelAlerta(insumo);
                  const unidadMuestra = insumo.medidaReceta || insumo.unidadReceta || "u";
                  return (
                    <div key={insumo.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#222', padding: '10px 12px', borderRadius: '8px', borderLeft: `3px solid ${alerta.color}` }}>
                      <div><strong style={{ color: '#fff', display: 'block', fontSize: '0.9rem' }}>{insumo.nombre}</strong><span style={{ color: alerta.color, fontSize: '0.75rem', fontWeight: 'bold' }}>{alerta.texto}: {parseFloat(insumo.stockActual||0).toFixed(2)} {unidadMuestra}</span></div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div style={{ background: '#16161a', padding: '20px', borderRadius: '16px', border: '1px solid #333', display: 'flex', flexDirection: 'column', flex: 1 }}>
            <h3 style={{ margin: '0 0 15px 0', fontSize: '1.05rem', color: '#fff' }}>Margen Diario ({mesUI})</h3>
            <div style={{ flex: 1, overflowY: 'auto', maxHeight: '250px', paddingRight: '5px' }}>
              {datosListaDiaria.length === 0 ? <div style={{ textAlign: 'center', color: '#555', padding: '2rem 0', fontStyle: 'italic', fontSize: '0.85rem' }}>No hay registros en este período.</div> : (
                datosListaDiaria.map((item, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #2a2a2a' }}>
                    <div><span style={{ color: '#fff', fontWeight: 'bold', display: 'block', fontSize: '0.9rem' }}>Día {item.diaUI}</span><small style={{ color: '#666', fontSize: '0.75rem' }}>Ven: {item.ingresos.toFixed(0)} | Com: {item.egresosInsumos.toFixed(0)}</small></div>
                    <div style={{ textAlign: 'right' }}><strong style={{ color: item.balanceOperativo >= 0 ? '#4caf50' : '#ff4444', fontSize: '0.9rem' }}>{item.balanceOperativo >= 0 ? '+' : ''}{item.balanceOperativo.toFixed(2)} Bs</strong></div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <div style={{ background: '#16161a', padding: '25px', borderRadius: '16px', border: '1px solid #333', marginTop: '2rem' }}>
        <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.2rem', borderBottom: '1px solid #333', paddingBottom: '15px' }}><FiPieChart color="#ff9800" size={24}/> Reparto de Utilidades a Socios</h3>
        {totalesFinancieros.utilidadNeta <= 0 ? <div style={{ color: '#ff4444', fontStyle: 'italic', padding: '1.5rem', background: 'rgba(255,68,68,0.1)', borderRadius: '8px', border: '1px solid rgba(255,68,68,0.3)' }}><strong>Sin utilidades a repartir:</strong> El balance neto es de {totalesFinancieros.utilidadNeta.toFixed(2)} Bs.</div> : accionistas.length === 0 ? <div style={{ color: '#888', fontStyle: 'italic', padding: '1rem' }}>No hay accionistas registrados.</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
            {accionistas.map(socio => {
              const gananciaSocio = (totalesFinancieros.utilidadNeta * (socio.porcentajeAcciones || 0)) / 100;
              return (
                <div key={socio.id} style={{ background: '#222', padding: '20px', borderRadius: '12px', border: '1px solid #ff9800', display: 'flex', flexDirection: 'column', gap: '15px', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: 0, right: 0, background: 'rgba(255, 152, 0, 0.1)', padding: '5px 15px', borderBottomLeftRadius: '12px', color: '#ff9800', fontWeight: 'bold', fontSize: '0.8rem' }}>{socio.porcentajeAcciones}% ACCIONES</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <img src={socio.fotoUrl || 'https://via.placeholder.com/150'} alt={socio.nombre} style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #555' }} />
                    <div><strong style={{ color: '#fff', display: 'block', fontSize: '1.1rem' }}>{socio.nombre}</strong><span style={{ color: '#888', fontSize: '0.85rem' }}>Socio / Dueño</span></div>
                  </div>
                  <div style={{ marginTop: '5px' }}>
                    <div style={{ color: '#aaa', fontSize: '0.85rem', marginBottom: '5px' }}>Ganancia Correspondiente:</div>
                    <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#4caf50' }}>{gananciaSocio.toFixed(2)} <span style={{fontSize: '1rem'}}>Bs</span></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};

export default Dashboard;