import React, { useState, useEffect } from 'react';
import { db, storage } from '../../../firebase'; 
import { collection, getDocs, addDoc, doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { FiPlus, FiX, FiEdit2, FiSave, FiImage, FiClock, FiTag, FiShoppingBag, FiInfo, FiTrash2, FiList, FiDollarSign, FiLayers, FiChevronDown, FiChevronUp } from 'react-icons/fi';
import { MdOutlineFastfood, MdOutlineTableRestaurant, MdDeliveryDining } from "react-icons/md";
import toast from 'react-hot-toast';

const Platos = () => {
  const [platos, setPlatos] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);

  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [modoEdicion, setModoEdicion] = useState(false);
  const [platoIdEditando, setPlatoIdEditando] = useState(null);

  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tiempoPrep, setTiempoPrep] = useState("");
  const [categoria, setCategoria] = useState("Platos Fuertes");
  
  // SISTEMA DE SUBNIVELES / VARIANTES
  const [tieneVariantes, setTieneVariantes] = useState(false);
  const [precio, setPrecio] = useState(""); 
  const [variantes, setVariantes] = useState([{ nombre: "", precio: "" }]); 
  
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [vistaPreviaImagen, setVistaPreviaImagen] = useState(null);

  // RECETAS (MESA VS LLEVAR)
  const [ingredientesMesa, setIngredientesMesa] = useState([]); 
  const [ingredientesLlevar, setIngredientesLlevar] = useState([]); 
  const [tipoRecetaActiva, setTipoRecetaActiva] = useState("Mesa");

  const [insumoSeleccionadoId, setInsumoSeleccionadoId] = useState("");
  const [cantidadNecesaria, setCantidadNecesaria] = useState("");

  // NUEVO ESTADO: CONTROL DE ACORDEONES EN LAS TARJETAS del MENÚ
  const [platosExpandidos, setPlatosExpandidos] = useState([]);

  const cargarDatos = async () => {
    try {
      const platosSnapshot = await getDocs(collection(db, "platos"));
      const listaPlatos = [];
      platosSnapshot.forEach((doc) => {
        listaPlatos.push({ id: doc.id, ...doc.data() });
      });
      listaPlatos.sort((a,b) => a.nombre.localeCompare(b.nombre));
      setPlatos(listaPlatos);

      const invSnapshot = await getDocs(collection(db, "inventario"));
      const listaInv = [];
      invSnapshot.forEach((doc) => listaInv.push({ id: doc.id, ...doc.data() }));
      setInventario(listaInv);
    } catch {
      toast.error("Hubo un problema al cargar el menú.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => { cargarDatos(); }, []);

  const insumoElegido = inventario.find(i => i.id === insumoSeleccionadoId);

  // Función para abrir/cerrar acordeón por ID de plato
  const toggleAcordeonReceta = (id) => {
    setPlatosExpandidos(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const agregarIngredienteAReceta = () => {
    if (!insumoSeleccionadoId) return toast.error("Selecciona un insumo.");
    if (!cantidadNecesaria || parseFloat(cantidadNecesaria) <= 0) return toast.error("Cantidad inválida.");

    const unidadExacta = insumoElegido.medidaReceta || insumoElegido.unidadReceta || "u";

    if (tipoRecetaActiva === "Mesa") {
      const yaExiste = ingredientesMesa.find(item => item.insumoId === insumoSeleccionadoId);
      if (yaExiste) return toast.error("Este insumo ya está en la receta de Salón.");
      setIngredientesMesa(prev => [...prev, { insumoId: insumoElegido.id, nombre: insumoElegido.nombre, cantidad: parseFloat(cantidadNecesaria), unidadReceta: unidadExacta }]);
    } else {
      const yaExiste = ingredientesLlevar.find(item => item.insumoId === insumoSeleccionadoId);
      if (yaExiste) return toast.error("Este insumo ya está en la receta para Llevar.");
      setIngredientesLlevar(prev => [...prev, { insumoId: insumoElegido.id, nombre: insumoElegido.nombre, cantidad: parseFloat(cantidadNecesaria), unidadReceta: unidadExacta }]);
    }

    setInsumoSeleccionadoId("");
    setCantidadNecesaria("");
  };

  const quitarIngredienteDeReceta = (idInsumo, tipo) => {
    if (tipo === "Mesa") {
      setIngredientesMesa(prev => prev.filter(item => item.insumoId !== idInsumo));
    } else {
      setIngredientesLlevar(prev => prev.filter(item => item.insumoId !== idInsumo));
    }
  };

  const manejarCambioFoto = (e) => {
    const archivo = e.target.files[0];
    if (archivo) {
      setFotoArchivo(archivo);
      setVistaPreviaImagen(URL.createObjectURL(archivo));
    }
  };

  const subirFotoPlato = async (archivo) => {
    const nombreUnico = `${Date.now()}_${archivo.name}`;
    const storageRef = ref(storage, `platos_fotos/${nombreUnico}`);
    await uploadBytes(storageRef, archivo);
    return await getDownloadURL(storageRef);
  };

  const prepararEdicion = (plato) => {
    setModoEdicion(true);
    setPlatoIdEditando(plato.id);
    setNombre(plato.nombre);
    setDescripcion(plato.descripcion || "");
    setTiempoPrep(plato.tiempoPrep?.toString() || "");
    setCategoria(plato.categoria);
    
    setTieneVariantes(plato.tieneVariantes || false);
    if (plato.tieneVariantes && plato.variantes) {
      setVariantes(plato.variantes);
      setPrecio("");
    } else {
      setPrecio(plato.precio?.toString() || "");
      setVariantes([{ nombre: "", precio: "" }]);
    }
    
    if (plato.ingredientes && !plato.ingredientesMesa) {
      setIngredientesMesa(plato.ingredientes || []);
      setIngredientesLlevar(plato.ingredientes || []);
    } else {
      setIngredientesMesa(plato.ingredientesMesa || []);
      setIngredientesLlevar(plato.ingredientesLlevar || []);
    }
    
    setVistaPreviaImagen(plato.fotoUrl);
    setFotoArchivo(null); 
    setTipoRecetaActiva("Mesa");
    
    setMostrarFormulario(true);
    window.scrollTo({ top: 0, behavior: 'smooth' }); 
  };

  const handleSubmitPlato = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) return toast.error("El nombre es obligatorio.");
    
    if (tieneVariantes) {
      for (let v of variantes) {
        if (!v.nombre.trim() || !v.precio || parseFloat(v.precio) <= 0) {
          return toast.error("Completa el nombre y precio de todos los subniveles/tamaños.");
        }
      }
    } else {
      if (!precio || parseFloat(precio) <= 0) {
        return toast.error("Asigna un precio válido al plato.");
      }
    }

    if (ingredientesMesa.length === 0 && ingredientesLlevar.length === 0) {
      return toast.error("Añade al menos un ingrediente a alguna de las recetas.");
    }

    setProcesando(true);
    let urlFotoFinal = vistaPreviaImagen; 

    try {
      if (fotoArchivo) {
        toast.loading("Subiendo fotografía...", { id: "foto" });
        urlFotoFinal = await subirFotoPlato(fotoArchivo);
        toast.dismiss("foto");
      } else if (!urlFotoFinal && !modoEdicion) {
        urlFotoFinal = "https://via.placeholder.com/400x300/1a1a1a/ff6b00?text=Sin+Imagen";
      }

      const datosPlato = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        tiempoPrep: parseInt(tiempoPrep) || 15,
        categoria,
        fotoUrl: urlFotoFinal,
        
        tieneVariantes,
        precio: tieneVariantes ? parseFloat(variantes[0].precio) : parseFloat(precio), 
        variantes: tieneVariantes ? variantes.map(v => ({ nombre: v.nombre, precio: parseFloat(v.precio) })) : [],
        
        ingredientesMesa, 
        ingredientesLlevar, 
        estadoActivo: true
      };

      if (modoEdicion) {
        const platoRef = doc(db, "platos", platoIdEditando);
        await updateDoc(platoRef, datosPlato);
        toast.success("¡Plato actualizado correctamente!");
      } else {
        datosPlato.fechaCreacion = new Date().toISOString();
        await addDoc(collection(db, "platos"), datosPlato);
        toast.success("¡Plato registrado con éxito!");
      }
      
      resetFormulario();
      cargarDatos();
    } catch {
      toast.dismiss("foto");
      toast.error("Ocurrió un error al guardar el plato.");
    } finally {
      setProcesando(false);
    }
  };

  const resetFormulario = () => {
    setNombre(""); setDescripcion(""); setPrecio(""); setTiempoPrep("");
    setCategoria("Platos Fuertes"); setTieneVariantes(false); setVariantes([{ nombre: "", precio: "" }]);
    setFotoArchivo(null); setVistaPreviaImagen(null);
    setIngredientesMesa([]); setIngredientesLlevar([]); 
    setInsumoSeleccionadoId(""); setCantidadNecesaria("");
    setTipoRecetaActiva("Mesa");
    setMostrarFormulario(false); setModoEdicion(false); setPlatoIdEditando(null);
    const fileInput = document.getElementById("fotoPlatoInput");
    if (fileInput) fileInput.value = "";
  };

  const copiarRecetaMesaALlevar = () => {
    setIngredientesLlevar([...ingredientesMesa]);
    toast.success("Receta base copiada a 'Para Llevar'. Ahora agrega los envases.");
    setTipoRecetaActiva("Llevar");
  };

  if (cargando) return <div style={{ color: '#fff', padding: '2rem' }}>Cargando menú...</div>;

  return (
    <div className="gestion-platos" style={{ padding: '2rem', maxWidth: '1400px', margin: 'auto' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', background: 'rgba(255,255,255,0.02)', padding: '15px 20px', borderRadius: '12px', border: '1px solid #333' }}>
        <div>
          <h2 style={{ color: '#fff', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <MdOutlineFastfood color="#ff6b00" size={28}/> Gestión del Menú y Platos
          </h2>
          <p style={{ color: '#888', margin: '5px 0 0 0', fontSize: '0.9rem' }}>Administra subniveles, recetas dobles y precios.</p>
        </div>
        <button 
          onClick={() => { resetFormulario(); setMostrarFormulario(!mostrarFormulario); }}
          style={{ background: mostrarFormulario ? '#333' : '#ff6b00', color: '#fff', padding: '12px 24px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
          {mostrarFormulario ? <><FiX size={18}/> Cancelar</> : <><FiPlus size={18}/> Crear Plato Nuevo</>}
        </button>
      </div>

      {mostrarFormulario && (
        <div style={{ background: '#1a1a1a', padding: '30px', borderRadius: '16px', marginBottom: '2rem', border: '1px solid #444', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
          <h3 style={{ margin: '0 0 20px 0', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1px solid #333', paddingBottom: '15px' }}>
            {modoEdicion ? <><FiEdit2 color="#2196f3"/> Editando: <span style={{color: '#ff6b00'}}>{nombre}</span></> : <><FiPlus color="#4caf50"/> Registrar Nuevo Plato</>}
          </h3>
          
          <form onSubmit={handleSubmitPlato} style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2rem' }}>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem', alignItems: 'start' }}>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}><FiTag/> Nombre del Plato</label>
                    <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Pollo a la Leña" required style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                  </div>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}><FiList/> Categoría</label>
                    <select value={categoria} onChange={(e) => setCategoria(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }}>
                      <option value="Platos Fuertes">Platos Fuertes</option>
                      <option value="Comida Rápida">Comida Rápida</option>
                      <option value="Bebidas">Bebidas</option>
                      <option value="Postres">Postres</option>
                    </select>
                  </div>
                </div>

                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '15px', borderRadius: '12px', border: '1px solid #333' }}>
                  <label style={{ display: 'block', marginBottom: '12px', color: '#ccc', fontWeight: 'bold', fontSize: '0.95rem' }}>
                    ¿Este plato tiene Subniveles o Tamaños? (Ej: 1/4 Pollo, 1/2 Pollo)
                  </label>
                  <div style={{ display: 'flex', gap: '20px', marginBottom: '15px' }}>
                    <label style={{ color: '#fff', display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                      <input type="radio" checked={!tieneVariantes} onChange={() => setTieneVariantes(false)} style={{marginRight:'8px', width: '16px', height: '16px'}}/>
                      Precio Único
                    </label>
                    <label style={{ color: '#fff', display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '0.9rem' }}>
                      <input type="radio" checked={tieneVariantes} onChange={() => setTieneVariantes(true)} style={{marginRight:'8px', width: '16px', height: '16px'}}/>
                      Múltiples Subniveles / Tamaños
                    </label>
                  </div>

                  {!tieneVariantes ? (
                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}><FiDollarSign/> Precio Venta (Bs)</label>
                      <input type="number" step="0.50" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="Ej. 25.00" style={{ width: '100%', maxWidth: '250px', padding: '12px', borderRadius: '8px', border: '1px solid #4caf50', background: '#222', color: '#4caf50', fontSize: '1.1rem', fontWeight: 'bold', outline: 'none' }} />
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {variantes.map((v, i) => (
                        <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                          <input type="text" value={v.nombre} onChange={(e) => { const newV = [...variantes]; newV[i].nombre = e.target.value; setVariantes(newV); }} placeholder="Ej. Cuarto de Pollo" style={{ flex: 2, padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none' }}/>
                          <input type="number" step="0.50" value={v.precio} onChange={(e) => { const newV = [...variantes]; newV[i].precio = e.target.value; setVariantes(newV); }} placeholder="Precio (Bs)" style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #4caf50', background: '#222', color: '#4caf50', fontWeight:'bold', outline: 'none' }}/>
                          <button type="button" onClick={() => { if(variantes.length > 1) { const newV = variantes.filter((_, idx) => idx !== i); setVariantes(newV); } }} style={{ background:'transparent', color:'#ff4444', border:'none', cursor:'pointer', padding: '10px' }}><FiTrash2 size={20}/></button>
                        </div>
                      ))}
                      <button type="button" onClick={() => setVariantes([...variantes, {nombre:'', precio:''}])} style={{ width: 'fit-content', background: '#2196f3', color: '#fff', border: 'none', padding: '8px 15px', borderRadius: '6px', fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', marginTop: '5px' }}>
                        <FiPlus/> Agregar Subnivel
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '15px' }}>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}><FiClock/> Tiempo Estimado de Preparación (Min)</label>
                    <input type="number" value={tiempoPrep} onChange={(e) => setTiempoPrep(e.target.value)} placeholder="Ej. 15" required style={{ width: '100%', maxWidth: '250px', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none' }} />
                  </div>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', color: '#aaa', fontSize: '0.9rem' }}><FiInfo/> Descripción Breve</label>
                    <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej. Acompañado de papas fritas y ensalada..." style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', fontSize: '1rem', outline: 'none', minHeight: '80px', resize: 'vertical' }} />
                  </div>
                </div>
              </div>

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
                    <FiImage /> {vistaPreviaImagen ? "Cambiar Fotografía" : "Subir Fotografía"}
                  </span>
                  <input id="fotoPlatoInput" type="file" accept="image/*" onChange={manejarCambioFoto} style={{ display: 'none' }} />
                </label>
              </div>

            </div>

            {/* MÓDULO AVANZADO DE RECETAS */}
            <div style={{ background: 'rgba(255, 107, 0, 0.05)', padding: '20px', borderRadius: '12px', border: '1px solid rgba(255, 107, 0, 0.2)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <h4 style={{ color: '#ff6b00', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem' }}>
                  <FiShoppingBag /> Receta Base e Inventario a Descontar
                </h4>
                {tipoRecetaActiva === "Mesa" && ingredientesMesa.length > 0 && (
                  <button type="button" onClick={copiarRecetaMesaALlevar} style={{ background: '#2196f3', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', fontSize: '0.8rem', cursor: 'pointer', fontWeight: 'bold' }}>
                    Copiar ingredientes a Para Llevar ➔
                  </button>
                )}
              </div>

              {/* PESTAÑAS */}
              <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
                <button type="button" onClick={() => setTipoRecetaActiva("Mesa")} style={{ flex: 1, padding: '12px', borderRadius: '8px', border: tipoRecetaActiva === "Mesa" ? '1px solid #ff6b00' : '1px solid #444', background: tipoRecetaActiva === "Mesa" ? 'rgba(255,107,0,0.1)' : '#222', color: tipoRecetaActiva === "Mesa" ? '#ff6b00' : '#888', fontWeight: 'bold', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
                  <MdOutlineTableRestaurant size={20}/> Consumo en Salón (Mesa)
                </button>
                <button type="button" onClick={() => setTipoRecetaActiva("Llevar")} style={{ flex: 1, padding: '12px', borderRadius: '8px', border: tipoRecetaActiva === "Llevar" ? '1px solid #2196f3' : '1px solid #444', background: tipoRecetaActiva === "Llevar" ? 'rgba(33,150,243,0.1)' : '#222', color: tipoRecetaActiva === "Llevar" ? '#2196f3' : '#888', fontWeight: 'bold', cursor: 'pointer', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', transition: '0.2s' }}>
                  <MdDeliveryDining size={22}/> Consumo Para Llevar (Empaques)
                </button>
              </div>
              
              <div style={{ display: 'flex', gap: '15px', alignItems: 'end', marginBottom: '20px' }}>
                <div style={{ flex: 2 }}>
                  <label style={{ block: 'none', marginBottom: '8px', color: '#aaa', fontSize: '0.85rem' }}>Elegir del Almacén</label>
                  <select value={insumoSeleccionadoId} onChange={(e) => setInsumoSeleccionadoId(e.target.value)} style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #444', background: '#222', color: '#fff', outline: 'none' }}>
                    <option value="">-- Selecciona Insumo, Envase o Empaque --</option>
                    {inventario.map(insumo => ( <option key={insumo.id} value={insumo.id}>{insumo.nombre}</option> ))}
                  </select>
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '8px', color: '#ffb300', fontSize: '0.85rem', fontWeight: 'bold' }}>
                    Cant. a descontar ({insumoElegido ? insumoElegido.medidaReceta || insumoElegido.unidadReceta : 'U'})
                  </label>
                  <input type="number" step="0.01" value={cantidadNecesaria} onChange={(e) => setCantidadNecesaria(e.target.value)} placeholder="Ej. 150" style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ffb300', background: '#222', color: '#fff', outline: 'none', textAlign: 'center' }} />
                </div>
                <button type="button" onClick={agregarIngredienteAReceta} style={{ background: tipoRecetaActiva === "Mesa" ? '#ff6b00' : '#2196f3', color: '#fff', padding: '12px 25px', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <FiPlus /> Añadir
                </button>
              </div>

              {/* LISTA VISUAL EN FORMULARIO */}
              <div style={{ background: '#111', padding: '15px', borderRadius: '8px', border: '1px solid #333', minHeight: '80px' }}>
                <div style={{ color: '#888', fontSize: '0.8rem', marginBottom: '10px', textTransform: 'uppercase' }}>
                  Mostrando lista de: <strong style={{color: tipoRecetaActiva === "Mesa" ? '#ff6b00' : '#2196f3'}}>{tipoRecetaActiva === "Mesa" ? "Consumo en Mesa" : "Consumo Para Llevar"}</strong>
                </div>

                {(tipoRecetaActiva === "Mesa" ? ingredientesMesa : ingredientesLlevar).length === 0 ? (
                  <p style={{ color: '#666', fontStyle: 'italic', margin: 0, textAlign: 'center' }}>Aún no hay elementos en esta receta.</p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                    {(tipoRecetaActiva === "Mesa" ? ingredientesMesa : ingredientesLlevar).map(ing => (
                      <div key={ing.insumoId} style={{ display: 'flex', alignItems: 'center', gap: '8px', background: '#2a2a2a', padding: '6px 12px', borderRadius: '20px', border: '1px solid #555' }}>
                        <span style={{ color: '#fff', fontSize: '0.9rem' }}>
                          <strong>{ing.nombre}</strong> <span style={{color: tipoRecetaActiva === "Mesa" ? '#ff6b00' : '#2196f3'}}>({ing.cantidad} {ing.unidadReceta})</span>
                        </span>
                        <button type="button" onClick={() => quitarIngredienteDeReceta(ing.insumoId, tipoRecetaActiva)} style={{ background: 'transparent', border: 'none', color: '#ff4444', cursor: 'pointer', padding: '0 5px', display: 'flex', alignItems: 'center' }}>
                          <FiTrash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid #333', paddingTop: '20px' }}>
              <button type="submit" disabled={procesando} style={{ background: '#4caf50', color: '#fff', padding: '15px 30px', border: 'none', borderRadius: '8px', cursor: procesando ? 'not-allowed' : 'pointer', fontWeight: 'bold', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '10px', boxShadow: '0 5px 15px rgba(0,0,0,0.3)' }}>
                <FiSave size={20} /> {procesando ? "Guardando..." : (modoEdicion ? "Actualizar Plato" : "Registrar Plato Completo")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CUADRÍCULA DE PLATOS CREADOS (CON EL NUEVO ACORDEÓN) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '2rem' }}>
        {platos.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '4rem', color: '#888', background: '#1a1a1a', borderRadius: '12px', border: '1px dashed #444' }}>
            No hay platos registrados en el menú todavía. Haz clic en Crear Plato Nuevo.
          </div>
        ) : (
          platos.map(plato => {
            const baseIngredientesMesa = plato.ingredientesMesa || plato.ingredientes || [];
            const baseIngredientesLlevar = plato.ingredientesLlevar || plato.ingredientes || [];
            const estaAbierto = platosExpandidos.includes(plato.id);

            return (
              <div key={plato.id} style={{ background: '#1a1a1a', borderRadius: '16px', overflow: 'hidden', border: '1px solid #333', display: 'flex', flexDirection: 'column', transition: 'transform 0.2s', ':hover': { transform: 'translateY(-5px)' } }}>
                
                <div style={{ width: '100%', height: '200px', position: 'relative', background: '#111', padding: '10px', boxSizing: 'border-box' }}>
                  <img src={plato.fotoUrl} alt={plato.nombre} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                  
                  <button 
                    onClick={() => prepararEdicion(plato)}
                    style={{ position: 'absolute', top: '15px', right: '15px', background: 'rgba(0,0,0,0.8)', color: '#fff', border: '1px solid #555', padding: '8px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)', transition: '0.2s', zIndex: 10 }}
                    title="Editar este plato">
                    <FiEdit2 size={18} color="#2196f3"/>
                  </button>

                  <span style={{ position: 'absolute', top: '15px', left: '15px', background: '#ff6b00', color: '#fff', padding: '5px 12px', borderRadius: '20px', fontWeight: 'bold', fontSize: '0.8rem', boxShadow: '0 2px 5px rgba(0,0,0,0.5)' }}>
                    {plato.categoria}
                  </span>
                  <span style={{ position: 'absolute', bottom: '15px', right: '15px', background: 'rgba(0,0,0,0.8)', color: '#ccc', padding: '5px 10px', borderRadius: '8px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <FiClock /> {plato.tiempoPrep} min
                  </span>
                </div>

                <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div style={{ marginBottom: '15px' }}>
                    <h3 style={{ color: '#fff', margin: '0 0 8px 0', fontSize: '1.4rem' }}>{plato.nombre}</h3>
                    
                    {!plato.tieneVariantes ? (
                      <div style={{ color: '#4caf50', fontSize: '1.4rem', fontWeight: 'bold', marginBottom: '12px' }}>
                        {parseFloat(plato.precio).toFixed(2)} Bs
                      </div>
                    ) : (
                      <div style={{ marginBottom: '12px', background: 'rgba(255,255,255,0.03)', padding: '10px', borderRadius: '8px', border: '1px dashed #444' }}>
                        <strong style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#ccc', fontSize: '0.8rem', marginBottom: '8px', textTransform: 'uppercase' }}>
                          <FiLayers /> Opciones / Tamaños:
                        </strong>
                        {plato.variantes?.map((v, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#fff', fontSize: '0.9rem', marginBottom: '4px' }}>
                            <span>• {v.nombre}</span>
                            <span style={{ color: '#4caf50', fontWeight: 'bold' }}>{parseFloat(v.precio).toFixed(2)} Bs</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {plato.descripcion && (
                      <p style={{ color: '#aaa', fontSize: '0.9rem', margin: '0 0 15px 0', lineHeight: '1.5' }}>
                        {plato.descripcion}
                      </p>
                    )}
                  </div>

                  {/* ========================================================= */}
                  {/* NUEVO BOTÓN Y DESPLEGABLE ACORDEÓN DE FICHA TÉCNICA/RECETA */}
                  {/* ========================================================= */}
                  <div>
                    <button 
                      type="button"
                      onClick={() => toggleAcordeonReceta(plato.id)}
                      style={{ width: '100%', background: 'rgba(255,255,255,0.02)', border: '1px solid #333', padding: '10px 15px', borderRadius: '8px', color: estaAbierto ? '#ff6b00' : '#aaa', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', fontWeight: 'bold', transition: '0.2s', outline: 'none' }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FiList color={estaAbierto ? "#ff6b00" : "#888"}/>
                        {estaAbierto ? "Ocultar Ficha Técnica" : "Ver Ficha Técnica / Receta"}
                      </span>
                      {estaAbierto ? <FiChevronUp size={18}/> : <FiChevronDown size={18}/>}
                    </button>

                    {estaAbierto && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '15px', animation: 'fadeInAcordeon 0.25s ease-out' }}>
                        
                        {/* Receta Mesa */}
                        <div style={{ background: '#111', padding: '12px', borderRadius: '8px', border: '1px solid #2a2a2a', borderLeft: '4px solid #ff6b00' }}>
                          <strong style={{ color: '#ff6b00', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', textTransform: 'uppercase' }}>
                            <MdOutlineTableRestaurant size={14}/> Base (Salón):
                          </strong>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            {baseIngredientesMesa.length > 0 ? (
                              baseIngredientesMesa.map(ing => (
                                <span key={ing.insumoId} style={{ fontSize: '0.75rem', background: '#222', padding: '4px 8px', borderRadius: '6px', color: '#ccc', border: '1px solid #333' }}>
                                  {ing.nombre} <span style={{color: '#ff6b00', fontWeight: 'bold'}}>({ing.cantidad}{ing.unidadReceta})</span>
                                </span>
                              ))
                            ) : <span style={{ color: '#555', fontSize: '0.75rem', fontStyle: 'italic' }}>Sin insumos vinculados.</span>}
                          </div>
                        </div>

                        {/* Receta Llevar */}
                        <div style={{ background: '#111', padding: '12px', borderRadius: '8px', border: '1px solid #2a2a2a', borderLeft: '4px solid #2196f3' }}>
                          <strong style={{ color: '#2196f3', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '8px', textTransform: 'uppercase' }}>
                            <MdDeliveryDining size={14}/> Base (Delivery):
                          </strong>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                            {baseIngredientesLlevar.length > 0 ? (
                              baseIngredientesLlevar.map(ing => (
                                <span key={ing.insumoId} style={{ fontSize: '0.75rem', background: '#222', padding: '4px 8px', borderRadius: '6px', color: '#ccc', border: '1px solid #333' }}>
                                  {ing.nombre} <span style={{color: '#2196f3', fontWeight: 'bold'}}>({ing.cantidad}{ing.unidadReceta})</span>
                                </span>
                              ))
                            ) : <span style={{ color: '#555', fontSize: '0.75rem', fontStyle: 'italic' }}>Sin empaques vinculados.</span>}
                          </div>
                        </div>

                      </div>
                    )}
                  </div>

                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ESTILO PARA LA ANIMACIÓN FLUIDA DEL ACORDEÓN */}
      <style>{`
        @keyframes fadeInAcordeon {
          from { opacity: 0; transform: translateY(-5px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

    </div>
  );
};

export default Platos;