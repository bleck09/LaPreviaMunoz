import React, { useState, useEffect } from 'react';
import { db, storage } from '../../../firebase'; 
import { collection, getDocs, addDoc, doc, updateDoc, query, where } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
// IMPORTAMOS LOS ÍCONOS MODERNOS (Agregué FiPercent y FiAward)
import { FiUsers, FiPlus, FiX, FiEdit2, FiSave, FiImage, FiUser, FiMail, FiBriefcase, FiDollarSign, FiCalendar, FiUserMinus, FiUserCheck, FiPercent, FiAward } from 'react-icons/fi';
import toast from 'react-hot-toast';

const GestionPersonal = () => {
  const [usuarios, setUsuarios] = useState([]);
  const [pagosHistoricos, setPagosHistoricos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  // Estados del Formulario
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [usuarioId, setUsuarioId] = useState("");

  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [rol, setRol] = useState("mesero");
  const [fechaIngreso, setFechaIngreso] = useState("");
  
  // NUEVOS ESTADOS PARA DUEÑOS/EMPLEADOS
  const [tipoPersonal, setTipoPersonal] = useState("empleado"); // 'empleado' | 'accionista'
  const [sueldo, setSueldo] = useState("");
  const [porcentajeAcciones, setPorcentajeAcciones] = useState("");
  
  // ESTADOS DE IMAGEN Y VISTA PREVIA
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [vistaPreviaImagen, setVistaPreviaImagen] = useState(null);

  const cargarDatos = async () => {
    try {
      // 1. Cargar Usuarios
      const usuariosSnap = await getDocs(collection(db, "usuario"));
      const listaUsuarios = [];
      usuariosSnap.forEach(doc => {
        listaUsuarios.push({ id: doc.id, ...doc.data() });
      });
      // Ordenar alfabéticamente
      listaUsuarios.sort((a,b) => a.nombre.localeCompare(b.nombre));
      setUsuarios(listaUsuarios);

      // 2. Cargar Historial de Pagos
      const qNomina = query(collection(db, "movimientos_financieros"), where("tipo", "==", "Egreso - Nómina"));
      const nominaSnap = await getDocs(qNomina);
      const listaNomina = [];
      nominaSnap.forEach(doc => listaNomina.push(doc.data()));
      setPagosHistoricos(listaNomina);

    } catch {
      toast.error("Error al cargar la lista de personal.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const manejarCambioFoto = (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      setFotoArchivo(archivo);
      setVistaPreviaImagen(URL.createObjectURL(archivo));
    }
  };

  const subirFotoPerfil = async (archivo) => {
    const nombreUnico = `perfiles/${Date.now()}_${archivo.name}`;
    const storageRef = ref(storage, nombreUnico);
    await uploadBytes(storageRef, archivo);
    return await getDownloadURL(storageRef);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nombre.trim() || !email.trim() || !fechaIngreso) {
      return toast.error("Nombre, email y fecha de ingreso son obligatorios.");
    }

    setProcesando(true);
    let urlFotoFinal = vistaPreviaImagen;

    try {
      if (fotoArchivo) {
        toast.loading("Subiendo fotografía...", { id: "fotoPerfil" });
        urlFotoFinal = await subirFotoPerfil(fotoArchivo);
        toast.dismiss("fotoPerfil");
      } else if (!urlFotoFinal && !modoEdicion) {
        urlFotoFinal = "https://via.placeholder.com/400x400/1a1a1a/ff6b00?text=Sin+Foto";
      }

      // Preparar los datos dependiendo de si es empleado o accionista
      const datosUsuario = {
        nombre: nombre.trim(),
        email: email.trim().toLowerCase(),
        rol,
        tipoPersonal,
        fechaIngreso,
        fotoUrl: urlFotoFinal,
        estadoActivo: true,
        // Guardamos solo el dato relevante según el tipo
        sueldo: tipoPersonal === 'empleado' ? (parseFloat(sueldo) || 0) : 0,
        porcentajeAcciones: tipoPersonal === 'accionista' ? (parseFloat(porcentajeAcciones) || 0) : 0,
      };

      if (modoEdicion) {
        delete datosUsuario.estadoActivo; 
        const userRef = doc(db, "usuario", usuarioId);
        await updateDoc(userRef, datosUsuario);
        toast.success("Perfil actualizado.");
      } else {
        await addDoc(collection(db, "usuario"), datosUsuario);
        toast.success("Nuevo registro guardado con éxito.");
      }

      resetFormulario();
      cargarDatos();
    } catch {
      toast.dismiss("fotoPerfil");
      toast.error("Hubo un error al guardar el registro.");
    } finally {
      setProcesando(false);
    }
  };

  const editarUsuario = (user) => {
    setNombre(user.nombre);
    setEmail(user.email);
    setRol(user.rol || "mesero");
    setFechaIngreso(user.fechaIngreso || "");
    
    // Cargar nuevos campos
    setTipoPersonal(user.tipoPersonal || "empleado");
    setSueldo(user.sueldo ? user.sueldo.toString() : "");
    setPorcentajeAcciones(user.porcentajeAcciones ? user.porcentajeAcciones.toString() : "");
    
    // Mostramos la foto existente
    setVistaPreviaImagen(user.fotoUrl);
    setFotoArchivo(null);
    
    setUsuarioId(user.id);
    setModoEdicion(true);
    setMostrarFormulario(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleEstadoEmpleado = async (user) => {
    const nuevoEstado = user.estadoActivo === false ? true : false;
    const mensaje = nuevoEstado ? `¿Reincorporar a ${user.nombre}?` : `¿Dar de baja a ${user.nombre}?`;
    
    if (!window.confirm(mensaje)) return;

    setProcesando(true);
    try {
      await updateDoc(doc(db, "usuario", user.id), {
        estadoActivo: nuevoEstado
      });
      toast.success(nuevoEstado ? "Usuario reactivado." : "Usuario dado de baja.");
      cargarDatos();
    } catch {
      toast.error("Error al cambiar el estado.");
    } finally {
      setProcesando(false);
    }
  };

  const resetFormulario = () => {
    setNombre("");
    setEmail("");
    setRol("mesero");
    setFechaIngreso("");
    setTipoPersonal("empleado");
    setSueldo("");
    setPorcentajeAcciones("");
    setFotoArchivo(null);
    setVistaPreviaImagen(null);
    setUsuarioId("");
    setModoEdicion(false);
    setMostrarFormulario(false);
    const fileInput = document.getElementById("fotoInput");
    if (fileInput) fileInput.value = "";
  };

  if (cargando) return <div style={{ padding: '2rem', color: '#fff' }}>Cargando registros...</div>;

  return (
    <div className="gestion-personal" style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto' }}>
      
      {/* HEADER PRINCIPAL */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FiUsers color="#ff6b00" size={28}/> Gestión de Personal y Socios
          </h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Control de roles, sueldos, acciones y estado.</p>
        </div>
        <button 
          onClick={() => { resetFormulario(); setMostrarFormulario(!mostrarFormulario); }}
          style={{ background: mostrarFormulario ? '#333' : '#ff6b00', color: '#fff', padding: '12px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
          {mostrarFormulario ? <><FiX size={18}/> Cancelar</> : <><FiPlus size={18}/> Nuevo Registro</>}
        </button>
      </div>

      {/* ========================================================= */}
      {/* FORMULARIO MAESTRO DE RRHH                                */}
      {/* ========================================================= */}
      {mostrarFormulario && (
        <div style={{ background: '#1a1a1a', padding: '30px', borderRadius: '16px', marginBottom: '2rem', border: '1px solid #444', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #333', paddingBottom: '15px' }}>
            {modoEdicion ? <><FiEdit2 color="#2196f3"/> Actualizar Perfil</> : <><FiUser color="#ff6b00"/> Nuevo Registro</>}
          </h3>
          
          <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem', alignItems: 'start' }}>
            
            {/* LADO IZQUIERDO: CAMPOS DE TEXTO */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiUser/> Nombre Completo
                  </label>
                  <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} required 
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                </div>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiMail/> Correo Electrónico (Acceso)
                  </label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required 
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiAward/> Tipo de Relación
                  </label>
                  <select value={tipoPersonal} onChange={(e) => setTipoPersonal(e.target.value)} 
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}>
                    <option value="empleado">Empleado (Sueldo Fijo)</option>
                    <option value="accionista">Dueño / Accionista (%)</option>
                  </select>
                </div>
                
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiBriefcase/> Rol en el Sistema
                  </label>
                  <select value={rol} onChange={(e) => setRol(e.target.value)} 
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}>
                    <option value="administrador">Administrador</option>
                    <option value="cajero">Cajero</option>
                    <option value="cocinero">Cocinero / Chef</option>
                    <option value="mesero">Mesero</option>
                    <option value="ti">Tecnologías de la Información (TI)</option>
                  </select>
                </div>
              </div>

              {/* RENDERIZADO CONDICIONAL: SUELDO O PORCENTAJE */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                {tipoPersonal === 'empleado' ? (
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                      <FiDollarSign/> Sueldo Base Actual (Bs)
                    </label>
                    <input type="number" step="0.50" value={sueldo} onChange={(e) => setSueldo(e.target.value)} placeholder="Ej. 2000" required={tipoPersonal === 'empleado'}
                      style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #4caf50', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                      <FiPercent/> Porcentaje de Acciones (%)
                    </label>
                    <input type="number" step="0.01" value={porcentajeAcciones} onChange={(e) => setPorcentajeAcciones(e.target.value)} placeholder="Ej. 50" required={tipoPersonal === 'accionista'}
                      style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ff9800', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                  </div>
                )}
                
                <div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}>
                    <FiCalendar/> Fecha de Ingreso
                  </label>
                  <input type="date" value={fechaIngreso} onChange={(e) => setFechaIngreso(e.target.value)} required 
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                </div>
              </div>

            </div>

            {/* LADO DERECHO: VISTA PREVIA IMAGEN */}
            <div style={{ background: '#222', padding: '20px', borderRadius: '12px', border: '1px dashed #555', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <label style={{ width: '100%', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                
                {vistaPreviaImagen ? (
                  <div style={{ width: '150px', height: '150px', borderRadius: '50%', overflow: 'hidden', marginBottom: '15px', border: '3px solid #ff6b00', background: '#111' }}>
                    <img src={vistaPreviaImagen} alt="Vista Previa" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ) : (
                  <div style={{ width: '120px', height: '120px', borderRadius: '50%', background: '#333', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '15px' }}>
                    <FiUser size={50} color="#666" />
                  </div>
                )}

                <span style={{ background: '#333', color: '#fff', padding: '8px 16px', borderRadius: '6px', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FiImage /> {vistaPreviaImagen ? "Cambiar Foto de Perfil" : "Subir Fotografía"}
                </span>
                <input id="fotoInput" type="file" accept="image/*" onChange={manejarCambioFoto} style={{ display: 'none' }} />
              </label>
            </div>

            {/* BOTÓN SUBMIT */}
            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #333', paddingTop: '20px', marginTop: '10px' }}>
              <button type="submit" style={{ background: modoEdicion ? '#2196f3' : '#4caf50', color: '#fff', padding: '14px 28px', border: 'none', borderRadius: '8px', cursor: procesando ? 'not-allowed' : 'pointer', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '8px', boxShadow: '0 5px 15px rgba(0,0,0,0.3)' }} disabled={procesando}>
                <FiSave size={20} /> {procesando ? "Guardando..." : (modoEdicion ? "Guardar Cambios" : "Registrar")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================= */}
      {/* CUADRÍCULA DE EMPLEADOS (TARJETAS MODERNAS)               */}
      {/* ========================================================= */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '2rem' }}>
        {usuarios.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '4rem', color: '#888', background: '#1a1a1a', borderRadius: '12px', border: '1px dashed #444' }}>
            No hay personal registrado en la base de datos.
          </div>
        ) : (
          usuarios.map(user => {
            const estaActivo = user.estadoActivo !== false; 
            const esAccionista = user.tipoPersonal === 'accionista';
            
            const totalPagadoHistorico = pagosHistoricos
              .filter(pago => pago.empleadoReceptor === user.nombre)
              .reduce((sum, pago) => sum + (pago.totalPagado || 0), 0);

            let mesesTrabajados = "0";
            if (user.fechaIngreso) {
              const inicio = new Date(user.fechaIngreso);
              const hoy = new Date();
              const difMeses = (hoy.getFullYear() - inicio.getFullYear()) * 12 + (hoy.getMonth() - inicio.getMonth());
              mesesTrabajados = difMeses > 0 ? difMeses : "< 1";
            }

            return (
              <div key={user.id} style={{ background: '#1a1a1a', borderRadius: '16px', overflow: 'hidden', border: estaActivo ? '1px solid #333' : '1px solid #ff4444', position: 'relative', opacity: estaActivo ? 1 : 0.5, transition: 'transform 0.2s', ':hover': { transform: 'translateY(-5px)' } }}>
                
                {/* Banner Superior */}
                <div style={{ background: estaActivo ? (esAccionista ? '#ff9800' : '#4caf50') : '#ff4444', color: '#fff', textAlign: 'center', padding: '6px', fontSize: '0.75rem', fontWeight: 'bold', letterSpacing: '2px' }}>
                  {estaActivo ? (esAccionista ? 'SOCIO / ACCIONISTA' : 'EMPLEADO ACTIVO') : 'BAJA'}
                </div>

                <div style={{ padding: '20px' }}>
                  
                  {/* Foto y Datos Principales */}
                  <div style={{ display: 'flex', gap: '15px', alignItems: 'center', marginBottom: '20px' }}>
                    <div style={{ width: '80px', height: '80px', borderRadius: '50%', overflow: 'hidden', border: '2px solid #555', background: '#111' }}>
                      <img src={user.fotoUrl} alt={user.nombre} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <div>
                      <h3 style={{ color: '#fff', margin: '0 0 5px 0', fontSize: '1.2rem' }}>{user.nombre}</h3>
                      <span style={{ background: 'rgba(255,107,0,0.1)', color: '#ff6b00', border: '1px solid rgba(255,107,0,0.3)', padding: '4px 10px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 'bold', textTransform: 'uppercase' }}>
                        {user.rol}
                      </span>
                    </div>
                  </div>

                  {/* Estadísticas del Empleado */}
                  <div style={{ background: '#111', padding: '15px', borderRadius: '8px', border: '1px solid #2a2a2a', marginBottom: '20px', display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.9rem', color: '#b3b3b3' }}>
                    
                    {esAccionista ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Participación:</span>
                        <strong style={{ color: '#ff9800' }}>{user.porcentajeAcciones}% de Acciones</strong>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Sueldo Base:</span>
                        <strong style={{ color: '#4caf50' }}>{user.sueldo ? `${user.sueldo.toFixed(2)} Bs` : 'N/A'}</strong>
                      </div>
                    )}
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Antigüedad:</span>
                      <strong style={{ color: '#fff' }}>{mesesTrabajados} meses</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Total Pagado:</span>
                      <strong style={{ color: '#2196f3' }}>{totalPagadoHistorico.toFixed(2)} Bs</strong>
                    </div>
                  </div>

                  {/* Acciones */}
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button 
                      onClick={() => editarUsuario(user)}
                      style={{ flex: 1, background: 'rgba(33, 150, 243, 0.1)', color: '#2196f3', border: '1px solid #2196f3', padding: '10px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '5px', transition: '0.2s' }}>
                      <FiEdit2 size={16}/> Editar
                    </button>
                    <button 
                      onClick={() => toggleEstadoEmpleado(user)}
                      disabled={procesando}
                      style={{ flex: 1, background: estaActivo ? 'rgba(255, 68, 68, 0.1)' : 'rgba(76, 175, 80, 0.1)', color: estaActivo ? '#ff4444' : '#4caf50', border: `1px solid ${estaActivo ? '#ff4444' : '#4caf50'}`, padding: '10px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '5px', transition: '0.2s' }}>
                      {estaActivo ? <><FiUserMinus size={16}/> Baja</> : <><FiUserCheck size={16}/> Alta</>}
                    </button>
                  </div>

                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default GestionPersonal;