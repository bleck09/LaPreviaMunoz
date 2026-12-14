import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, updateDoc, query, where, getDoc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth'; 
import { FiAlertTriangle, FiPlus, FiTrash2, FiShoppingCart, FiCheck, FiX, FiUser, FiTruck, FiList, FiAlertCircle } from 'react-icons/fi';
import toast from 'react-hot-toast';

const ListaCompras = () => {
  const [inventario, setInventario] = useState([]);
  const [listaPendiente, setListaPendiente] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const [insumoSeleccionado, setInsumoSeleccionado] = useState("");
  const [mostrarModal, setMostrarModal] = useState(false);
  const [gastosPasaje, setGastosPasaje] = useState("");
  const [detallesCompra, setDetallesCompra] = useState({});

  const auth = getAuth();
  const usuarioActual = auth.currentUser;

  const cargarDatos = async () => {
    try {
      const invSnapshot = await getDocs(collection(db, "inventario"));
      const listaInv = [];
      invSnapshot.forEach((doc) => {
        listaInv.push({ id: doc.id, ...doc.data() });
      });
      setInventario(listaInv);

      const q = query(collection(db, "lista_compras"), where("estado", "==", "Pendiente"));
      const comprasSnapshot = await getDocs(q);
      const listaComp = [];
      comprasSnapshot.forEach((doc) => {
        listaComp.push({ id: doc.id, ...doc.data() });
      });
      setListaPendiente(listaComp);
    } catch {
      toast.error("Hubo un problema al cargar la información.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarDatos(); }, []);

  // LÓGICA DE CONTROL DEL DOBLE SEMÁFORO (ADAPTADO AL NUEVO INVENTARIO)
  const calcularNivelAlerta = (insumo) => {
    const stock = parseFloat(insumo.stockActual) || 0;
    const rojo = parseFloat(insumo.alertaRoja) || 0;
    const amarillo = parseFloat(insumo.alertaAmarilla) || 0;
    
    // Si no configuró las nuevas alertas rojas, usamos el stockMinimo antiguo por retrocompatibilidad
    const limiteCritico = rojo > 0 ? rojo : (parseFloat(insumo.stockMinimo) || 0);

    if (stock <= limiteCritico) {
      return { nivel: 1, color: "#ff4444", texto: "Emergencia / Agotado" };
    }
    if (stock <= amarillo && amarillo > 0) {
      return { nivel: 2, color: "#ffb300", texto: "Advertencia / Stock Bajo" };
    }
    return { nivel: 3, color: "#4caf50", texto: "Estable" };
  };

  const agregarALista = async (insumoId) => {
    if (!insumoId) return;
    const insumo = inventario.find(i => i.id === insumoId);
    if (!insumo) return;

    const yaExiste = listaPendiente.find(item => item.insumoId === insumoId);
    if (yaExiste) return toast.error(`${insumo.nombre} ya está en la lista.`);

    setProcesando(true);
    try {
      await addDoc(collection(db, "lista_compras"), {
        insumoId: insumo.id,
        nombre: insumo.nombre,
        categoria: insumo.categoria,
        unidadCompra: insumo.unidadCompra || "Unidad", 
        unidadReceta: insumo.medidaReceta || insumo.unidadReceta || "u",
        estado: "Pendiente",
        fechaSolicitud: new Date().toISOString()
      });
      
      toast.success(`${insumo.nombre} agregado a pendientes.`);
      setInsumoSeleccionado("");
      cargarDatos();
    } catch {
      toast.error("No se pudo agregar a la lista.");
    } finally {
      setProcesando(false);
    }
  };

  const eliminarDeLista = async (idLista) => {
    try {
      await deleteDoc(doc(db, "lista_compras", idLista));
      toast.success("Retirado de la lista.");
      cargarDatos();
    } catch {
      toast.error("Error al quitar el insumo.");
    }
  };

  // MAGIA MATEMÁTICA: INICIALIZAR EL MODAL DE MERCADO CON LAS PRESENTACIONES
  const abrirMercado = () => {
    const initialDetails = {};
    listaPendiente.forEach(item => {
      const insumoData = inventario.find(i => i.id === item.insumoId);
      
      // Intentamos cargar las presentaciones nuevas. Si es un insumo viejo, le creamos una por defecto.
      let presentacionesDisponibles = [{ nombre: item.unidadCompra, rendimiento: 1 }];
      if (insumoData && insumoData.presentaciones && insumoData.presentaciones.length > 0) {
        presentacionesDisponibles = insumoData.presentaciones;
      } else if (insumoData && insumoData.equivalencia) {
        presentacionesDisponibles = [{ nombre: insumoData.unidadCompra, rendimiento: parseFloat(insumoData.equivalencia) }];
      }

      initialDetails[item.id] = { 
        comprado: false, 
        cantidadComprada: "", // Ej: 2 (Frascos)
        presentacionSeleccionada: 0, // Índice de la presentación elegida en el array
        presentaciones: presentacionesDisponibles,
        costoTotal: "" 
      };
    });
    setDetallesCompra(initialDetails);
    setGastosPasaje("");
    setMostrarModal(true);
  };

  const handleDetalleChange = (idLista, campo, valor) => {
    setDetallesCompra(prev => ({
      ...prev,
      [idLista]: { ...prev[idLista], [campo]: valor }
    }));
  };

  const registrarCompras = async () => {
    if (!usuarioActual) return toast.error("Error de sesión: No se detecta un usuario activo.");

    const nombreComprador = usuarioActual.displayName || usuarioActual.email;
    setProcesando(true);
    const toastId = toast.loading("Calculando metrología y actualizando inventario...");

    try {
      let totalGastadoEnProductos = 0;
      const productosComprados = [];

      for (const item of listaPendiente) {
        const detalle = detallesCompra[item.id];
        
        if (detalle && detalle.comprado) {
          const costo = parseFloat(detalle.costoTotal) || 0;
          const cantidadEmpaques = parseFloat(detalle.cantidadComprada) || 0;
          
          if (cantidadEmpaques <= 0 || costo < 0) {
            toast.error(`Verifica los datos de ${item.nombre}`);
            toast.dismiss(toastId);
            setProcesando(false);
            return;
          }

          // CÁLCULO MÁGICO: Multiplicar los empaques por el rendimiento de esa presentación
          const presentacionElegida = detalle.presentaciones[detalle.presentacionSeleccionada];
          const rendimiento = parseFloat(presentacionElegida.rendimiento) || 1;
          const cantidadRealAReceta = cantidadEmpaques * rendimiento; // Ej: 2 * 485ml = 970ml

          totalGastadoEnProductos += costo;
          productosComprados.push({
            nombre: `${item.nombre} (${cantidadEmpaques} ${presentacionElegida.nombre})`,
            cantidad: cantidadRealAReceta,
            unidad: item.unidadReceta, // g, ml, u
            subtotal: costo
          });

          // Actualizamos el Inventario Maestro con el valor matemático
          const invRef = doc(db, "inventario", item.insumoId);
          const invSnap = await getDoc(invRef);
          if (invSnap.exists()) {
            const stockAnterior = parseFloat(invSnap.data().stockActual) || 0;
            await updateDoc(invRef, { stockActual: stockAnterior + cantidadRealAReceta });
          }

          // Archivamos la compra en la lista pendiente
          await updateDoc(doc(db, "lista_compras", item.id), {
            estado: "Comprado",
            fechaCompra: new Date().toISOString(),
            comprador: nombreComprador,
            costo: costo
          });
        }
      }

      if (productosComprados.length > 0) {
        const pasaje = parseFloat(gastosPasaje) || 0;
        await addDoc(collection(db, "compras_y_rendiciones"), {
          usuario: nombreComprador,
          uid_usuario: usuarioActual.uid,
          fecha: new Date().toISOString(),
          productos: productosComprados, 
          totalProductos: totalGastadoEnProductos,
          gastoTransporte: pasaje,
          totalGeneral: totalGastadoEnProductos + pasaje,
          estado_reembolso: "Pendiente"
        });

        toast.success("¡Conversiones y Rendición registradas correctamente!", { id: toastId });
        setMostrarModal(false);
        cargarDatos();
      } else {
        toast.error("No marcaste ningún producto como comprado.", { id: toastId });
      }

    } catch (error) {
      console.error(error);
      toast.error("Hubo un error al registrar las compras.", { id: toastId });
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) return <div style={{ color: '#fff', padding: '2rem' }}>Cargando módulo de abastecimiento...</div>;

  // Filtrar sugerencias (Niveles 1 y 2, ordenados por prioridad)
  const sugerencias = inventario
    .filter(insumo => {
      const alerta = calcularNivelAlerta(insumo);
      return (alerta.nivel === 1 || alerta.nivel === 2) && !listaPendiente.find(item => item.insumoId === insumo.id);
    })
    .sort((a, b) => calcularNivelAlerta(a).nivel - calcularNivelAlerta(b).nivel);

  return (
    <div className="lista-compras" style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto', color: '#fff' }}>
      
      {/* HEADER DE CONTROL */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FiShoppingCart color="#ff6b00" size={28}/> Planificación de Compras y Abastecimiento
          </h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Gestiona faltantes del almacén basados en el semáforo inteligente.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.21fr 1fr', gap: '2rem', alignItems: 'start' }}>
        
        {/* PANEL IZQUIERDO: DETECTOR DE SEMÁFOROS (NUEVO ORDEN) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div style={{ background: '#1a1a1a', padding: '20px', borderRadius: '16px', border: '1px solid #333' }}>
            <h3 style={{ margin: '0 0 15px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}>
              <FiAlertTriangle color="#ffb300"/> Faltantes del Sistema (Sugeridos)
            </h3>
            
            {sugerencias.length === 0 ? (
              <p style={{ color: '#666', fontStyle: 'italic', margin: 0, fontSize: '0.9rem' }}>El almacén se encuentra estable. Ningún insumo requiere compra urgente.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '400px', overflowY: 'auto', paddingRight: '5px' }}>
                {sugerencias.map(insumo => {
                  const alerta = calcularNivelAlerta(insumo);
                  const unidadMuestra = insumo.medidaReceta || insumo.unidadReceta || "u";
                  return (
                    <div key={insumo.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#222', padding: '12px 15px', borderRadius: '8px', borderLeft: `4px solid ${alerta.color}` }}>
                      <div>
                        <strong style={{ color: '#fff', display: 'block' }}>{insumo.nombre}</strong>
                        <span style={{ color: alerta.color, fontSize: '0.8rem', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {alerta.nivel === 1 ? <FiAlertCircle size={14}/> : <FiAlertTriangle size={14}/>}
                          {alerta.texto} ({parseFloat(insumo.stockActual||0).toFixed(2)} {unidadMuestra})
                        </span>
                      </div>
                      <button 
                        onClick={() => agregarALista(insumo.id)}
                        disabled={procesando}
                        style={{ background: alerta.color, color: '#000', border: 'none', padding: '8px 15px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold', fontSize: '0.85rem' }}>
                        Añadir
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* AGREGAR DE FORMA MANUAL */}
          <div style={{ background: '#1a1a1a', padding: '20px', borderRadius: '16px', border: '1px solid #333' }}>
            <h4 style={{ margin: '0 0 15px 0', color: '#ff6b00', display: 'flex', alignItems: 'center', gap: '5px' }}><FiPlus/> Añadir Manual a la Orden</h4>
            <div style={{ display: 'flex', gap: '10px' }}>
              <select 
                value={insumoSeleccionado} 
                onChange={(e) => setInsumoSeleccionado(e.target.value)}
                style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none' }}>
                <option value="">-- Selecciona un Insumo del Almacén --</option>
                {inventario.map(insumo => (
                  <option key={insumo.id} value={insumo.id} disabled={listaPendiente.find(i => i.insumoId === insumo.id)}>
                    {insumo.nombre} {listaPendiente.find(i => i.insumoId === insumo.id) ? '(Ya en lista)' : ''}
                  </option>
                ))}
              </select>
              <button 
                onClick={() => agregarALista(insumoSeleccionado)}
                disabled={!insumoSeleccionado || procesando}
                style={{ background: '#ff6b00', color: '#fff', padding: '12px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center' }}>
                Añadir
              </button>
            </div>
          </div>
        </div>

        {/* PANEL DERECHO: DETALLE DE LA LISTA DE COMPRAS PENDIENTE */}
        <div style={{ background: '#1a1a1a', padding: '25px', borderRadius: '16px', border: '1px solid #333', display: 'flex', flexDirection: 'column' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '1.1rem' }}>
            <span style={{display:'flex', alignItems:'center', gap:'8px'}}><FiList color="#ff6b00"/> Lista de Compras Actual</span>
            <span style={{ background: 'rgba(255,107,0,0.1)', border: '1px solid rgba(255,107,0,0.3)', color: '#ff6b00', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', fontWeight: 'bold' }}>{listaPendiente.length} Ítems</span>
          </h3>

          {listaPendiente.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: '#666', fontStyle: 'italic' }}>La lista de compras está limpia.</div>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px', maxHeight: '450px', overflowY: 'auto', paddingRight: '5px' }}>
                {listaPendiente.map(item => (
                  <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 15px', background: '#222', borderRadius: '8px', borderLeft: '3px solid #ff6b00' }}>
                    <div>
                      <strong style={{ color: '#fff', fontSize: '1rem', display: 'block' }}>{item.nombre}</strong>
                      <small style={{ color: '#888' }}>Categoria: {item.categoria}</small>
                    </div>
                    <button 
                      onClick={() => eliminarDeLista(item.id)}
                      style={{ background: 'transparent', border: 'none', color: '#ff4444', cursor: 'pointer', padding: '5px', display: 'flex', alignItems: 'center' }}>
                      <FiTrash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>

              <button 
                onClick={abrirMercado}
                style={{ width: '100%', background: '#4caf50', color: '#fff', padding: '15px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '1.05rem', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', boxShadow: '0 4px 12px rgba(76,175,80,0.2)' }}>
                <FiShoppingCart size={18}/> Ir a Pagar / Rendir Cuentas
              </button>
            </>
          )}
        </div>

      </div>

      {/* ========================================================= */}
      {/* MODAL DE RENDICIÓN CON MAGIA METROLÓGICA Y PRESENTACIONES */}
      {/* ========================================================= */}
      {mostrarModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1000, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)' }}>
          <div style={{ width: '650px', maxWidth: '95%', height: '85vh', background: '#1a1a1a', borderRadius: '16px', border: '1px solid #444', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 25px 50px rgba(0,0,0,0.5)' }}>
            
            <div style={{ padding: '15px 20px', background: '#111', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FiShoppingCart color="#ff6b00"/> Rendición de Gastos del Mercado</h3>
              <button onClick={() => setMostrarModal(false)} style={{ background: 'transparent', border: 'none', color: '#888', cursor: 'pointer', display: 'flex' }}><FiX size={22}/></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
              
              <div style={{ padding: '12px 15px', background: 'rgba(76, 175, 80, 0.05)', borderRadius: '8px', border: '1px dashed #4caf50', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FiUser color="#4caf50"/>
                <span style={{ fontSize: '0.85rem', color: '#ccc' }}>Auditoría: Comprador registrado como <strong style={{color:'#fff'}}>{usuarioActual?.displayName || usuarioActual?.email}</strong></span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {listaPendiente.map(item => {
                  const detalle = detallesCompra[item.id];
                  if (!detalle) return null;

                  // Lógica matemática para visualización
                  const presentacionElegida = detalle.presentaciones[detalle.presentacionSeleccionada];
                  const rendimientoUnitario = parseFloat(presentacionElegida?.rendimiento) || 1;
                  const cantidadCalculada = (parseFloat(detalle.cantidadComprada) || 0) * rendimientoUnitario;
                  
                  return (
                    <div key={item.id} style={{ background: '#222', padding: '15px', borderRadius: '8px', border: detalle.comprado ? '1px solid rgba(76,175,80,0.4)' : '1px solid #333', transition: '0.2s' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', color: '#fff', fontWeight: 'bold', fontSize: '1.05rem' }}>
                        <input 
                          type="checkbox" 
                          checked={detalle.comprado}
                          onChange={(e) => handleDetalleChange(item.id, 'comprado', e.target.checked)}
                          style={{ width: '20px', height: '20px', cursor: 'pointer' }}
                        />
                        {item.nombre}
                      </label>

                      {detalle.comprado && (
                        <div style={{ background: '#111', padding: '15px', borderRadius: '8px', marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '12px', border: '1px dashed #444' }}>
                          
                          {/* SELECTOR DE TAMAÑO / PRESENTACIÓN */}
                          <div>
                            <label style={{ color: '#aaa', fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>1. Tamaño o Formato de Compra</label>
                            <select 
                              value={detalle.presentacionSeleccionada}
                              onChange={(e) => handleDetalleChange(item.id, 'presentacionSeleccionada', parseInt(e.target.value))}
                              style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #ff6b00', background: '#000', color: '#fff', outline: 'none' }}
                            >
                              {detalle.presentaciones.map((p, index) => (
                                <option key={index} value={index}>{p.nombre} (Rinde {p.rendimiento} {item.unidadReceta})</option>
                              ))}
                            </select>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                            <div>
                              <label style={{ color: '#aaa', fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>2. Cantidad Comprada</label>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <input type="number" step="0.01" placeholder="Ej. 2" value={detalle.cantidadComprada} onChange={(e) => handleDetalleChange(item.id, 'cantidadComprada', e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid #444', background: '#000', color: '#fff', outline: 'none', textAlign: 'center', fontSize: '1.1rem' }} />
                                <span style={{ color: '#888', fontSize: '0.8rem', width: '40px' }}>uds.</span>
                              </div>
                            </div>
                            <div>
                              <label style={{ color: '#aaa', fontSize: '0.8rem', display: 'block', marginBottom: '5px' }}>3. Costo Total Pagado (Bs)</label>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <input type="number" step="0.50" placeholder="Ej. 35.00" value={detalle.costoTotal} onChange={(e) => handleDetalleChange(item.id, 'costoTotal', e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid #4caf50', background: '#000', color: '#4caf50', outline: 'none', fontWeight: 'bold', textAlign: 'center', fontSize: '1.1rem' }} />
                                <span style={{ color: '#888', fontSize: '0.8rem', width: '20px' }}>Bs</span>
                              </div>
                            </div>
                          </div>

                          {/* FEEDBACK MATEMÁTICO EN TIEMPO REAL */}
                          {parseFloat(detalle.cantidadComprada) > 0 && (
                            <div style={{ background: 'rgba(76, 175, 80, 0.1)', border: '1px solid rgba(76, 175, 80, 0.2)', padding: '8px 12px', borderRadius: '6px', fontSize: '0.85rem', color: '#4caf50', textAlign: 'center', marginTop: '5px' }}>
                              <FiCheck style={{ verticalAlign: 'middle', marginRight: '5px' }}/> 
                              El inventario aumentará en <strong>{cantidadCalculada.toFixed(2)} {item.unidadReceta}</strong>
                            </div>
                          )}

                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div style={{ background: 'rgba(255,107,0,0.05)', padding: '15px', borderRadius: '8px', border: '1px solid rgba(255,107,0,0.2)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#ff6b00', fontWeight: 'bold', marginBottom: '6px', fontSize: '0.9rem' }}><FiTruck/> Costo de Transporte / Pasajes (Bs)</label>
                <input type="number" step="0.50" placeholder="Ej. 15" value={gastosPasaje} onChange={(e) => setGastosPasaje(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ff6b00', background: '#000', color: '#fff', outline: 'none', fontWeight: 'bold', fontSize: '1.1rem' }} />
              </div>
            </div>

            <div style={{ padding: '20px', background: '#111', borderTop: '1px solid #333', display: 'flex', gap: '15px', justifyContent: 'flex-end' }}>
              <button onClick={() => setMostrarModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '12px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '1rem' }}>Cancelar</button>
              <button onClick={registrarCompras} disabled={procesando} style={{ background: '#4caf50', color: '#fff', border: 'none', padding: '12px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}><FiCheck size={18}/> Guardar y Archivar</button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default ListaCompras;