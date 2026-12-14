import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase'; 
import { collection, getDocs, addDoc, doc, writeBatch } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { FiDollarSign, FiCalendar, FiShoppingBag, FiCheckSquare, FiSquare, FiActivity, FiArrowLeft, FiUser, FiCheckCircle, FiClock, FiCreditCard, FiChevronDown, FiChevronUp, FiTruck, FiPieChart, FiBriefcase } from 'react-icons/fi';

import toast from 'react-hot-toast';

const FinanzasYNomina = () => {
  const [empleados, setEmpleados] = useState([]);
  const [todasRendiciones, setTodasRendiciones] = useState([]);
  const [historialFinanciero, setHistorialFinanciero] = useState([]);
  
  // NUEVOS ESTADOS PARA CALCULAR UTILIDADES
  const [ordenes, setOrdenes] = useState([]);
  const [gastos, setGastos] = useState([]);

  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  // Estados de navegación
  const [vistaActual, setVistaActual] = useState("lista");
  const [empleadoActivo, setEmpleadoActivo] = useState(null);
  const [pestanaActiva, setPestanaActiva] = useState("sueldos");

  // Estados para pagos y detalles
  const [modalPagoSueldo, setModalPagoSueldo] = useState(null); 
  const [montoSueldoPagar, setMontoSueldoPagar] = useState("");
  const [reembolsosSeleccionados, setReembolsosSeleccionados] = useState([]);
  const [comprasExpandidas, setComprasExpandidas] = useState([]); 

  const auth = getAuth();
  const usuarioActual = auth.currentUser;

  // 1. Generar meses basándose en la fechaIngreso de la base de datos
  const obtenerMesesDesdeIngreso = (fechaIngresoStr) => {
    if (!fechaIngresoStr) {
      const hoy = new Date();
      return [`${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`];
    }
    const meses = [];
    const [anioIngreso, mesIngreso] = fechaIngresoStr.split('-').map(Number);
    const fechaActual = new Date();
    const anioActual = fechaActual.getFullYear();
    const mesActual = fechaActual.getMonth() + 1;

    let anioIter = anioIngreso;
    let mesIter = mesIngreso;

    while (anioIter < anioActual || (anioIter === anioActual && mesIter <= mesActual)) {
      meses.push(`${anioIter}-${String(mesIter).padStart(2, '0')}`);
      mesIter++;
      if (mesIter > 12) {
        mesIter = 1;
        anioIter++;
      }
    }
    return meses.reverse();
  };

  const formatearNombreMes = (mesStr) => {
    const [anio, mes] = mesStr.split('-');
    const fecha = new Date(anio, mes - 1);
    const nombreMes = fecha.toLocaleString('es-ES', { month: 'long' });
    return `${nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1)} ${anio}`; 
  };

  const cargarDatos = async () => {
    try {
      // Cargar personal
      const empSnapshot = await getDocs(collection(db, "usuario"));
      const listaEmp = [];
      empSnapshot.forEach((doc) => {
        if (doc.data().estadoActivo !== false) listaEmp.push({ id: doc.id, ...doc.data() });
      });
      setEmpleados(listaEmp);

      // Cargar rendiciones (compras)
      const reembSnapshot = await getDocs(collection(db, "compras_y_rendiciones"));
      const listaReemb = [];
      reembSnapshot.forEach((doc) => listaReemb.push({ id: doc.id, ...doc.data() }));
      listaReemb.sort((a, b) => new Date(b.fecha || 0) - new Date(a.fecha || 0));
      setTodasRendiciones(listaReemb);

      // Cargar historial financiero
      const movSnapshot = await getDocs(collection(db, "movimientos_financieros"));
      const listaMov = [];
      movSnapshot.forEach((doc) => listaMov.push({ id: doc.id, ...doc.data() }));
      setHistorialFinanciero(listaMov);

      // Cargar órdenes y gastos fijos para calcular las utilidades de los dueños
      const ordSnapshot = await getDocs(collection(db, "ordenes"));
      const listaOrd = [];
      ordSnapshot.forEach(doc => listaOrd.push(doc.data()));
      setOrdenes(listaOrd);

      const gasSnapshot = await getDocs(collection(db, "gastos_operativos"));
      const listaGas = [];
      gasSnapshot.forEach(doc => listaGas.push(doc.data()));
      setGastos(listaGas);

    } catch {
      toast.error("Error al cargar los datos financieros.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const abrirDetallesEmpleado = (empleado) => {
    setEmpleadoActivo(empleado);
    setVistaActual("detalle");
    setPestanaActiva("sueldos");
    setReembolsosSeleccionados([]);
    setComprasExpandidas([]);
  };

  const volverALista = () => {
    setVistaActual("lista");
    setEmpleadoActivo(null);
  };

  // --- LÓGICA DE CÁLCULO INTELIGENTE (SUELDO FIJO VS PORCENTAJE) ---
  const calcularEstadoMes = (mes, empleado) => {
    const esAccionista = empleado.tipoPersonal === 'accionista';

    // Lo que ya se le pagó a esta persona en este mes específico
    const pagosMes = historialFinanciero
      .filter(m => m.empleadoReceptor === empleado.nombre && m.mesServicio === mes && m.tipo === "Egreso - Nómina")
      .reduce((sum, m) => sum + (parseFloat(m.montoSueldo) || 0), 0);

    let montoBase = 0;
    let utilidadDelMes = 0;

    if (esAccionista) {
      // 1. Ingresos
      const ingresos = ordenes.filter(o => o.fechaPago?.startsWith(mes) && o.estadoPago === 'Pagado').reduce((sum, o) => sum + (o.total || 0), 0);
      // 2. Gastos de insumos
      const insumos = todasRendiciones.filter(r => r.fecha?.startsWith(mes) && r.estado_reembolso === 'Pagado').reduce((sum, r) => sum + (r.totalGeneral || 0), 0);
      // 3. Gastos operativos fijos
      const fijos = gastos.filter(g => g.fechaPago?.startsWith(mes) && g.estado === 'Pagado').reduce((sum, g) => sum + (parseFloat(g.monto) || 0), 0);
      // 4. Sueldos pagados a EMPLEADOS (excluyendo el reparto a socios)
      const sueldosEmpleados = historialFinanciero.filter(m => m.mesServicio === mes && m.tipo === "Egreso - Nómina" && m.esRepartoUtilidad !== true).reduce((sum, m) => sum + (parseFloat(m.montoSueldo) || 0), 0);

      // UTILIDAD NETA DEL MES
      utilidadDelMes = ingresos - insumos - fijos - sueldosEmpleados;
      
      if (utilidadDelMes > 0) {
        montoBase = (utilidadDelMes * (parseFloat(empleado.porcentajeAcciones) || 0)) / 100;
      } else {
        montoBase = 0;
      }
    } else {
      montoBase = parseFloat(empleado.sueldo) || 0;
    }
    
    const saldoPendiente = montoBase - pagosMes;
    
    let estado = 'Pendiente';
    let color = '#ff4444';

    if (esAccionista && utilidadDelMes <= 0 && montoBase === 0) {
      estado = 'Sin Utilidad';
      color = '#888'; // Gris, porque no hay dinero a repartir
    } else if (saldoPendiente <= 0 && montoBase > 0) {
      estado = 'Pagado';
      color = '#4caf50';
    } else if (pagosMes > 0) {
      estado = 'Parcial';
      color = '#ffb300';
    }

    return { estado, color, pagado: pagosMes, pendiente: saldoPendiente > 0 ? saldoPendiente : 0, montoBase, utilidadDelMes };
  };

  const procesarPagoSueldo = async () => {
    if (!montoSueldoPagar || parseFloat(montoSueldoPagar) <= 0) return toast.error("Ingresa un monto válido.");
    
    setProcesando(true);
    const toastId = toast.loading("Registrando movimiento...");
    try {
      const auditor = usuarioActual?.displayName || usuarioActual?.email || "Admin";
      const esAccionista = empleadoActivo.tipoPersonal === 'accionista';
      
      await addDoc(collection(db, "movimientos_financieros"), {
        tipo: "Egreso - Nómina", // Unificado para el dashboard
        concepto: esAccionista ? `Reparto Utilidades (${modalPagoSueldo.mes})` : `Pago de Sueldo (${modalPagoSueldo.mes})`,
        montoSueldo: parseFloat(montoSueldoPagar),
        mesServicio: modalPagoSueldo.mes,
        fecha: new Date().toISOString(),
        empleadoReceptor: empleadoActivo.nombre,
        registradoPor: auditor,
        esRepartoUtilidad: esAccionista // Bandera clave para no restar esto de la ganancia
      });

      toast.success("Pago registrado exitosamente", { id: toastId });
      setModalPagoSueldo(null);
      cargarDatos();
    } catch {
      toast.error("Error al procesar el pago.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  // --- LÓGICA DE RENDICIONES DE MERCADO ---
  const toggleReembolso = (id) => {
    setReembolsosSeleccionados(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const toggleExpandirCompra = (id) => {
    setComprasExpandidas(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const pagarRendicionesSeleccionadas = async () => {
    if (reembolsosSeleccionados.length === 0) return;
    
    setProcesando(true);
    const toastId = toast.loading("Liquidando rendiciones...");
    try {
      const auditor = usuarioActual?.displayName || usuarioActual?.email || "Admin";
      const batch = writeBatch(db);
      let montoTotal = 0;

      reembolsosSeleccionados.forEach(id => {
        const rendicion = todasRendiciones.find(r => r.id === id);
        if(rendicion) montoTotal += parseFloat(rendicion.totalGeneral || 0);
        
        const ref = doc(db, "compras_y_rendiciones", id);
        batch.update(ref, {
          estado_reembolso: "Pagado",
          fecha_pago_reembolso: new Date().toISOString(),
          pagadoPor: auditor
        });
      });

      const refMovimiento = doc(collection(db, "movimientos_financieros"));
      batch.set(refMovimiento, {
        tipo: "Egreso - Mercado",
        concepto: `Liquidación de ${reembolsosSeleccionados.length} compras de mercado`,
        montoTotal: montoTotal,
        fecha: new Date().toISOString(),
        empleadoReceptor: empleadoActivo.nombre,
        registradoPor: auditor,
      });

      await batch.commit();
      toast.success("Rendiciones pagadas correctamente", { id: toastId });
      setReembolsosSeleccionados([]);
      cargarDatos();
    } catch {
      toast.error("Error al pagar rendiciones.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <div style={{ padding: '2rem', color: '#fff' }}>Cargando módulo de Finanzas...</div>;

  return (
    <div style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
      
      {/* VISTA 1: LISTA GENERAL DE EMPLEADOS Y SOCIOS */}
      {vistaActual === "lista" && (
        <div style={{ animation: 'fadeIn 0.4s' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'linear-gradient(90deg, rgba(255,107,0,0.1) 0%, rgba(26,26,26,1) 100%)', padding: '20px', borderRadius: '16px', border: '1px solid #333' }}>
            <div>
              <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: '#fff', fontSize: '1.8rem' }}>
                <FiActivity color="#ff6b00"/> Finanzas: Sueldos y Utilidades
              </h2>
              <p style={{ color: '#aaa', margin: '5px 0 0 0' }}>Administra pagos fijos de empleados y reparto de ganancias de accionistas.</p>
            </div>
          </div>

          <div style={{ background: '#1a1a1a', borderRadius: '16px', border: '1px solid #333', overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead style={{ background: '#111', borderBottom: '2px solid #333' }}>
                <tr>
                  <th style={{ padding: '18px 20px', color: '#888', fontWeight: '600' }}>Personal / Rol</th>
                  <th style={{ padding: '18px 20px', color: '#888', fontWeight: '600' }}>Compensación Mensual</th>
                  <th style={{ padding: '18px 20px', color: '#888', fontWeight: '600' }}>Rendiciones (Mercado)</th>
                  <th style={{ padding: '18px 20px', color: '#888', fontWeight: '600', textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {empleados.map(emp => {
                  const rendicionesPendientes = todasRendiciones.filter(r => (r.usuario === emp.nombre || r.usuario === emp.email) && r.estado_reembolso === "Pendiente");
                  const totalRendiciones = rendicionesPendientes.reduce((sum, r) => sum + (r.totalGeneral || 0), 0);
                  const esAccionista = emp.tipoPersonal === 'accionista';

                  return (
                    <tr key={emp.id} style={{ borderBottom: '1px solid #222', transition: '0.2s', ':hover': {background: '#222'} }}>
                      <td style={{ padding: '15px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                          <div style={{ width: '45px', height: '45px', borderRadius: '50%', background: '#2a2a2a', display: 'flex', justifyContent: 'center', alignItems: 'center', color: '#ff6b00', overflow: 'hidden', border: esAccionista ? '2px solid #ff9800' : 'none' }}>
                            {emp.fotoUrl ? <img src={emp.fotoUrl} alt={emp.nombre} style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <FiUser size={24}/>}
                          </div>
                          <div>
                            <strong style={{ display: 'block', color: '#fff', fontSize: '1.1rem' }}>{emp.nombre}</strong>
                            <span style={{ color: esAccionista ? '#ff9800' : '#aaa', fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 'bold' }}>
                              {esAccionista ? '★ Socio / Dueño' : `Empleado (${emp.rol})`}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '15px 20px', fontWeight: 'bold', fontSize: '1.1rem' }}>
                        {esAccionista ? (
                          <span style={{ color: '#ff9800', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <FiPieChart/> {emp.porcentajeAcciones}% Utilidades
                          </span>
                        ) : (
                          <span style={{ color: '#4caf50', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <FiBriefcase/> {(parseFloat(emp.sueldo)||0).toFixed(2)} Bs
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '15px 20px' }}>
                        {totalRendiciones > 0 ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(255, 68, 68, 0.1)', color: '#ff4444', padding: '6px 12px', borderRadius: '20px', fontWeight: 'bold', border: '1px solid rgba(255,68,68,0.2)' }}>
                            <FiShoppingBag/> {totalRendiciones.toFixed(2)} Bs
                          </div>
                        ) : (
                          <span style={{ color: '#4caf50', display: 'flex', alignItems: 'center', gap: '5px' }}><FiCheckCircle/> Al día</span>
                        )}
                      </td>
                      <td style={{ padding: '15px 20px', textAlign: 'center' }}>
                        <button onClick={() => abrirDetallesEmpleado(emp)} style={{ background: 'transparent', color: '#2196f3', border: '1px solid #2196f3', padding: '8px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', transition: '0.2s' }}>
                          Ir a Finanzas
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VISTA 2: DETALLE Y PERFIL DEL EMPLEADO / SOCIO */}
      {vistaActual === "detalle" && empleadoActivo && (
        <div style={{ animation: 'fadeIn 0.3s' }}>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '2rem' }}>
            <button onClick={volverALista} style={{ background: '#222', color: '#fff', border: 'none', padding: '12px', borderRadius: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FiArrowLeft size={24}/>
            </button>
            <div>
              <h2 style={{ margin: 0, color: '#fff', fontSize: '2rem' }}>
                {empleadoActivo.nombre} 
                <span style={{ fontSize: '1rem', background: empleadoActivo.tipoPersonal === 'accionista' ? '#ff9800' : '#4caf50', padding: '4px 10px', borderRadius: '8px', marginLeft: '15px', verticalAlign: 'middle' }}>
                  {empleadoActivo.tipoPersonal === 'accionista' ? 'Socio' : 'Empleado'}
                </span>
              </h2>
              <p style={{ color: '#aaa', margin: '5px 0 0 0', fontSize: '1rem', display: 'flex', gap: '15px' }}>
                <span><strong>Rol:</strong> {empleadoActivo.rol}</span>
                <span style={{ color: '#555' }}>|</span>
                <span><strong>Ingreso:</strong> {empleadoActivo.fechaIngreso || 'No registrada'}</span>
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '2px solid #222' }}>
            <button 
              onClick={() => setPestanaActiva("sueldos")} 
              style={{ padding: '15px 30px', background: 'transparent', border: 'none', color: pestanaActiva === "sueldos" ? '#ff6b00' : '#888', borderBottom: pestanaActiva === "sueldos" ? '3px solid #ff6b00' : '3px solid transparent', fontSize: '1.1rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiDollarSign size={20}/> {empleadoActivo.tipoPersonal === 'accionista' ? 'Utilidades Mensuales' : 'Historial de Sueldos'}
            </button>
            <button 
              onClick={() => setPestanaActiva("rendiciones")} 
              style={{ padding: '15px 30px', background: 'transparent', border: 'none', color: pestanaActiva === "rendiciones" ? '#ff6b00' : '#888', borderBottom: pestanaActiva === "rendiciones" ? '3px solid #ff6b00' : '3px solid transparent', fontSize: '1.1rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiShoppingBag size={20}/> Rendiciones de Mercado
            </button>
          </div>

          {/* PESTAÑA: SUELDOS Y UTILIDADES */}
          {pestanaActiva === "sueldos" && (
            <div style={{ background: '#1a1a1a', borderRadius: '16px', border: '1px solid #333', padding: '20px' }}>
              <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FiCalendar color="#4caf50"/> Resumen Mensual (Cálculo Automático)
              </h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px' }}>
                {obtenerMesesDesdeIngreso(empleadoActivo.fechaIngreso).map(mes => {
                  const infoPago = calcularEstadoMes(mes, empleadoActivo);
                  const esAccionista = empleadoActivo.tipoPersonal === 'accionista';
                  
                  return (
                    <div key={mes} style={{ background: '#222', borderRadius: '12px', padding: '20px', borderLeft: `5px solid ${infoPago.color}`, position: 'relative' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                        <strong style={{ fontSize: '1.2rem', color: '#fff' }}>{formatearNombreMes(mes)}</strong>
                        <span style={{ background: `${infoPago.color}20`, color: infoPago.color, padding: '5px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>
                          {infoPago.estado}
                        </span>
                      </div>
                      
                      <div style={{ color: '#aaa', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
                        
                        {esAccionista ? (
                          <>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Utilidad Neta Negocio:</span> 
                              <span style={{ color: infoPago.utilidadDelMes > 0 ? '#4caf50' : '#ff4444'}}>{infoPago.utilidadDelMes.toFixed(2)} Bs</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Su Parte ({empleadoActivo.porcentajeAcciones}%):</span> 
                              <span style={{color: '#ff9800', fontWeight: 'bold'}}>{infoPago.montoBase.toFixed(2)} Bs</span>
                            </div>
                          </>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Sueldo Base Mensual:</span> 
                            <span>{infoPago.montoBase.toFixed(2)} Bs</span>
                          </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Pagado hasta ahora:</span> <span style={{color: '#4caf50'}}>{infoPago.pagado.toFixed(2)} Bs</span></div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #444', paddingTop: '8px', fontWeight: 'bold', color: '#fff' }}>
                          <span>Saldo a favor:</span> <span style={{color: infoPago.pendiente > 0 ? '#ff4444' : '#fff'}}>{infoPago.pendiente.toFixed(2)} Bs</span>
                        </div>
                      </div>

                      {infoPago.pendiente > 0 && (
                        <button 
                          onClick={() => { setMontoSueldoPagar(infoPago.pendiente); setModalPagoSueldo({ mes, nombreMes: formatearNombreMes(mes), pendiente: infoPago.pendiente }); }}
                          style={{ width: '100%', background: 'rgba(255, 107, 0, 0.1)', border: '1px solid #ff6b00', color: '#ff6b00', padding: '10px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s' }}>
                          Pagar Saldo Pendiente
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PESTAÑA: RENDICIONES (CON ACORDEÓN) */}
          {pestanaActiva === "rendiciones" && (
            <div style={{ background: '#1a1a1a', borderRadius: '16px', border: '1px solid #333', overflow: 'hidden' }}>
              <div style={{ padding: '20px', background: '#222', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, color: '#fff', fontSize: '1.2rem' }}>Historial de Compras y Reembolsos</h3>
                {reembolsosSeleccionados.length > 0 && (
                  <button onClick={pagarRendicionesSeleccionadas} disabled={procesando} style={{ background: '#4caf50', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 10px rgba(76,175,80,0.3)' }}>
                    <FiCreditCard size={18}/> Liquidar Seleccionados ({reembolsosSeleccionados.length})
                  </button>
                )}
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead style={{ background: '#111' }}>
                  <tr>
                    <th style={{ padding: '15px 20px', width: '50px' }}></th>
                    <th style={{ padding: '15px 20px', color: '#888' }}>Fecha / Detalle</th>
                    <th style={{ padding: '15px 20px', color: '#888' }}>Estado</th>
                    <th style={{ padding: '15px 20px', color: '#888', textAlign: 'right' }}>Monto</th>
                    <th style={{ padding: '15px 20px', width: '60px', textAlign: 'center' }}>Info</th>
                  </tr>
                </thead>
                <tbody>
                  {todasRendiciones.filter(r => r.usuario === empleadoActivo.nombre || r.usuario === empleadoActivo.email).length === 0 ? (
                    <tr><td colSpan="5" style={{ padding: '3rem', textAlign: 'center', color: '#555' }}>No hay registros de compras.</td></tr>
                  ) : (
                    todasRendiciones
                      .filter(r => r.usuario === empleadoActivo.nombre || r.usuario === empleadoActivo.email)
                      .map(reemb => {
                        const estaPendiente = reemb.estado_reembolso === "Pendiente";
                        const estaSeleccionado = reembolsosSeleccionados.includes(reemb.id);
                        const estaExpandido = comprasExpandidas.includes(reemb.id);

                        return (
                          <React.Fragment key={reemb.id}>
                            <tr style={{ borderBottom: '1px solid #222', background: estaSeleccionado ? 'rgba(76,175,80,0.05)' : 'transparent' }}>
                              <td style={{ padding: '15px 20px' }}>
                                {estaPendiente && (
                                  <div onClick={() => toggleReembolso(reemb.id)} style={{ color: estaSeleccionado ? '#4caf50' : '#555', cursor: 'pointer' }}>
                                    {estaSeleccionado ? <FiCheckSquare size={22}/> : <FiSquare size={22}/>}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '15px 20px' }}>
                                <strong style={{ color: '#fff', display: 'block' }}>{reemb.detalle || "Compra General"}</strong>
                                <span style={{ color: '#aaa', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <FiClock/> {reemb.fecha ? new Date(reemb.fecha).toLocaleDateString() : 'Sin fecha'}
                                </span>
                              </td>
                              <td style={{ padding: '15px 20px' }}>
                                <span style={{ background: estaPendiente ? 'rgba(255, 68, 68, 0.1)' : 'rgba(76, 175, 80, 0.1)', color: estaPendiente ? '#ff4444' : '#4caf50', padding: '5px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>
                                  {estaPendiente ? 'Pendiente' : 'Pagado'}
                                </span>
                              </td>
                              <td style={{ padding: '15px 20px', textAlign: 'right', fontWeight: 'bold', color: '#fff', fontSize: '1.1rem' }}>
                                {parseFloat(reemb.totalGeneral || 0).toFixed(2)} Bs
                              </td>
                              <td style={{ padding: '15px 20px', textAlign: 'center' }}>
                                <button onClick={() => toggleExpandirCompra(reemb.id)} style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer' }}>
                                  {estaExpandido ? <FiChevronUp size={24}/> : <FiChevronDown size={24}/>}
                                </button>
                              </td>
                            </tr>
                            
                            {/* ACORDEÓN DE DETALLES */}
                            {estaExpandido && (
                              <tr style={{ background: '#0e0e10' }}>
                                <td colSpan="5" style={{ padding: '15px 40px', borderBottom: '1px solid #333' }}>
                                  <div style={{ fontSize: '0.9rem' }}>
                                    <h4 style={{ color: '#ff6b00', margin: '0 0 10px 0', textTransform: 'uppercase', fontSize: '0.8rem' }}>
                                      <FiShoppingBag style={{ marginRight: '5px', verticalAlign: 'middle' }}/> Detalle de Insumos Comprados
                                    </h4>
                                    
                                    {reemb.productos && reemb.productos.length > 0 ? (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '15px', paddingLeft: '10px', borderLeft: '2px solid #333' }}>
                                        {reemb.productos.map((prod, pIdx) => (
                                          <div key={pIdx} style={{ display: 'flex', justifyContent: 'space-between', color: '#ccc' }}>
                                            <span>• {prod.cantidad} {prod.unidad || 'U.'} x {prod.nombre}</span>
                                            <span style={{ color: '#fff' }}>{parseFloat(prod.subtotal || prod.precio || 0).toFixed(2)} Bs</span>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p style={{ color: '#666', fontStyle: 'italic', marginBottom: '15px' }}>{reemb.comentario || 'Detalle manual ingresado sin desglose de productos.'}</p>
                                    )}

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', borderTop: '1px dashed #333', paddingTop: '10px', width: '300px', marginLeft: 'auto' }}>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#888' }}>
                                        <span>Subtotal Compras:</span>
                                        <span>{parseFloat(reemb.totalProductos || 0).toFixed(2)} Bs</span>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ffb300' }}>
                                        <span><FiTruck style={{ verticalAlign: 'middle' }}/> Taxi/Transporte:</span>
                                        <span>{parseFloat(reemb.gastoTransporte || 0).toFixed(2)} Bs</span>
                                      </div>
                                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4caf50', fontWeight: 'bold', borderTop: '1px solid #333', paddingTop: '5px', marginTop: '5px' }}>
                                        <span>Total Facturado:</span>
                                        <span>{parseFloat(reemb.totalGeneral || 0).toFixed(2)} Bs</span>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL PEQUEÑO PARA CONFIRMAR PAGO (SUELDO O UTILIDAD) */}
      {modalPagoSueldo && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(5px)' }}>
          <div style={{ background: '#1a1a1a', width: '400px', borderRadius: '16px', border: '1px solid #333', padding: '25px', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
            <h3 style={{ margin: '0 0 20px 0', color: '#fff', fontSize: '1.3rem' }}>
              {empleadoActivo?.tipoPersonal === 'accionista' ? 'Pagar Utilidades' : 'Confirmar Pago de Sueldo'}
            </h3>
            <p style={{ color: '#aaa', marginBottom: '15px' }}>Mes a liquidar: <strong style={{ color: '#fff', textTransform: 'capitalize' }}>{modalPagoSueldo.nombreMes}</strong></p>
            
            <div style={{ marginBottom: '25px' }}>
              <label style={{ color: '#888', fontSize: '0.9rem', marginBottom: '8px', display: 'block' }}>Monto a entregar (Bs)</label>
              <input 
                type="number" 
                value={montoSueldoPagar} 
                onChange={(e) => setMontoSueldoPagar(e.target.value)}
                style={{ width: '100%', padding: '15px', background: '#000', border: '1px solid #ff6b00', borderRadius: '8px', color: '#ff6b00', fontSize: '1.5rem', fontWeight: 'bold', textAlign: 'center', outline: 'none' }}
              />
              <small style={{ color: '#555', display: 'block', marginTop: '8px', textAlign: 'center' }}>Saldo pendiente real: {modalPagoSueldo.pendiente.toFixed(2)} Bs</small>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={() => setModalPagoSueldo(null)} style={{ flex: 1, padding: '12px', background: 'transparent', color: '#aaa', border: '1px solid #444', borderRadius: '8px', cursor: 'pointer' }}>Cancelar</button>
              <button onClick={procesarPagoSueldo} disabled={procesando} style={{ flex: 1, padding: '12px', background: '#ff6b00', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: procesando ? 'not-allowed' : 'pointer' }}>
                {procesando ? 'Procesando...' : 'Registrar Pago'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default FinanzasYNomina;