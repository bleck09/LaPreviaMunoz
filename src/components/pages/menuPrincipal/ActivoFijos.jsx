import React, { useState, useEffect } from 'react';
import { db, storage } from '../../../firebase'; 
import { collection, getDocs, addDoc, doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
// IMPORTAMOS LOS ÍCONOS MODERNOS
import { FiArchive, FiPlus, FiX, FiEdit2, FiSave, FiImage, FiTag, FiList, FiBox, FiUser, FiTrash2, FiCheckCircle } from 'react-icons/fi';
import toast from 'react-hot-toast';

const ActivoFijos = () => {
  const [activos, setActivos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [subiendoFila, setSubiendoFila] = useState(false);
  
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [activoId, setActivoId] = useState("");
  
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState("Mobiliario");
  const [estadoFisico, setEstadoFisico] = useState("Excelente");
  const [propietario, setPropietario] = useState("La Previa Muñoz");
  
  // ESTADOS DE IMAGEN Y VISTA PREVIA
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [vistaPreviaImagen, setVistaPreviaImagen] = useState(null);

  const cargarActivos = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "muebles"));
      const listaActivos = [];
      querySnapshot.forEach((doc) => {
        listaActivos.push({ id: doc.id, ...doc.data() });
      });
      // Ordenar por fecha (más recientes primero)
      listaActivos.sort((a, b) => new Date(b.fechaRegistro) - new Date(a.fechaRegistro));
      setActivos(listaActivos);
    } catch{
      toast.error("Hubo un problema al cargar el inventario.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarActivos();
  }, []);

  const manejarCambioFoto = (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      setFotoArchivo(archivo);
      setVistaPreviaImagen(URL.createObjectURL(archivo));
    }
  };

  const subirImagen = async (archivo) => {
    const nombreUnico = `${Date.now()}_${archivo.name}`;
    const storageRef = ref(storage, `activos_fotos/${nombreUnico}`);
    await uploadBytes(storageRef, archivo);
    return await getDownloadURL(storageRef);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) {
      return toast.error("El nombre del mueble/activo es obligatorio.");
    }

    setSubiendoFila(true);
    let urlFotoFinal = vistaPreviaImagen; // Mantenemos la actual por defecto

    try {
      if (fotoArchivo) {
        toast.loading("Subiendo fotografía...", { id: "uploadToast" });
        urlFotoFinal = await subirImagen(fotoArchivo);
        toast.dismiss("uploadToast");
      } else if (!urlFotoFinal && !modoEdicion) {
        urlFotoFinal = "https://via.placeholder.com/400x300/1a1a1a/ff6b00?text=Sin+Foto";
      }

      const datosActivo = {
        nombre: nombre.trim(),
        categoria,
        estadoFisico,
        propietario: propietario.trim(),
        fotoUrl: urlFotoFinal,
        estadoActivo: true
      };

      if (modoEdicion) {
        const activoRef = doc(db, "muebles", activoId);
        await updateDoc(activoRef, datosActivo);
        toast.success("Registro actualizado correctamente.");
      } else {
        datosActivo.fechaRegistro = new Date().toISOString().split('T')[0];
        await addDoc(collection(db, "muebles"), datosActivo);
        toast.success("Nuevo activo registrado con éxito.");
      }

      resetFormulario();
      cargarActivos();
    } catch {
      toast.dismiss("uploadToast");
      toast.error("No se pudo guardar el registro.");
    } finally {
      setSubiendoFila(false);
    }
  };

  const toggleEstadoActivo = async (id, estadoActual) => {
    try {
      const activoRef = doc(db, "muebles", id);
      await updateDoc(activoRef, { estadoActivo: !estadoActual });
      toast.success(`Registro ${!estadoActual ? 'restaurado' : 'dado de baja'}.`);
      cargarActivos();
    } catch {
      toast.error("No se pudo cambiar el estado.");
    }
  };

  const editarActivo = (activo) => {
    setNombre(activo.nombre);
    setCategoria(activo.categoria || "Mobiliario");
    setEstadoFisico(activo.estadoFisico || "Excelente");
    setPropietario(activo.propietario || "La Previa Muñoz");
    
    // Mostramos la foto existente
    setVistaPreviaImagen(activo.fotoUrl);
    setFotoArchivo(null);
    
    setActivoId(activo.id);
    setModoEdicion(true);
    setMostrarFormulario(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetFormulario = () => {
    setNombre("");
    setCategoria("Mobiliario");
    setEstadoFisico("Excelente");
    setPropietario("La Previa Muñoz");
    setFotoArchivo(null);
    setVistaPreviaImagen(null);
    setActivoId("");
    setModoEdicion(false);
    setMostrarFormulario(false);
    const fileInput = document.getElementById("fotoInput");
    if (fileInput) fileInput.value = "";
  };

  if (cargando) return <div style={{ color: '#fff', padding: '2rem' }}>Cargando inventario...</div>;

  return (
    <div className="gestion-activos" style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto' }}>
      
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FiArchive color="#ff6b00" size={28}/> Inventario de Activos Fijos
          </h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Registra mobiliario, pantallas, equipos y decoración.</p>
        </div>
        <button 
          onClick={() => { resetFormulario(); setMostrarFormulario(!mostrarFormulario); }}
          style={{ background: mostrarFormulario ? '#333' : '#ff6b00', color: '#fff', padding: '12px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
          {mostrarFormulario ? <><FiX size={18}/> Cancelar</> : <><FiPlus size={18}/> Registrar Activo</>}
        </button>
      </div>

      {/* FORMULARIO MODERNO CON VISTA PREVIA */}
      {mostrarFormulario && (
        <div style={{ background: '#1a1a1a', padding: '30px', borderRadius: '16px', marginBottom: '2rem', border: '1px solid #444', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #333', paddingBottom: '15px' }}>
            {modoEdicion ? <><FiEdit2 color="#2196f3"/> Editando Registro</> : <><FiPlus color="#ff6b00"/> Nuevo Registro Físico</>}
          </h3>
          
          <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem', alignItems: 'start' }}>
            
            {/* LADO IZQUIERDO: CAMPOS DE TEXTO */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                  <FiTag/> Nombre del Artículo
                </label>
                <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}
                  placeholder="Ej. Mesa de madera 4 personas" required />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiList/> Categoría
                  </label>
                  <select value={categoria} onChange={(e) => setCategoria(e.target.value)}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}>
                    <option value="Mobiliario">Mobiliario (Mesas, Sillas)</option>
                    <option value="Electrónica">Electrónica (TVs, PCs, POS)</option>
                    <option value="Cocina">Equipamiento de Cocina</option>
                    <option value="Decoración">Decoración</option>
                    <option value="Otros">Otros</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiBox/> Estado Físico
                  </label>
                  <select value={estadoFisico} onChange={(e) => setEstadoFisico(e.target.value)}
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}>
                    <option value="Nuevo">Nuevo</option>
                    <option value="Excelente">Excelente</option>
                    <option value="Regular">Regular / Con detalles</option>
                    <option value="Dañado">Dañado / Para reparar</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                  <FiUser/> Propietario / Origen
                </label>
                <input type="text" value={propietario} onChange={(e) => setPropietario(e.target.value)}
                  style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}
                  placeholder="Ej. La Previa Muñoz (Propio) o Alquilado" required />
              </div>
            </div>

            {/* LADO DERECHO: VISTA PREVIA IMAGEN */}
            <div style={{ background: '#222', padding: '20px', borderRadius: '12px', border: '1px dashed #555', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <label style={{ width: '100%', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                
                {vistaPreviaImagen ? (
                  <div style={{ width: '100%', height: '180px', borderRadius: '8px', overflow: 'hidden', marginBottom: '15px', border: '1px solid #444' }}>
                    <img src={vistaPreviaImagen} alt="Vista Previa" style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#111' }} />
                  </div>
                ) : (
                  <div style={{ width: '100px', height: '100px', borderRadius: '50%', background: '#333', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '15px' }}>
                    <FiImage size={40} color="#666" />
                  </div>
                )}

                <span style={{ background: '#333', color: '#fff', padding: '8px 16px', borderRadius: '6px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiImage /> {vistaPreviaImagen ? "Cambiar Fotografía" : "Subir Fotografía del Activo"}
                </span>
                <input id="fotoInput" type="file" accept="image/*" onChange={manejarCambioFoto} style={{ display: 'none' }} />
              </label>
            </div>

            {/* BOTÓN SUBMIT */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #333', paddingTop: '20px', marginTop: '10px' }}>
              <button type="submit" style={{ background: modoEdicion ? '#2196f3' : '#ff6b00', color: '#fff', padding: '14px 28px', border: 'none', borderRadius: '8px', cursor: subiendoFila ? 'not-allowed' : 'pointer', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 5px 15px rgba(0,0,0,0.3)' }} disabled={subiendoFila}>
                <FiSave size={20} /> {subiendoFila ? "Procesando..." : (modoEdicion ? "Guardar Cambios" : "Registrar Activo")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TABLA DE ACTIVOS */}
      <div style={{ background: '#1a1a1a', borderRadius: '16px', border: '1px solid #333', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff', textAlign: 'left', fontSize: '0.9rem' }}>
          <thead style={{ background: '#222' }}>
            <tr>
              <th style={{ padding: '18px 20px', color: '#aaa', borderBottom: '1px solid #333' }}>Fotografía</th>
              <th style={{ padding: '18px 20px', color: '#aaa', borderBottom: '1px solid #333' }}>Detalles del Artículo</th>
              <th style={{ padding: '18px 20px', color: '#aaa', borderBottom: '1px solid #333' }}>Categoría</th>
              <th style={{ padding: '18px 20px', color: '#aaa', borderBottom: '1px solid #333' }}>Estado & Propietario</th>
              <th style={{ padding: '18px 20px', color: '#aaa', borderBottom: '1px solid #333', textAlign: 'center' }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {activos.length === 0 ? (
              <tr><td colSpan="5" style={{ textAlign: 'center', color: '#666', padding: '4rem' }}>No hay activos registrados en el inventario.</td></tr>
            ) : (
              activos.map((activo) => (
                <tr key={activo.id} style={{ opacity: activo.estadoActivo === false ? 0.4 : 1, borderBottom: '1px solid #2a2a2a', transition: '0.2s', ':hover': {background: '#222'} }}>
                  <td style={{ padding: '15px 20px' }}>
                    <div style={{ width: '70px', height: '70px', borderRadius: '10px', overflow: 'hidden', border: '1px solid #444', background: '#111' }}>
                      <img src={activo.fotoUrl} alt={activo.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                  </td>
                  <td style={{ padding: '15px 20px' }}>
                    <strong style={{ display: 'block', fontSize: '1rem', color: '#fff', marginBottom: '5px' }}>{activo.nombre}</strong>
                    <span style={{ fontSize: '0.8rem', color: '#888', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <FiArchive size={12}/> Reg: {activo.fechaRegistro || 'N/A'}
                    </span>
                  </td>
                  <td style={{ padding: '15px 20px' }}>
                    <span style={{ background: 'rgba(255,255,255,0.05)', padding: '5px 10px', borderRadius: '6px', border: '1px solid #333', fontSize: '0.85rem' }}>
                      {activo.categoria}
                    </span>
                  </td>
                  <td style={{ padding: '15px 20px' }}>
                    <div style={{ color: activo.estadoFisico === 'Dañado' ? '#ff4444' : '#4caf50', fontWeight: 'bold', marginBottom: '4px' }}>
                      {activo.estadoFisico}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#aaa', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <FiUser size={12}/> De: {activo.propietario}
                    </div>
                  </td>
                  <td style={{ padding: '15px 20px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                      <button onClick={() => editarActivo(activo)} title="Editar" style={{ background: 'rgba(33, 150, 243, 0.1)', border: '1px solid #2196f3', color: '#2196f3', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', transition: '0.2s' }}>
                        <FiEdit2 size={16} /> Editar
                      </button>
                      
                      <button onClick={() => toggleEstadoActivo(activo.id, activo.estadoActivo !== false)} title={activo.estadoActivo !== false ? "Dar de baja" : "Restaurar"} style={{ background: activo.estadoActivo !== false ? 'rgba(255, 68, 68, 0.1)' : 'rgba(76, 175, 80, 0.1)', border: `1px solid ${activo.estadoActivo !== false ? '#ff4444' : '#4caf50'}`, color: activo.estadoActivo !== false ? '#ff4444' : '#4caf50', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', transition: '0.2s' }}>
                        {activo.estadoActivo !== false ? <><FiTrash2 size={16}/> Baja</> : <><FiCheckCircle size={16}/> Restaurar</>}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ActivoFijos;