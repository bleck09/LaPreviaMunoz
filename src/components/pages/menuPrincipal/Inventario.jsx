import React, { useState, useEffect } from "react";
import { db, storage } from "../../../firebase"; // Importamos storage
import { collection, getDocs, addDoc, updateDoc, deleteDoc, doc, Timestamp } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import toast from "react-hot-toast";
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiImage, FiUploadCloud } from "react-icons/fi";
import "./Inventario.css";

const Inventario = () => {
  const [productos, setProductos] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  
  // Modal y Formularios
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);

  const [form, setForm] = useState({
    nombre: "",
    categoria: "Licores",
    presentacion: "", // 750ml, Pequeño, Grande
    costoPaquete: "", // Cuánto costó la caja/docena
    unidadesPaquete: "1", // Cuántas unidades trae (por defecto 1)
    costoUnitario: "0.00",
    margen: "20", // 20% por defecto
    precioVenta: "0.00",
    stockUnidades: "", // Stock actual en unidades sueltas
    fotoUrl: ""
  });

  const obtenerInventario = async () => {
    try {
      setCargando(true);
      const querySnapshot = await getDocs(collection(db, "inventario"));
      const lista = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setProductos(lista);
    } catch {
      toast.error("Error al cargar inventario.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    obtenerInventario();
  }, []);

  // ==========================================
  // MOTOR MATEMÁTICO DE PRECIOS
  // ==========================================
  const calcularPrecios = (campo, valor, estadoActual) => {
    let nuevoEstado = { ...estadoActual, [campo]: valor };

    const costoPaq = parseFloat(nuevoEstado.costoPaquete) || 0;
    const unidPaq = parseFloat(nuevoEstado.unidadesPaquete) || 1;
    const margen = parseFloat(nuevoEstado.margen) || 0;
    const precioManual = parseFloat(nuevoEstado.precioVenta) || 0;

    // 1. Siempre calcular Costo Unitario
    const costoUni = (costoPaq / unidPaq);
    nuevoEstado.costoUnitario = costoUni.toFixed(2);

    // 2. Si cambiamos costos o margen, recalculamos el Precio de Venta
    if (campo !== 'precioVenta') {
      const ganancia = costoUni * (margen / 100);
      nuevoEstado.precioVenta = Math.ceil(costoUni + ganancia).toFixed(2); // Redondea hacia arriba
    } 
    // 3. Si el usuario escribe el Precio de Venta manualmente, recalculamos el Margen
    else {
      if (costoUni > 0) {
        const nuevoMargen = ((precioManual - costoUni) / costoUni) * 100;
        nuevoEstado.margen = nuevoMargen.toFixed(2);
      }
    }
    return nuevoEstado;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm(estadoPrevio => calcularPrecios(name, value, estadoPrevio));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFotoArchivo(file);
      setFotoPreview(URL.createObjectURL(file));
    }
  };

  // ==========================================
  // GUARDAR EN BASE DE DATOS Y STORAGE
  // ==========================================
  const handleSubmit = async (e) => {
    e.preventDefault();
    setGuardando(true);
    
    try {
      let urlImagen = form.fotoUrl;

      // Si hay una foto nueva, la subimos a Firebase Storage
      if (fotoArchivo) {
        toast.loading("Subiendo imagen...", { id: "upload" });
        const storageRef = ref(storage, `inventario/${Date.now()}_${fotoArchivo.name}`);
        await uploadBytes(storageRef, fotoArchivo);
        urlImagen = await getDownloadURL(storageRef);
        toast.dismiss("upload");
      }

      const datosProducto = {
        nombre: form.nombre.trim(),
        categoria: form.categoria.trim(),
        presentacion: form.presentacion.trim(),
        costoPaquete: parseFloat(form.costoPaquete) || 0,
        unidadesPaquete: parseInt(form.unidadesPaquete) || 1,
        costoUnitario: parseFloat(form.costoUnitario) || 0,
        margen: parseFloat(form.margen) || 0,
        precioVenta: parseFloat(form.precioVenta) || 0,
        stockUnidades: parseInt(form.stockUnidades) || 0,
        fotoUrl: urlImagen,
        actualizado: Timestamp.now()
      };

      if (editandoId) {
        await updateDoc(doc(db, "inventario", editandoId), datosProducto);
        toast.success("Producto actualizado 📦");
      } else {
        await addDoc(collection(db, "inventario"), { ...datosProducto, creado: Timestamp.now() });
        toast.success("Producto registrado 🚀");
      }

      cerrarModal();
      obtenerInventario();
    } catch (error) {
      toast.error("Error al guardar el producto.");
      console.error(error);
    } finally {
      setGuardando(false);
    }
  };

  const abrirEditar = (producto) => {
    setEditandoId(producto.id);
    setForm({
      nombre: producto.nombre,
      categoria: producto.categoria || "Licores",
      presentacion: producto.presentacion || "",
      costoPaquete: producto.costoPaquete || "",
      unidadesPaquete: producto.unidadesPaquete || "1",
      costoUnitario: producto.costoUnitario || "0.00",
      margen: producto.margen || "20",
      precioVenta: producto.precioVenta || "0.00",
      stockUnidades: producto.stockUnidades || "",
      fotoUrl: producto.fotoUrl || ""
    });
    setFotoPreview(producto.fotoUrl || null);
    setModalAbierto(true);
  };

  const eliminarProducto = async (id) => {
    if (window.confirm("¿Eliminar este producto permanentemente?")) {
      try {
        await deleteDoc(doc(db, "inventario", id));
        toast.success("Producto eliminado");
        obtenerInventario();
      } catch {
        toast.error("Error al eliminar.");
      }
    }
  };

  const cerrarModal = () => {
    setModalAbierto(false);
    setEditandoId(null);
    setFotoArchivo(null);
    setFotoPreview(null);
    setForm({
      nombre: "", categoria: "Licores", presentacion: "", costoPaquete: "", unidadesPaquete: "1",
      costoUnitario: "0.00", margen: "20", precioVenta: "0.00", stockUnidades: "", fotoUrl: ""
    });
  };

  const productosFiltrados = productos.filter(p => 
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) || p.categoria.toLowerCase().includes(busqueda.toLowerCase())
  );

  return (
    <div className="inventario-container">
      <div className="inventario-header">
        <div>
          <h2>Inventario <span>General</span></h2>
          <p>Gestión de productos, cajas, unidades y márgenes de ganancia.</p>
        </div>
        <button className="btn-cyan-glow" onClick={() => setModalAbierto(true)}>
          <FiPlus size={18} /> Registrar Producto
        </button>
      </div>

      <div className="search-box mb-4">
        <FiSearch className="search-icon" />
        <input type="text" placeholder="Buscar producto o categoría..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>

      <div className="table-responsive">
        <table className="inventario-table">
          <thead>
            <tr>
              <th>Foto</th>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Presentación</th>
              <th>Stock (Unid)</th>
              <th>Costo Uni.</th>
              <th>P. Venta</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cargando ? (
              <tr><td colSpan="8" className="text-center">Cargando datos...</td></tr>
            ) : productosFiltrados.length === 0 ? (
              <tr><td colSpan="8" className="text-center">No hay productos.</td></tr>
            ) : (
              productosFiltrados.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.fotoUrl ? <img src={p.fotoUrl} alt={p.nombre} className="img-tabla" /> : <div className="img-placeholder-tabla"><FiImage/></div>}
                  </td>
                  <td><strong>{p.nombre}</strong></td>
                  <td><span className="badge-categoria">{p.categoria}</span></td>
                  <td>{p.presentacion}</td>
                  <td><span className={`stock-badge ${p.stockUnidades <= 5 ? 'low-stock' : 'normal-stock'}`}>{p.stockUnidades}</span></td>
                  <td>Bs {Number(p.costoUnitario).toFixed(2)}</td>
                  <td className="precio-venta-cell">Bs {Number(p.precioVenta).toFixed(2)}</td>
                  <td>
                    <div className="action-buttons">
                      <button className="btn-action edit" onClick={() => abrirEditar(p)}><FiEdit2 /></button>
                      <button className="btn-action delete" onClick={() => eliminarProducto(p.id)}><FiTrash2 /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modalAbierto && (
        <div className="modal-overlay">
          <div className="modal-content glass-card large-modal">
            <h3>{editandoId ? "Editar Producto" : "Registrar Producto"}</h3>
            
            <form onSubmit={handleSubmit} className="modal-form">
              
              <div className="form-grid-layout">
                {/* LADO IZQUIERDO: FOTO */}
                <div className="foto-upload-section">
                  <label htmlFor="fotoInput" className="foto-label-box">
                    {fotoPreview ? (
                      <img src={fotoPreview} alt="Preview" className="foto-preview" />
                    ) : (
                      <div className="foto-empty">
                        <FiUploadCloud size={40} />
                        <span>Subir Foto</span>
                      </div>
                    )}
                  </label>
                  <input id="fotoInput" type="file" accept="image/*" onChange={handleFileChange} style={{display:'none'}} />
                </div>

                {/* LADO DERECHO: DATOS */}
                <div className="datos-section">
                  <div className="form-row">
                    <div className="input-group">
                      <label>Nombre del Producto</label>
                      <input type="text" name="nombre" placeholder="Ej. Marlboro / Ron Abuelo" value={form.nombre} onChange={handleChange} required />
                    </div>
                    <div className="input-group">
                      <label>Categoría (Línea)</label>
                      <input type="text" name="categoria" placeholder="Licores, Cigarros, Snacks..." value={form.categoria} onChange={handleChange} required />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="input-group">
                      <label>Detalle / Tamaño (ml, gr, etc)</label>
                      <input type="text" name="presentacion" placeholder="Ej. 750ml, Pequeño, Cajetilla 20" value={form.presentacion} onChange={handleChange} required />
                    </div>
                    <div className="input-group">
                      <label>Stock Inicial (Unidades sueltas)</label>
                      <input type="number" name="stockUnidades" placeholder="0" value={form.stockUnidades} onChange={handleChange} required />
                    </div>
                  </div>

                  {/* ZONA DE COMPRA Y COSTOS */}
                  <div className="box-resaltada">
                    <h4>Datos de Compra (Mayorista)</h4>
                    <div className="form-row">
                      <div className="input-group">
                        <label>Costo total del Paquete/Caja (Bs)</label>
                        <input type="number" step="0.01" name="costoPaquete" value={form.costoPaquete} onChange={handleChange} required />
                      </div>
                      <div className="input-group">
                        <label>¿Cuántas unidades trae?</label>
                        <input type="number" name="unidadesPaquete" placeholder="Ej. 12" value={form.unidadesPaquete} onChange={handleChange} required />
                      </div>
                    </div>
                    <p className="texto-ayuda">Costo por unidad calculado: <span className="highlight-text">Bs {form.costoUnitario}</span></p>
                  </div>

                  {/* ZONA DE GANANCIA Y VENTA */}
                  <div className="box-resaltada ganancia-box">
                    <h4>Precio Final de Venta al Público</h4>
                    <div className="form-row">
                      <div className="input-group">
                        <label>Margen Ganancia (%)</label>
                        <input type="number" step="0.01" name="margen" value={form.margen} onChange={handleChange} required />
                      </div>
                      <div className="input-group">
                        <label>Precio de Venta (Bs) <small>(Editable)</small></label>
                        <input type="number" step="0.01" name="precioVenta" value={form.precioVenta} onChange={handleChange} className="price-input-highlight" required />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-outline-glass" onClick={cerrarModal} disabled={guardando}>Cancelar</button>
                <button type="submit" className="btn-cyan-glow" disabled={guardando}>
                  {guardando ? "Guardando..." : "Guardar Producto"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventario;