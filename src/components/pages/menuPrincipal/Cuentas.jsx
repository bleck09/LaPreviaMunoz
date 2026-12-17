import PantallaCarga from "../../utils/PantallaCarga";
import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase';
import { collection, query, where, getDocs, addDoc, orderBy, Timestamp } from 'firebase/firestore';
import { getAuth } from 'firebase/auth'; 
import { FiLock, FiFileText, FiClock, FiArchive, FiUser, FiDollarSign, FiCreditCard, FiAlertTriangle } from 'react-icons/fi';
import toast from 'react-hot-toast';

const Cuentas = () => {
  const [ordenesTurno, setOrdenesTurno] = useState([]);
  const [totalEfectivo, setTotalEfectivo] = useState(0);
  const [totalQR, setTotalQR] = useState(0);
  const [saldoInicial, setSaldoInicial] = useState(0); 
  const [fondoCambio, setFondoCambio] = useState(100); 
  
  const [historialCierres, setHistorialCierres] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  // NUEVO ESTADO PARA EL MODAL DE CONFIRMACIÓN
  const [mostrarModalConfirmacion, setMostrarModalConfirmacion] = useState(false);

  const auth = getAuth();
  const usuarioActivo = auth.currentUser?.email || auth.currentUser?.displayName || "Administrador (No logueado)";

  useEffect(() => {
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      const qCierres = query(collection(db, "cierres_caja"), orderBy("fecha", "desc"));
      const snapCierres = await getDocs(qCierres);
      const listaCierres = [];
      snapCierres.forEach(doc => {
        listaCierres.push({ id: doc.id, ...doc.data() });
      });
      setHistorialCierres(listaCierres);

      let ultimoCierreDate = null;
      if (listaCierres.length > 0) {
        setSaldoInicial(listaCierres[0].fondoCierre || 0);
        ultimoCierreDate = new Date(listaCierres[0].fecha);
      } else {
        setSaldoInicial(0);
      }

      // Ventas hechas en "Vender" desde el último cierre (o desde hoy a las 00:00 si nunca se cerró)
      const desde = ultimoCierreDate || new Date(new Date().setHours(0, 0, 0, 0));
      const snapVentas = await getDocs(query(collection(db, "ventas"), where("fecha", ">", Timestamp.fromDate(desde))));

      let e = 0, q_val = 0;
      let listaOrdenes = [];

      snapVentas.forEach(doc => {
        const v = doc.data();
        const fecha = v.fecha && v.fecha.toDate ? v.fecha.toDate() : new Date(v.fecha);
        if (isNaN(fecha)) return;
        const qr = Number(v.montoQR) || 0;
        // Efectivo que realmente quedó en el cajón = lo recibido menos el cambio devuelto
        const efectivo = Math.max(0, (Number(v.montoEfectivo) || 0) - (Number(v.cambioEntregado) || 0));
        listaOrdenes.push({
          id: doc.id, fechaPago: fecha.toISOString(), cliente: v.vendedor || "Venta", tipoPedido: "Venta",
          pagoEfectivo: efectivo, pagoQR: qr, total: Number(v.total) || 0,
          efectivoEntregadoPorCliente: Number(v.montoEfectivo) || 0, vueltoEntregado: Number(v.cambioEntregado) || 0
        });
        e += efectivo;
        q_val += qr;
      });
      
      listaOrdenes.sort((a, b) => new Date(b.fechaPago) - new Date(a.fechaPago));
      setOrdenesTurno(listaOrdenes);
      setTotalEfectivo(e);
      setTotalQR(q_val);

      const saldoFisico = e + (listaCierres.length > 0 ? listaCierres[0].fondoCierre : 0); 
      let sobrante = saldoFisico % 100; 
      let sugerido = sobrante + 100; 
      
      if (saldoFisico < sugerido) sugerido = saldoFisico;
      setFondoCambio(sugerido);

    } catch {
      toast.error("Error al cargar los datos financieros.");
    } finally {
      setCargando(false);
    }
  };

  const imprimirTicketCierre = (datosCierre) => {
    const ventanaImpresion = window.open('', '_blank', 'width=300,height=600');
    ventanaImpresion.document.write(`
      <html><head><title>Arqueo de Caja</title><style>
        @page { margin: 0; } 
        body { font-family: 'Courier New', Courier, monospace; font-size: 13px; padding: 10px; width: 260px; color: #000; }
        .text-center { text-align: center; } 
        .bold { font-weight: bold; } 
        .divider { border-top: 1px dashed #000; margin: 8px 0; } 
        .row { display: flex; justify-content: space-between; margin: 4px 0; }
      </style></head><body>
        <h3 class="text-center" style="margin: 0;">LA PREVIA MUÑOZ</h3>
        <h4 class="text-center" style="margin: 5px 0 0 0;">REPORTE DE CIERRE DE TURNO</h4>
        <div class="divider"></div>
        <div class="row"><span>Fecha:</span><span>${new Date(datosCierre.fecha).toLocaleDateString()}</span></div>
        <div class="row"><span>Hora:</span><span>${new Date(datosCierre.fecha).toLocaleTimeString()}</span></div>
        <div class="row"><span>Cajero:</span><span>${datosCierre.usuario}</span></div>
        <div class="divider"></div>
        <p class="text-center bold" style="margin: 5px 0;">--- INGRESOS DEL TURNO ---</p>
        <div class="row"><span>Fondo Inicial (Apertura):</span><span>${datosCierre.fondoApertura.toFixed(2)}</span></div>
        <div class="row"><span>Ventas Efectivo:</span><span>+ ${datosCierre.ventasEfectivo.toFixed(2)}</span></div>
        <div class="row bold"><span>EFECTIVO EN CAJÓN:</span><span>${(datosCierre.fondoApertura + datosCierre.ventasEfectivo).toFixed(2)} Bs</span></div>
        <br>
        <div class="row"><span>Ventas QR/Transf:</span><span>${datosCierre.ventasQR.toFixed(2)}</span></div>
        <div class="row bold"><span>TOTAL GANADO:</span><span>${datosCierre.totalVendido.toFixed(2)} Bs</span></div>
        <div class="divider"></div>
        <p class="text-center bold" style="margin: 5px 0;">--- RETIRO Y CAJA CHICA ---</p>
        <div class="row"><span>Se deja en Caja:</span><span>${datosCierre.fondoCierre.toFixed(2)} Bs</span></div>
        <div class="row bold" style="font-size: 16px; margin-top: 8px;"><span>EFECTIVO RETIRADO:</span><span>${datosCierre.retiroEfectivoFisico.toFixed(2)} Bs</span></div>
        <div class="divider"></div>
        <br><br><br>
        <div style="width: 180px; margin: 0 auto; border-top: 1px solid #000; text-align: center; font-size: 11px; padding-top: 5px;">
          Firma de Conformidad<br>${datosCierre.usuario}
        </div>
        <script>window.onload=function(){window.print();window.close();}</script>
      </body></html>
    `);
    ventanaImpresion.document.close();
  };

  const solicitarCierre = () => {
    if (totalEfectivo === 0 && totalQR === 0) {
      return toast.error("No hay ventas en este turno. No es necesario cerrar.");
    }
    setMostrarModalConfirmacion(true);
  };

  const ejecutarCierreReal = async () => {
    setProcesando(true);
    const toastId = toast.loading("Guardando cierre...");
    
    const ventasHoy = totalEfectivo + totalQR;
    const efectivoFisicoTotal = totalEfectivo + saldoInicial;
    const efectivoLlevadoACasa = efectivoFisicoTotal - fondoCambio;
    const granTotalGeneral = saldoInicial + ventasHoy;

    try {
      const datosCierre = {
        fecha: new Date().toISOString(),
        usuario: usuarioActivo || "Desconocido",
        ventasEfectivo: Number(totalEfectivo) || 0,
        ventasQR: Number(totalQR) || 0,
        totalVendido: Number(ventasHoy) || 0,
        fondoApertura: Number(saldoInicial) || 0,
        efectivoFisicoEnCajon: Number(efectivoFisicoTotal) || 0,
        fondoCierre: Number(fondoCambio) || 0, 
        retiroEfectivoFisico: Number(efectivoLlevadoACasa) || 0,
        retiroQRDineroBanco: Number(totalQR) || 0,
        retiroGananciaTotal: Number(efectivoLlevadoACasa + totalQR) || 0,
        granTotalFlujo: Number(granTotalGeneral) || 0
      };

      await addDoc(collection(db, "cierres_caja"), datosCierre);
      imprimirTicketCierre(datosCierre);

      toast.success("¡Cierre exitoso! Turno reiniciado.", { id: toastId });
      setMostrarModalConfirmacion(false);
      cargarDatos(); 
    } catch (e) {
      console.error("ERROR DETALLADO FIREBASE:", e); 
      toast.error("Error al guardar. Revisa la consola o las Reglas de Firebase.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <PantallaCarga enLinea />;

  const ventasHoy = totalEfectivo + totalQR;
  const efectivoFisicoTotal = totalEfectivo + saldoInicial;
  const totalGeneralCaja = saldoInicial + ventasHoy;
  const retiroEfectivoFisico = efectivoFisicoTotal - fondoCambio;
  const retiroTotal = retiroEfectivoFisico + totalQR;

  return (
    <div style={{ padding: '2rem', color: '#fff', maxWidth: '1250px', margin: 'auto' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ color: '#ff6b00', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FiArchive /> Cierre del día
        </h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <span style={{ color: '#888', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.9rem' }}>
            <FiUser color="#4caf50" /> Turno actual: <strong style={{ color: '#fff' }}>{usuarioActivo}</strong>
          </span>
          <button 
            onClick={solicitarCierre} 
            style={{ padding: '12px 25px', background: '#ff6b00', border: 'none', borderRadius: '8px', color: '#fff', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 4px 10px rgba(255, 107, 0, 0.3)' }}>
            <FiLock size={18} /> Confirmar Cierre (Cierre Z)
          </button>
        </div>
      </div>
      
      {/* TARJETAS SUPERIORES */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', marginBottom: '30px' }}>
        <div style={{ background: 'rgba(255, 107, 0, 0.05)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255, 107, 0, 0.3)' }}>
          <div style={{ color: '#ff6b00', fontSize: '0.85rem', fontWeight: 'bold', marginBottom: '5px' }}>1. CAJA CHICA (Del Cierre Anterior)</div>
          <strong style={{ fontSize: '1.6rem' }}>{saldoInicial.toFixed(2)} Bs</strong>
        </div>
        <div style={{ background: '#1a1a1a', padding: '20px', borderRadius: '12px', border: '1px solid #333' }}>
          <div style={{ color: '#888', fontSize: '0.85rem', marginBottom: '5px' }}>2. Pago en Efectivo (Turno Actual)</div>
          <strong style={{ fontSize: '1.6rem' }}>{totalEfectivo.toFixed(2)} Bs</strong>
        </div>
        <div style={{ background: '#1a1a1a', padding: '20px', borderRadius: '12px', border: '1px solid #333' }}>
          <div style={{ color: '#888', fontSize: '0.85rem', marginBottom: '5px' }}>3. Pago en QR (Turno Actual)</div>
          <strong style={{ fontSize: '1.6rem' }}>{totalQR.toFixed(2)} Bs</strong>
        </div>

        <div style={{ background: '#222', padding: '20px', borderRadius: '12px', border: '1px dashed #666' }}>
          <div style={{ color: '#ccc', fontSize: '0.85rem', marginBottom: '5px' }}>4. Total Ventas del Turno (2 + 3)</div>
          <strong style={{ fontSize: '1.6rem', color: '#fff' }}>{ventasHoy.toFixed(2)} Bs</strong>
        </div>
        <div style={{ background: 'rgba(76, 175, 80, 0.05)', padding: '20px', borderRadius: '12px', border: '1px solid #4caf50' }}>
          <div style={{ color: '#4caf50', fontSize: '0.85rem', marginBottom: '5px' }}>5. TOTAL EFECTIVO FÍSICO (1 + 2)</div>
          <strong style={{ fontSize: '1.6rem', color: '#4caf50' }}>{efectivoFisicoTotal.toFixed(2)} Bs</strong>
        </div>
        <div style={{ background: 'rgba(33, 150, 243, 0.05)', padding: '20px', borderRadius: '12px', border: '1px solid #2196f3' }}>
          <div style={{ color: '#2196f3', fontSize: '0.85rem', marginBottom: '5px' }}>6. Total General a Cuadrar (1 + 4)</div>
          <strong style={{ fontSize: '1.6rem', color: '#2196f3' }}>{totalGeneralCaja.toFixed(2)} Bs</strong>
        </div>
      </div>

      {/* MÓDULO DE DECISIÓN */}
      <div style={{ background: '#111', padding: '25px', borderRadius: '12px', marginBottom: '30px', border: '1px solid #4caf50', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
        <h4 style={{ margin: '0 0 15px 0', display: 'flex', alignItems: 'center', gap: '8px', color: '#fff' }}>
          <FiLock style={{color: '#ff6b00'}}/> Arqueo Final: Dinero Físico vs QR Bancario
        </h4>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
          <div style={{ flex: 1, background: '#222', padding: '15px', borderRadius: '8px', border: '1px solid #444' }}>
            <label style={{ fontSize: '0.9rem', color: '#888', display: 'block', marginBottom: '8px' }}>Dejar en cajón para el sgte. turno:</label>
            <input 
              type="number" 
              value={fondoCambio} 
              onChange={(e) => setFondoCambio(Number(e.target.value))}
              style={{ width: '100%', padding: '15px', borderRadius: '8px', background: '#000', color: '#ff6b00', border: '1px solid #ff6b00', fontSize: '1.5rem', fontWeight: 'bold', outline: 'none' }} 
            />
          </div>
          <div style={{ flex: 2, display: 'flex', gap: '15px' }}>
            <div style={{ flex: 1, background: 'rgba(76, 175, 80, 0.1)', padding: '15px', borderRadius: '8px', border: '1px dashed #4caf50', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: '0.85rem', color: '#4caf50', display: 'flex', alignItems: 'center', gap:'5px' }}><FiDollarSign/> Efectivo a casa:</div>
              <strong style={{ fontSize: '2rem', color: '#4caf50', display: 'block', marginTop: '5px' }}>{retiroEfectivoFisico.toFixed(2)}</strong>
            </div>
            <div style={{ flex: 1, background: 'rgba(156, 39, 176, 0.1)', padding: '15px', borderRadius: '8px', border: '1px dashed #9c27b0', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: '0.85rem', color: '#c2185b', display: 'flex', alignItems: 'center', gap:'5px' }}><FiCreditCard/> QR/Banco:</div>
              <strong style={{ fontSize: '2rem', color: '#c2185b', display: 'block', marginTop: '5px' }}>{totalQR.toFixed(2)}</strong>
            </div>
            <div style={{ flex: 1, background: 'rgba(255, 255, 255, 0.1)', padding: '15px', borderRadius: '8px', border: '1px solid #888', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div style={{ fontSize: '0.85rem', color: '#ccc' }}>Ganancia Llevada:</div>
              <strong style={{ fontSize: '2rem', color: '#fff', display: 'block', marginTop: '5px' }}>{retiroTotal.toFixed(2)}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* TABLAS INFERIORES */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        <div>
          <h3 style={{ marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}>
            <FiFileText color="#2196f3"/> Transacciones del Turno Actual
          </h3>
          <div style={{ background: '#1a1a1a', borderRadius: '12px', border: '1px solid #333', overflow: 'hidden', height: '400px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff', fontSize: '0.8rem' }}>
              <thead style={{ position: 'sticky', top: 0, background: '#333', zIndex: 1 }}>
                <tr style={{ textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px' }}>Hora</th>
                  <th style={{ padding: '10px 8px' }}>Detalle</th>
                  <th style={{ padding: '10px 8px' }}>Efectivo</th>
                  <th style={{ padding: '10px 8px' }}>QR</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Neto</th>
                </tr>
              </thead>
              <tbody>
                {ordenesTurno.length === 0 ? (
                  <tr><td colSpan="5" style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>No hay ventas en este turno.</td></tr>
                ) : (
                  ordenesTurno.map(o => (
                    <tr key={o.id} style={{ borderBottom: '1px solid #2a2a2a' }}>
                      <td style={{ padding: '10px 8px', color: '#888' }}><FiClock style={{marginRight:3}}/>{new Date(o.fechaPago).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
                      <td style={{ padding: '10px 8px', fontWeight: 'bold' }}>{o.cliente}</td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ color: '#aaa', fontSize: '0.75rem' }}>Rec: {(o.efectivoEntregadoPorCliente || o.pagoEfectivo).toFixed(2)}</div>
                        <div style={{ color: '#ff4444', fontSize: '0.75rem' }}>Vuel: {(o.vueltoEntregado || 0).toFixed(2)}</div>
                        <strong style={{ color: '#4caf50' }}>{o.pagoEfectivo.toFixed(2)}</strong>
                      </td>
                      <td style={{ padding: '10px 8px', color: '#c2185b', fontWeight: 'bold' }}>{o.pagoQR.toFixed(2)}</td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 'bold', color: '#ff6b00', fontSize: '0.9rem' }}>{o.total.toFixed(2)} Bs</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 style={{ marginBottom: '15px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}>
            <FiArchive color="#4caf50"/> Registro Histórico de Cierres
          </h3>
          <div style={{ background: '#1a1a1a', borderRadius: '12px', border: '1px solid #333', overflow: 'hidden', height: '400px', overflowY: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff', fontSize: '0.8rem' }}>
              <thead style={{ position: 'sticky', top: 0, background: '#333', zIndex: 1 }}>
                <tr style={{ textAlign: 'left' }}>
                  <th style={{ padding: '10px 8px' }}>Fecha y Turno</th>
                  <th style={{ padding: '10px 8px' }}>Fondo de Caja Chica</th>
                  <th style={{ padding: '10px 8px' }}>Ventas del Turno</th>
                  <th style={{ padding: '10px 8px' }}>Desglose Retirado</th>
                </tr>
              </thead>
              <tbody>
                {historialCierres.length === 0 ? (
                  <tr><td colSpan="4" style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>No hay cierres previos.</td></tr>
                ) : (
                  historialCierres.map(cierre => (
                    <tr key={cierre.id} style={{ borderBottom: '1px solid #2a2a2a' }}>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ fontWeight: 'bold', fontSize: '0.85rem' }}>{new Date(cierre.fecha).toLocaleDateString()}</div>
                        <div style={{ color: '#888', fontSize: '0.75rem', marginTop: '3px', display:'flex', alignItems:'center', gap:'3px' }}><FiUser/> {cierre.usuario}</div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ color: '#888', fontSize: '0.75rem' }}>Empezó con: {cierre.fondoApertura?.toFixed(2)}</div>
                        <div style={{ color: '#4caf50', fontWeight: 'bold', marginTop: '2px' }}>Dejó: {cierre.fondoCierre?.toFixed(2)}</div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ color: '#aaa', fontSize: '0.75rem' }}>Efe: {cierre.ventasEfectivo?.toFixed(2)}</div>
                        <div style={{ color: '#aaa', fontSize: '0.75rem' }}>QR: {cierre.ventasQR?.toFixed(2)}</div>
                        <strong style={{ color: '#ffb300', display: 'block', marginTop: '2px' }}>Total: {cierre.totalVendido?.toFixed(2)} Bs</strong>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ color: '#aaa', fontSize: '0.75rem' }}>Físico: {cierre.retiroEfectivoFisico?.toFixed(2)}</div>
                        <div style={{ color: '#c2185b', fontSize: '0.75rem' }}>QR: {cierre.retiroQRDineroBanco?.toFixed(2)}</div>
                        <strong style={{ color: '#2196f3', display: 'block', marginTop: '2px' }}>Total: {cierre.retiroGananciaTotal?.toFixed(2)} Bs</strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL DE CONFIRMACIÓN DE CIERRE */}
      {mostrarModalConfirmacion && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '450px', background: '#1a1a1a', borderRadius: '16px', border: '1px solid #444', overflow: 'hidden', boxShadow: '0 20px 50px rgba(0,0,0,0.7)' }}>
            
            <div style={{ background: '#ffb300', padding: '20px', textAlign: 'center' }}>
              <FiAlertTriangle size={50} color="#000" />
              <h2 style={{ color: '#000', margin: '10px 0 0 0' }}>¿Confirmar Cierre Z?</h2>
            </div>
            
            <div style={{ padding: '25px', color: '#fff', textAlign: 'center' }}>
              <p style={{ fontSize: '1.1rem', color: '#ccc', marginBottom: '20px' }}>
                Estás a punto de finalizar el turno actual. 
              </p>
              <div style={{ background: '#222', padding: '15px', borderRadius: '8px', border: '1px solid #333', marginBottom: '25px' }}>
                <span style={{ display: 'block', color: '#888', fontSize: '0.9rem' }}>Responsable del cierre:</span>
                <strong style={{ fontSize: '1.2rem', color: '#ff6b00' }}>{usuarioActivo}</strong>
              </div>
              <p style={{ fontSize: '0.9rem', color: '#888' }}>
                Esto imprimirá el reporte, guardará los totales y pondrá los contadores de ventas a 0.00 para el próximo turno.
              </p>
            </div>

            <div style={{ display: 'flex', borderTop: '1px solid #333' }}>
              <button 
                onClick={() => setMostrarModalConfirmacion(false)}
                style={{ flex: 1, padding: '15px', background: 'transparent', border: 'none', color: '#888', fontWeight: 'bold', cursor: 'pointer', borderRight: '1px solid #333' }}>
                Cancelar
              </button>
              <button 
                onClick={ejecutarCierreReal}
                disabled={procesando}
                style={{ flex: 1, padding: '15px', background: '#ff6b00', border: 'none', color: '#fff', fontWeight: 'bold', cursor: procesando ? 'not-allowed' : 'pointer' }}>
                {procesando ? 'Cerrando...' : 'Sí, Cerrar Caja'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Cuentas;