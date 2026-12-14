import React, { useState, useEffect } from "react";
import { db } from "../../../firebase";
import { collection, getDocs, addDoc, doc, updateDoc, Timestamp } from "firebase/firestore";
import toast from "react-hot-toast";
import { FiSearch, FiShoppingCart, FiTrash2, FiPlus, FiMinus, FiCheckCircle } from "react-icons/fi";
import { BsQrCode, BsCashStack } from "react-icons/bs";
import "./PuntoVenta.css";

const PuntoVenta = () => {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState(["Todas"]);
  const [categoriaActiva, setCategoriaActiva] = useState("Todas");
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);

  // Estado del Carrito y Venta
  const [carrito, setCarrito] = useState([]);
  const [metodoPago, setMetodoPago] = useState("Efectivo"); // Efectivo, QR, Mixto
  const [montoEfectivo, setMontoEfectivo] = useState("");
  const [montoQR, setMontoQR] = useState("");
  const [procesando, setProcesando] = useState(false);

  // Cargar inventario al iniciar
  useEffect(() => {
    const obtenerInventario = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "inventario"));
        const lista = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Extraer categorías únicas
        const cats = ["Todas", ...new Set(lista.map(item => item.categoria))];
        
        setProductos(lista);
        setCategorias(cats);
      } catch {
        toast.error("Error al cargar productos.");
      } finally {
        setCargando(false);
      }
    };
    obtenerInventario();
  }, []);

  // ================= LOGICA DEL CARRITO =================
  const agregarAlCarrito = (producto) => {
    const itemExistente = carrito.find(item => item.id === producto.id);
    
    if (itemExistente) {
      if (itemExistente.cantidad >= producto.stockUnidades) {
        toast.error(`Stock máximo alcanzado para ${producto.nombre}`);
        return;
      }
      setCarrito(carrito.map(item => 
        item.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item
      ));
    } else {
      if (producto.stockUnidades <= 0) {
        toast.error("Producto sin stock");
        return;
      }
      setCarrito([...carrito, { ...producto, cantidad: 1 }]);
    }
  };

  const modificarCantidad = (id, delta) => {
    setCarrito(carrito.map(item => {
      if (item.id === id) {
        const nuevaCantidad = item.cantidad + delta;
        if (nuevaCantidad > 0 && nuevaCantidad <= item.stockUnidades) {
          return { ...item, cantidad: nuevaCantidad };
        }
      }
      return item;
    }));
  };

  const eliminarDelCarrito = (id) => {
    setCarrito(carrito.filter(item => item.id !== id));
  };

  const vaciarCarrito = () => {
    setCarrito([]);
    setMontoEfectivo("");
    setMontoQR("");
    setMetodoPago("Efectivo");
  };

  // ================= CALCULADORA DE TOTALES Y CAMBIO =================
  const totalVenta = carrito.reduce((acc, item) => acc + (item.precioVenta * item.cantidad), 0);
  
  let cambio = 0;
  let totalPagado = 0;

  if (metodoPago === "Efectivo") {
    totalPagado = parseFloat(montoEfectivo) || 0;
    cambio = totalPagado - totalVenta;
  } else if (metodoPago === "QR") {
    totalPagado = totalVenta; // El QR suele ser exacto
    cambio = 0;
  } else if (metodoPago === "Mixto") {
    const efectivo = parseFloat(montoEfectivo) || 0;
    const qr = parseFloat(montoQR) || 0;
    totalPagado = efectivo + qr;
    cambio = totalPagado - totalVenta;
  }

  const pagoValido = totalPagado >= totalVenta && carrito.length > 0;

  // ================= PROCESAR LA VENTA =================
  const confirmarVenta = async () => {
    if (!pagoValido) {
      toast.error("El monto ingresado no cubre el total de la venta.");
      return;
    }
    setProcesando(true);

    try {
      // 1. Guardar el registro de la venta
      const nuevaVenta = {
        fecha: Timestamp.now(),
        articulos: carrito.map(item => ({
          id: item.id,
          nombre: item.nombre,
          cantidad: item.cantidad,
          precioUnitario: item.precioVenta,
          subtotal: item.precioVenta * item.cantidad
        })),
        total: totalVenta,
        metodoPago: metodoPago,
        montoEfectivo: metodoPago === "QR" ? 0 : parseFloat(montoEfectivo) || 0,
        montoQR: metodoPago === "Efectivo" ? 0 : (metodoPago === "QR" ? totalVenta : parseFloat(montoQR) || 0),
        cambioEntregado: cambio > 0 ? cambio : 0,
        vendedor: localStorage.getItem("userName") || "Cajero"
      };

      await addDoc(collection(db, "ventas"), nuevaVenta);

      // 2. Descontar el stock del inventario
      for (const item of carrito) {
        const productoRef = doc(db, "inventario", item.id);
        const nuevoStock = item.stockUnidades - item.cantidad;
        await updateDoc(productoRef, { stockUnidades: nuevoStock });
      }

      toast.success("Venta procesada con éxito 🥃");
      
      // Actualizar el stock visualmente sin recargar la página
      setProductos(productos.map(p => {
        const itemVendido = carrito.find(c => c.id === p.id);
        return itemVendido ? { ...p, stockUnidades: p.stockUnidades - itemVendido.cantidad } : p;
      }));

      vaciarCarrito();
    } catch (error) {
      console.error(error);
      toast.error("Error al procesar la venta.");
    } finally {
      setProcesando(false);
    }
  };

  // Filtrar productos
  const productosFiltrados = productos.filter(p => {
    const coincideBusqueda = p.nombre.toLowerCase().includes(busqueda.toLowerCase());
    const coincideCategoria = categoriaActiva === "Todas" || p.categoria === categoriaActiva;
    return coincideBusqueda && coincideCategoria;
  });

  return (
    <div className="pos-container">
      
      {/* LADO IZQUIERDO: CATÁLOGO */}
      <div className="pos-catalog">
        
        <div className="catalog-header">
          <h2>Punto de <span>Venta</span></h2>
          
          <div className="search-box">
            <FiSearch className="search-icon" />
            <input 
              type="text" 
              placeholder="Buscar producto por nombre..." 
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          {/* Filtros de Categoría */}
          <div className="category-filters">
            {categorias.map(cat => (
              <button 
                key={cat} 
                className={`filter-btn ${categoriaActiva === cat ? 'active' : ''}`}
                onClick={() => setCategoriaActiva(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Grilla de Productos */}
        <div className="products-grid">
          {cargando ? (
            <p className="loading-text">Cargando productos...</p>
          ) : productosFiltrados.length === 0 ? (
            <p className="loading-text">No se encontraron productos.</p>
          ) : (
            productosFiltrados.map(p => (
              <div 
                key={p.id} 
                className={`product-card ${p.stockUnidades === 0 ? 'out-of-stock' : ''}`}
                onClick={() => agregarAlCarrito(p)}
              >
                <div className="card-img-container">
                  {p.fotoUrl ? (
                    <img src={p.fotoUrl} alt={p.nombre} className="product-image" />
                  ) : (
                    <div className="no-image-placeholder">Sin Foto</div>
                  )}
                  <span className="stock-indicator">Stock: {p.stockUnidades}</span>
                </div>
                <div className="card-info">
                  <h4>{p.nombre}</h4>
                  <p className="card-detail">{p.presentacion}</p>
                  <span className="card-price">Bs {Number(p.precioVenta).toFixed(2)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* LADO DERECHO: TICKET Y COBRO */}
      <div className="pos-checkout glass-card">
        <div className="checkout-header">
          <h3><FiShoppingCart /> Orden Actual</h3>
          <button className="btn-clear" onClick={vaciarCarrito} disabled={carrito.length === 0}>
            Vaciar
          </button>
        </div>

        {/* Lista del Carrito */}
        <div className="cart-list">
          {carrito.length === 0 ? (
            <div className="empty-cart-msg">El carrito está vacío</div>
          ) : (
            carrito.map(item => (
              <div key={item.id} className="cart-item">
                <div className="item-details">
                  <h5>{item.nombre}</h5>
                  <p>Bs {Number(item.precioVenta).toFixed(2)} x {item.cantidad}</p>
                </div>
                
                <div className="item-controls">
                  <button onClick={() => modificarCantidad(item.id, -1)}><FiMinus /></button>
                  <span>{item.cantidad}</span>
                  <button onClick={() => modificarCantidad(item.id, 1)}><FiPlus /></button>
                </div>
                
                <div className="item-subtotal">
                  Bs {(item.precioVenta * item.cantidad).toFixed(2)}
                </div>
                
                <button className="btn-remove" onClick={() => eliminarDelCarrito(item.id)}>
                  <FiTrash2 />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Totales y Métodos de Pago */}
        <div className="checkout-summary">
          <div className="total-row">
            <span>TOTAL A COBRAR</span>
            <span className="total-amount">Bs {totalVenta.toFixed(2)}</span>
          </div>

          <div className="payment-methods">
            <button className={`pay-btn ${metodoPago === 'Efectivo' ? 'active' : ''}`} onClick={() => setMetodoPago('Efectivo')}>
              <BsCashStack /> Efectivo
            </button>
            <button className={`pay-btn ${metodoPago === 'QR' ? 'active' : ''}`} onClick={() => setMetodoPago('QR')}>
              <BsQrCode /> QR
            </button>
            <button className={`pay-btn ${metodoPago === 'Mixto' ? 'active' : ''}`} onClick={() => setMetodoPago('Mixto')}>
              Mixto
            </button>
          </div>

          {/* Inputs de Cobro dinámicos */}
          <div className="payment-inputs">
            {(metodoPago === 'Efectivo' || metodoPago === 'Mixto') && (
              <div className="input-group">
                <label>Efectivo Recibido (Bs)</label>
                <input 
                  type="number" 
                  value={montoEfectivo} 
                  onChange={(e) => setMontoEfectivo(e.target.value)}
                  placeholder="0.00"
                  min="0"
                />
              </div>
            )}
            
            {(metodoPago === 'Mixto') && (
              <div className="input-group">
                <label>Pago por QR (Bs)</label>
                <input 
                  type="number" 
                  value={montoQR} 
                  onChange={(e) => setMontoQR(e.target.value)}
                  placeholder="0.00"
                  min="0"
                />
              </div>
            )}
          </div>

          {/* Calculadora de Cambio */}
          {(metodoPago === 'Efectivo' || metodoPago === 'Mixto') && (
            <div className={`change-row ${cambio < 0 ? 'debt' : 'ok'}`}>
              <span>CAMBIO A DEVOLVER:</span>
              <span className="change-amount">
                {cambio < 0 ? "Falta dinero" : `Bs ${cambio.toFixed(2)}`}
              </span>
            </div>
          )}

          <button 
            className="btn-cyan-glow btn-checkout" 
            disabled={!pagoValido || procesando}
            onClick={confirmarVenta}
          >
            {procesando ? "Procesando..." : <><FiCheckCircle size={20}/> CONFIRMAR VENTA</>}
          </button>
        </div>

      </div>
    </div>
  );
};

export default PuntoVenta;