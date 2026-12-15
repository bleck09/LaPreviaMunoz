import { confirmar } from "../../utils/Confirmar";
import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase'; 
import { collection, getDocs, addDoc, doc, updateDoc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { FiPlus, FiList, FiEdit2, FiSave, FiX, FiCheckCircle, FiAlertCircle, FiDollarSign, FiFileText, FiCalendar } from 'react-icons/fi';
import toast from 'react-hot-toast';

const GastosYResultados = () => {
  const [gastosFijos, setGastosFijos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const fechaHoy = new Date();
  const mesActual = `${fechaHoy.getFullYear()}-${String(fechaHoy.getMonth() + 1).padStart(2, '0')}`;
  const [filtroMes, setFiltroMes] = useState(mesActual);

  const [concepto, setConcepto] = useState("Luz Eléctrica");
  const [monto, setMonto] = useState("");
  const [mesServicioRegistro, setMesServicioRegistro] = useState(mesActual); 

  const [gastoEditandoId, setGastoEditandoId] = useState(null);
  const [montoEditado, setMontoEditado] = useState("");

  const auth = getAuth();
  const usuarioActual = auth.currentUser;

  const cargarDatos = async () => {
    try {
      const gastosSnap = await getDocs(collection(db, "gastos_operativos"));
      const listaGastos = [];
      gastosSnap.forEach(doc => listaGastos.push({ id: doc.id, ...doc.data() }));
      listaGastos.sort((a, b) => new Date(b.fechaRegistro) - new Date(a.fechaRegistro));
      setGastosFijos(listaGastos);
    } catch {
      toast.error("Error al cargar los recibos.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarDatos(); }, []);
  useEffect(() => { setMesServicioRegistro(filtroMes); }, [filtroMes]);

  const registrarGastoFijo = async (e) => {
    e.preventDefault();
    if (!monto || parseFloat(monto) <= 0) return toast.error("Ingresa un monto válido.");

    setProcesando(true);
    try {
      await addDoc(collection(db, "gastos_operativos"), {
        concepto,
        mesServicio: mesServicioRegistro,
        monto: parseFloat(monto),
        estado: "Pendiente",
        fechaRegistro: new Date().toISOString()
      });
      toast.success("Factura/Deuda registrada correctamente.");
      setConcepto("Luz Eléctrica");
      setMonto("");
      cargarDatos();
    } catch {
      toast.error("Error al registrar el gasto.");
    } finally {
      setProcesando(false);
    }
  };

  const iniciarEdicionGasto = (gasto) => {
    setGastoEditandoId(gasto.id);
    setMontoEditado(gasto.monto.toString());
  };

  const guardarEdicionGasto = async (id) => {
    if (!montoEditado || parseFloat(montoEditado) <= 0) return toast.error("El monto no puede ser cero.");
    
    setProcesando(true);
    const toastId = toast.loading("Actualizando monto...");
    try {
      await updateDoc(doc(db, "gastos_operativos", id), { monto: parseFloat(montoEditado) });
      toast.success("Monto actualizado con éxito.", { id: toastId });
      setGastoEditandoId(null);
      cargarDatos();
    } catch {
      toast.error("Error al actualizar.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  const pagarGasto = async (gasto) => {
    if (!(await confirmar({ titulo: "¿Confirmar el pago?", mensaje: `Se registrará el pago de ${gasto.monto.toFixed(2)} Bs por ${gasto.concepto}.`, textoOk: "Sí, pagar" }))) return;
    if (!usuarioActual) return toast.error("Sesión requerida.");

    setProcesando(true);
    const toastId = toast.loading("Procesando pago en tesorería...");
    try {
      const auditor = usuarioActual.displayName || usuarioActual.email;
      const fechaPago = new Date().toISOString();

      await updateDoc(doc(db, "gastos_operativos", gasto.id), {
        estado: "Pagado",
        fechaPago: fechaPago,
        pagadoPor: auditor
      });

      await addDoc(collection(db, "movimientos_financieros"), {
        tipo: "Egreso - Operativo",
        concepto: `Pago de ${gasto.concepto} (Mes: ${gasto.mesServicio})`,
        totalPagado: gasto.monto,
        fecha: fechaPago,
        registradoPor: auditor
      });

      toast.success("Pago auditado con éxito.", { id: toastId });
      cargarDatos();
    } catch  {
      toast.error("Hubo un problema al pagar.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <div style={{ padding: '2rem', color: '#fff' }}>Cargando módulo de facturas...</div>;

  const gastosDelMes = gastosFijos.filter(g => g.mesServicio === filtroMes || (g.fechaRegistro && g.fechaRegistro.startsWith(filtroMes)));

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '1400px', margin: 'auto' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FiFileText color="#ff6b00" size={28}/> Gestión de Facturas y Servicios
          </h2>
          <p style={{ color: '#888', marginTop: '5px', marginBottom: 0, fontSize: '0.9rem' }}>Registra y liquida los alquileres, luz, agua y otros costos fijos.</p>
        </div>
        <div style={{ background: '#1a1a1a', padding: '5px', borderRadius: '8px', border: '1px solid #444', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <FiCalendar color="#ff6b00" style={{marginLeft: '10px'}}/>
          <input type="month" value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)} style={{ background: 'transparent', color: '#fff', border: 'none', padding: '10px', fontSize: '1rem', cursor: 'pointer', outline: 'none', fontWeight: 'bold' }} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2.5fr', gap: '2rem', alignItems: 'start' }}>
        
        <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '1.5rem', border: '1px solid #333', borderTop: '4px solid #ff6b00' }}>
          <h3 style={{ color: '#ff6b00', marginTop: 0, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}><FiPlus/> Ingresar Factura</h3>
          <form onSubmit={registrarGastoFijo} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div>
              <label style={{ display: 'block', color: '#aaa', marginBottom: '6px', fontSize: '0.85rem' }}>Concepto</label>
              <select value={concepto} onChange={(e) => setConcepto(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none' }}>
                <option value="Luz Eléctrica">Luz Eléctrica</option>
                <option value="Agua Potable">Agua Potable</option>
                <option value="Internet / Teléfono">Internet / Teléfono</option>
                <option value="Alquiler del Local">Alquiler del Local</option>
                <option value="Mantenimiento">Mantenimiento y Reparaciones</option>
                <option value="Otros Gastos">Otros Gastos</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', color: '#aaa', marginBottom: '6px', fontSize: '0.85rem' }}>Mes de Servicio</label>
              <input type="month" value={mesServicioRegistro} onChange={(e) => setMesServicioRegistro(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none' }} />
            </div>
            <div>
              <label style={{ display: 'block', color: '#aaa', marginBottom: '6px', fontSize: '0.85rem' }}>Monto (Bs)</label>
              <input type="number" step="0.50" placeholder="Ej. 350.00" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none', fontSize: '1.1rem', fontWeight: 'bold' }} required />
            </div>
            <button type="submit" disabled={procesando} style={{ padding: '14px', background: '#ff6b00', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: procesando ? 'not-allowed' : 'pointer', marginTop: '5px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
              <FiSave size={18}/> Guardar Deuda
            </button>
          </form>
        </div>

        <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '1.5rem', border: '1px solid #333' }}>
          <h3 style={{ color: '#fff', marginTop: 0, marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}><FiList color="#ff6b00" /> Registro de Pagos Operativos</h3>
          {gastosDelMes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: '#666', fontStyle: 'italic' }}>No hay facturas registradas en este período.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead style={{ background: '#222' }}>
                  <tr>
                    <th style={{ padding: '15px', color: '#888', fontWeight: '600' }}>Concepto</th>
                    <th style={{ padding: '15px', color: '#888', fontWeight: '600' }}>Mes Cobrado</th>
                    <th style={{ padding: '15px', color: '#888', fontWeight: '600', textAlign: 'right' }}>Monto (Bs)</th>
                    <th style={{ padding: '15px', color: '#888', fontWeight: '600', textAlign: 'center' }}>Estado</th>
                    <th style={{ padding: '15px', color: '#888', fontWeight: '600', textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {gastosDelMes.map(gasto => {
                    const esPagado = gasto.estado === "Pagado";
                    return (
                      <tr key={gasto.id} style={{ borderBottom: '1px solid #2a2a2a', transition: '0.2s', ':hover': {background: '#222'} }}>
                        <td style={{ padding: '15px', color: '#fff', fontWeight: 'bold' }}>{gasto.concepto}</td>
                        <td style={{ padding: '15px', color: '#aaa' }}>{gasto.mesServicio}</td>
                        <td style={{ padding: '15px', textAlign: 'right' }}>
                          {gastoEditandoId === gasto.id ? (
                            <input type="number" step="0.50" value={montoEditado} onChange={(e) => setMontoEditado(e.target.value)} style={{ width: '90px', padding: '6px', borderRadius: '4px', border: '1px solid #2196f3', background: '#000', color: '#2196f3', textAlign: 'right', fontWeight: 'bold', outline: 'none' }} />
                          ) : (
                            <span style={{ color: esPagado ? '#4caf50' : '#ffb300', fontWeight: 'bold', fontSize: '1.05rem' }}>{gasto.monto.toFixed(2)}</span>
                          )}
                        </td>
                        <td style={{ padding: '15px', textAlign: 'center' }}>
                          <span style={{ background: esPagado ? 'rgba(76, 175, 80, 0.1)' : 'rgba(255, 179, 0, 0.1)', color: esPagado ? '#4caf50' : '#ffb300', padding: '4px 10px', borderRadius: '6px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 'bold' }}>
                            {esPagado ? <><FiCheckCircle/> Cancelado</> : <><FiAlertCircle/> Pendiente</>}
                          </span>
                        </td>
                        <td style={{ padding: '15px', textAlign: 'center' }}>
                          {esPagado ? <span style={{ color: '#555', fontSize: '0.8rem', fontStyle: 'italic' }}>Bloqueado</span> : (
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                              {gastoEditandoId === gasto.id ? (
                                <>
                                  <button onClick={() => setGastoEditandoId(null)} style={{ background: '#333', color: '#fff', border: 'none', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}><FiX size={16}/></button>
                                  <button onClick={() => guardarEdicionGasto(gasto.id)} disabled={procesando} style={{ background: '#2196f3', color: '#fff', border: 'none', padding: '6px', borderRadius: '6px', cursor: 'pointer' }}><FiSave size={16}/></button>
                                </>
                              ) : (
                                <>
                                  <button onClick={() => iniciarEdicionGasto(gasto)} title="Editar Monto" style={{ background: 'transparent', color: '#2196f3', border: '1px solid #2196f3', padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 'bold' }}><FiEdit2 size={14}/> Editar</button>
                                  <button onClick={() => pagarGasto(gasto)} disabled={procesando} title="Pagar Factura" style={{ background: '#ffb300', color: '#000', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.8rem', fontWeight: 'bold' }}><FiDollarSign size={14}/> Pagar</button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GastosYResultados;