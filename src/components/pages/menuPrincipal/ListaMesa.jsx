import React, { useState, useEffect } from 'react';
import { db } from '../../../firebase';
import { collection, getDocs, addDoc, doc, updateDoc, writeBatch } from 'firebase/firestore';
import toast from 'react-hot-toast';

import { FiList, FiMap, FiPlus, FiX, FiSave, FiEdit, FiEyeOff, FiCheck, FiInfo, FiUnlock, FiLock } from "react-icons/fi";
import { MdOutlineTableRestaurant } from "react-icons/md";

const ListaMesa = () => {
  const [mesas, setMesas] = useState([]);
  const [cargando, setCargando] = useState(true);
  
  const [vistaActiva, setVistaActiva] = useState('plano'); 
  const [modoDiseno, setModoDiseno] = useState(false); 
  const [guardandoPlano, setGuardandoPlano] = useState(false);
  const [procesandoRapido, setProcesandoRapido] = useState(false);

  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [mesaId, setMesaId] = useState("");
  const [numeroMesa, setNumeroMesa] = useState("");
  const [capacidad, setCapacidad] = useState("");

  // =========================================================
  // MOTOR NATIVO DE DRAG & DROP (Estilo Rompecabezas)
  // =========================================================
  const [mesaArrastrada, setMesaArrastrada] = useState(null);
  const [offsetMesa, setOffsetMesa] = useState({ x: 0, y: 0 });

  const iniciarArrastre = (e, mesa) => {
    if (!modoDiseno) return;
    
    // Calcula dónde hiciste clic exactamente dentro del cuadro de la mesa
    const rect = e.currentTarget.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;
    
    setOffsetMesa({ x: offsetX, y: offsetY });
    setMesaArrastrada(mesa.id);
    
    // Captura el puntero para que no se pierda si el mouse se mueve muy rápido
    e.target.setPointerCapture(e.pointerId);
  };

  const moverMesa = (e) => {
    if (!modoDiseno || !mesaArrastrada) return;

    // Obtener las dimensiones del lienzo oscuro
    const contenedor = e.currentTarget;
    const rectContenedor = contenedor.getBoundingClientRect();

    // Calcular la nueva posición de la mesa basándose en el mouse
    let nuevoX = e.clientX - rectContenedor.left - offsetMesa.x;
    let nuevoY = e.clientY - rectContenedor.top - offsetMesa.y;

    // Limites (Para que no se salgan del lienzo de 600px)
    if (nuevoX < 0) nuevoX = 0;
    if (nuevoY < 0) nuevoY = 0;
    if (nuevoX > rectContenedor.width - 90) nuevoX = rectContenedor.width - 90; // 90 es el ancho de la mesa
    if (nuevoY > rectContenedor.height - 90) nuevoY = rectContenedor.height - 90;

    // Actualizar la posición en vivo
    setMesas(prevMesas => 
      prevMesas.map(m => m.id === mesaArrastrada ? { ...m, x: nuevoX, y: nuevoY } : m)
    );
  };

  const soltarMesa = () => {
    if (!modoDiseno) return;
    setMesaArrastrada(null);
  };
  // =========================================================

  const cargarMesas = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "mesa"));
      const listaMesas = [];
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        listaMesas.push({ 
          id: doc.id,
          ...data, 
          x: data.x == null || isNaN(Number(data.x)) ? 20 : Number(data.x), 
          y: data.y == null || isNaN(Number(data.y)) ? 20 : Number(data.y)
        });
      });
      
      listaMesas.sort((a, b) => {
        const numA = a.numero ? String(a.numero) : "";
        const numB = b.numero ? String(b.numero) : "";
        return numA.localeCompare(numB, undefined, { numeric: true });
      });
      
      setMesas(listaMesas);
    } catch (error) {
      console.error("Error al cargar mesas:", error); 
      toast.error("Hubo un problema al cargar las mesas.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarMesas();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!numeroMesa.trim() || !capacidad) return toast.error("Completa todos los campos.");

    const datosMesa = {
      numero: numeroMesa.trim(),
      capacidad: parseInt(capacidad),
      estadoOperativo: "disponible", 
      estadoActivo: true,
      x: 20, y: 20
    };

    try {
      if (modoEdicion) {
        const mesaRef = doc(db, "mesa", mesaId);
        await updateDoc(mesaRef, { numero: datosMesa.numero, capacidad: datosMesa.capacidad });
        toast.success("Mesa actualizada correctamente.");
      } else {
        await addDoc(collection(db, "mesa"), datosMesa);
        toast.success("Nueva mesa registrada.");
      }
      resetFormulario();
      cargarMesas();
    } catch {
      toast.error("No se pudo guardar la mesa.");
    }
  };

  const crearMesaRapida = async () => {
    setProcesandoRapido(true);
    const numeroSugerido = `Mesa ${mesas.length + 1}`;
    const randomX = Math.floor(Math.random() * 150) + 20;
    const randomY = Math.floor(Math.random() * 150) + 20;

    const datosMesa = {
      numero: numeroSugerido,
      capacidad: 4, 
      estadoOperativo: "disponible", 
      estadoActivo: true,
      x: randomX,
      y: randomY
    };

    try {
      await addDoc(collection(db, "mesa"), datosMesa);
      toast.success(`${numeroSugerido} añadida. ¡Acomódala!`);
      await cargarMesas(); 
    } catch  {
      toast.error("Error al añadir mesa al plano.");
    } finally {
      setProcesandoRapido(false);
    }
  };

  const toggleEstadoMesa = async (id, estadoActual) => {
    try {
      await updateDoc(doc(db, "mesa", id), { estadoActivo: !estadoActual });
      toast.success(estadoActual ? "Mesa ocultada." : "Mesa restaurada.");
      cargarMesas();
    } catch  {
      toast.error("Error al cambiar estado.");
    }
  };

  const editarMesa = (mesa) => {
    setNumeroMesa(mesa.numero);
    setCapacidad(mesa.capacidad);
    setMesaId(mesa.id);
    setModoEdicion(true);
    setMostrarFormulario(true);
    setVistaActiva('tabla'); 
  };

  const resetFormulario = () => {
    setNumeroMesa(""); setCapacidad(""); setMesaId("");
    setModoEdicion(false); setMostrarFormulario(false);
  };

  const guardarDiseñoPlano = async () => {
    setGuardandoPlano(true);
    toast.loading("Guardando distribución...", { id: "guardando" });
    
    try {
      const batch = writeBatch(db); 
      mesas.forEach(mesa => {
        const mesaRef = doc(db, "mesa", mesa.id);
        batch.update(mesaRef, { x: mesa.x, y: mesa.y });
      });

      await batch.commit(); 
      toast.success("¡Diseño del salón guardado y bloqueado!", { id: "guardando" });
      setModoDiseno(false); 
    } catch (error) {
      console.error(error);
      toast.error("Error al guardar el diseño.", { id: "guardando" });
    } finally {
      setGuardandoPlano(false);
    }
  };

  if (cargando) return <div style={{ color: '#fff', padding: '2rem' }}>Cargando datos del salón...</div>;

  return (
    <div className="gestion-mesas" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      
      <div className="content-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <MdOutlineTableRestaurant style={{ color: '#ff6b00' }}/> Gestión de Mesas
          </h2>
          <p style={{ color: '#888', marginTop: '5px' }}>Administra la capacidad y el diseño del salón físico.</p>
        </div>
        
        <div style={{ display: 'flex', gap: '10px' }}>
          <div style={{ display: 'flex', background: '#222', borderRadius: '8px', overflow: 'hidden', border: '1px solid #333' }}>
            <button 
              onClick={() => setVistaActiva('plano')}
              style={{ padding: '10px 15px', border: 'none', background: vistaActiva === 'plano' ? '#ff6b00' : 'transparent', color: '#fff', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiMap /> Diseño Visual
            </button>
            <button 
              onClick={() => setVistaActiva('tabla')}
              style={{ padding: '10px 15px', border: 'none', background: vistaActiva === 'tabla' ? '#ff6b00' : 'transparent', color: '#fff', fontWeight: 'bold', cursor: 'pointer', transition: '0.2s', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiList /> Lista de Datos
            </button>
          </div>

          {vistaActiva === 'tabla' && (
            <button 
              onClick={() => { resetFormulario(); setMostrarFormulario(!mostrarFormulario); }}
              style={{ background: mostrarFormulario ? '#333' : '#4caf50', color: '#fff', padding: '10px 15px', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {mostrarFormulario ? <><FiX /> Cancelar</> : <><FiPlus /> Formulario Avanzado</>}
            </button>
          )}
        </div>
      </div>

      {/* FORMULARIO AVANZADO Y TABLA (Ocultos por defecto si estás en plano) */}
      {mostrarFormulario && vistaActiva === 'tabla' && (
        <div className="glass-card" style={{ background: 'rgba(255,255,255,0.05)', padding: '1.5rem', borderRadius: '12px', borderLeft: '4px solid #4caf50' }}>
          {/* ... Mismo formulario de antes ... */}
          <h3 style={{ marginTop: 0, color: '#fff', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {modoEdicion ? <><FiEdit color="#ff6b00"/> Editar Mesa</> : <><FiPlus color="#4caf50"/> Registrar Nueva Mesa</>}
          </h3>
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '1', minWidth: '200px' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: '#b3b3b3' }}>Identificador (Ej. Mesa 5)</label>
              <input type="text" value={numeroMesa} onChange={(e) => setNumeroMesa(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #333', background: '#2a2a2a', color: '#fff' }} required />
            </div>
            <div style={{ flex: '1', minWidth: '150px' }}>
              <label style={{ display: 'block', marginBottom: '0.5rem', color: '#b3b3b3' }}>Capacidad (Sillas)</label>
              <input type="number" value={capacidad} onChange={(e) => setCapacidad(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #333', background: '#2a2a2a', color: '#fff' }} min="1" required />
            </div>
            <button type="submit" style={{ padding: '10px 20px', background: '#ff6b00', color: '#fff', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiSave /> {modoEdicion ? "Guardar Cambios" : "Crear Mesa"}
            </button>
          </form>
        </div>
      )}

      {vistaActiva === 'tabla' && (
        <div className="glass-card table-container" style={{ background: 'rgba(255,255,255,0.02)', borderRadius: '12px', padding: '1rem', border: '1px solid #333' }}>
          <table style={{ width: '100%', color: '#fff', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead style={{ background: 'rgba(0,0,0,0.5)' }}>
              <tr>
                <th style={{ padding: '1rem' }}>Identificador</th>
                <th style={{ padding: '1rem' }}>Capacidad</th>
                <th style={{ padding: '1rem' }}>Disponibilidad</th>
                <th style={{ padding: '1rem' }}>Estado Físico</th>
                <th style={{ padding: '1rem', textAlign: 'center' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {mesas.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', color: '#888', padding: '2rem' }}>No hay mesas registradas.</td></tr>
              ) : (
                mesas.map((mesa) => (
                  <tr key={mesa.id} style={{ borderBottom: '1px solid #333', opacity: mesa.estadoActivo === false ? 0.5 : 1 }}>
                    <td style={{ padding: '1rem', fontWeight: 'bold' }}>{mesa.numero}</td>
                    <td style={{ padding: '1rem' }}>{mesa.capacidad} sillas</td>
                    <td style={{ padding: '1rem' }}>
                      {mesa.estadoOperativo === 'disponible' ? <span style={{color: '#4caf50'}}>Libre</span> : mesa.estadoOperativo === 'ocupada' ? <span style={{color: '#ffb300'}}>Ocupada</span> : 'Reservada'}
                    </td>
                    <td style={{ padding: '1rem' }}>
                      {mesa.estadoActivo !== false ? <span style={{ color: '#4caf50' }}>En sala</span> : <span style={{ color: '#ff4444' }}>Oculta</span>}
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'center' }}>
                      <button onClick={() => editarMesa(mesa)} style={{ marginRight: '10px', background: 'transparent', border: '1px solid #2196f3', color: '#2196f3', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer' }}><FiEdit /></button>
                      <button onClick={() => toggleEstadoMesa(mesa.id, mesa.estadoActivo !== false)} style={{ background: 'transparent', border: `1px solid ${mesa.estadoActivo !== false ? '#ff4444' : '#4caf50'}`, color: mesa.estadoActivo !== false ? '#ff4444' : '#4caf50', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer' }}>
                        {mesa.estadoActivo !== false ? <FiEyeOff /> : <FiCheck />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* VISTA 2: PLANO VISUAL NATIVO */}
      {vistaActiva === 'plano' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '15px' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '15px', borderRadius: '8px', border: modoDiseno ? '1px solid #4caf50' : '1px solid #333', transition: '0.3s' }}>
            
            {!modoDiseno ? (
              <>
                <span style={{ color: '#888', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiLock /> El plano está bloqueado para evitar movimientos accidentales.
                </span>
                <button 
                  onClick={() => setModoDiseno(true)} 
                  style={{ background: '#2196f3', color: '#fff', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1rem' }}>
                  <FiUnlock /> Diseñar Salón
                </button>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <button 
                    onClick={crearMesaRapida} 
                    disabled={procesandoRapido}
                    style={{ background: '#2196f3', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '6px', fontWeight: 'bold', cursor: procesandoRapido ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FiPlus /> {procesandoRapido ? 'Creando...' : 'Añadir Mesa'}
                  </button>
                  <span style={{ color: '#4caf50', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 'bold' }}>
                    <FiInfo /> Modo diseño activo. Arrastra las mesas libremente.
                  </span>
                </div>
                
                <button 
                  onClick={guardarDiseñoPlano} 
                  disabled={guardandoPlano} 
                  style={{ background: '#4caf50', color: '#fff', border: 'none', padding: '8px 20px', borderRadius: '6px', fontWeight: 'bold', cursor: guardandoPlano ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem', boxShadow: '0 4px 10px rgba(76, 175, 80, 0.4)' }}>
                  <FiSave /> {guardandoPlano ? 'Guardando...' : 'Guardar y Bloquear'}
                </button>
              </>
            )}
          </div>

          {/* EL LIENZO DE EVENTOS NATIVOS */}
          <div 
            onPointerMove={moverMesa}
            onPointerUp={soltarMesa}
            onPointerLeave={soltarMesa} // Por si el mouse se sale del cuadro oscuro
            style={{ 
              width: '100%', 
              height: '600px', 
              background: '#1a1a1a', 
              backgroundImage: modoDiseno ? 'radial-gradient(rgba(76, 175, 80, 0.2) 1px, transparent 1px)' : 'radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              border: modoDiseno ? '2px solid #4caf50' : '2px solid #333', 
              borderRadius: '12px', 
              position: 'relative', 
              overflow: 'hidden',
              touchAction: 'none' // Evita que la pantalla del celular se mueva al intentar arrastrar
            }}>
            
            {/* Dibujamos las mesas directamente usando position absolute nativo */}
            {mesas.filter(m => m.estadoActivo !== false).map((mesa) => (
              <div 
                key={mesa.id}
                onPointerDown={(e) => iniciarArrastre(e, mesa)}
                style={{
                  position: 'absolute',
                  left: `${mesa.x}px`, // Coordenada X real del CSS
                  top: `${mesa.y}px`,  // Coordenada Y real del CSS
                  width: '90px',
                  height: '90px',
                  background: modoDiseno ? (mesaArrastrada === mesa.id ? 'rgba(76, 175, 80, 0.2)' : 'rgba(34, 34, 34, 0.9)') : '#222',
                  border: modoDiseno ? '2px dashed #4caf50' : '2px solid #ff6b00',
                  borderRadius: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  cursor: modoDiseno ? (mesaArrastrada === mesa.id ? 'grabbing' : 'grab') : 'pointer',
                  boxShadow: modoDiseno ? '0 8px 20px rgba(76, 175, 80, 0.4)' : '0 4px 10px rgba(0,0,0,0.5)',
                  userSelect: 'none',
                  zIndex: mesaArrastrada === mesa.id ? 10 : 1 // La mesa que mueves pasa al frente
                }}>
                <MdOutlineTableRestaurant style={{ fontSize: '1.8rem', color: modoDiseno ? '#4caf50' : '#ff6b00', marginBottom: '5px' }} />
                <strong style={{ color: '#fff', fontSize: '0.9rem' }}>{mesa.numero}</strong>
                <span style={{ color: '#888', fontSize: '0.75rem' }}>{mesa.capacidad} pax</span>
              </div>
            ))}
          </div>

        </div>
      )}

    </div>
  );
};

export default ListaMesa;