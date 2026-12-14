import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast, { Toaster } from "react-hot-toast";

// Firebase
import { auth, db, storage } from "../../../firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

// Íconos Modernos para Licorería
import { FiPieChart, FiMonitor, FiUser, FiLogOut, FiMenu, FiX, FiCamera, FiChevronDown, FiChevronRight, FiUsers, FiShoppingCart } from "react-icons/fi";
import { MdOutlineInventory, MdAttachMoney, MdLocalShipping } from "react-icons/md";
import { TbReceiptTax} from "react-icons/tb";
import { BsBoxSeam } from "react-icons/bs";

// Componentes (Asegúrate de crear o renombrar estos archivos en tu carpeta)
import Dashboard from './Dashboard'; 
import Inventario from './Inventario';
import PuntoVenta from './PuntoVenta';
import Caja from './Caja';
import Cuentas from './Cuentas';
import ListaCompras from './ListaCompras';
import Proveedores from './Proveedores'; // Antes era Cocina/Platos
import Clientes from './Clientes';       // Nuevo módulo sugerido
import GastosYResultados from './GastosYResultados';
import GestionPersonal from './GestionPersonal';

import './MenuPrincipal.css';

const MenuPrincipal = () => {
  const navigate = useNavigate();
  const [role, setRole] = useState("");
  const [userName, setUserName] = useState("");
  const [fotoPerfil, setFotoPerfil] = useState("");
  const [activeView, setActiveView] = useState("");
  const [cargando, setCargando] = useState(true);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  
  // Controles de Menús Desplegables
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [perfilDesplegado, setPerfilDesplegado] = useState(false);
  const [categoriasAbiertas, setCategoriasAbiertas] = useState({
    'Operaciones': true, 
    'Gestión de Stock': false,
    'Administración': false
  });

  // Estructura del menú adaptada a una Licorería
  const menuItems = [
    // OPERACIONES
    { id: 'dashboard', label: 'Dashboard', icon: <FiPieChart />, category: 'Operaciones', component: <Dashboard />, roles: ['ti', 'administrador', 'gerente'] },
    { id: 'venta', label: 'Punto de Venta', icon: <FiMonitor />, category: 'Operaciones', component: <PuntoVenta />, roles: ['ti', 'cajero', 'administrador', 'gerente'] },
    { id: 'caja', label: 'Flujo de Caja', icon: <MdAttachMoney />, category: 'Operaciones', component: <Caja />, roles: ['ti', 'cajero', 'administrador'] },
    { id: 'cuentas', label: 'Cierre de Turno', icon: <TbReceiptTax />, category: 'Operaciones', component: <Cuentas />, roles: ['ti', 'administrador', 'gerente'] },
    
    // GESTIÓN DE STOCK (Inventario)
    { id: 'inventario', label: 'Catálogo e Inventario', icon: <MdOutlineInventory />, category: 'Gestión de Stock', component: <Inventario />, roles: ['ti', 'administrador', 'almacenero', 'gerente'] },
    { id: 'listacompras', label: 'Órdenes de Compra', icon: <FiShoppingCart />, category: 'Gestión de Stock', component: <ListaCompras />, roles: ['ti', 'administrador', 'almacenero'] },
    { id: 'proveedores', label: 'Proveedores', icon: <MdLocalShipping />, category: 'Gestión de Stock', component: <Proveedores />, roles: ['ti', 'administrador', 'gerente'] },
    
    // ADMINISTRACIÓN
    { id: 'clientes', label: 'Clientes VIP', icon: <FiUsers />, category: 'Administración', component: <Clientes />, roles: ['ti', 'administrador', 'cajero'] },
    { id: 'gastos', label: 'Gastos Operativos', icon: <BsBoxSeam />, category: 'Administración', component: <GastosYResultados />, roles: ['ti', 'administrador', 'gerente'] },
    { id: 'gestionpersonal', label: 'Personal (RRHH)', icon: <FiUser />, category: 'Administración', component: <GestionPersonal />, roles: ['ti', 'administrador', 'gerente'] },
  ];

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDocRef = doc(db, "usuario", user.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const data = userDocSnap.data();
            const rolSeguro = data.rol ? data.rol.toLowerCase() : "sin rol";
            
            setRole(rolSeguro);
            setUserName(data.nombre || "Usuario Desconocido");
            setFotoPerfil(data.fotoUrl || "https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?q=80&w=150"); // Foto por defecto premium

            const allowed = menuItems.filter(item => item.roles.includes(rolSeguro));
            if (allowed.length > 0) setActiveView(allowed[0].id);
          } else {
            toast.error("Tu usuario no tiene perfil asignado.");
          }
        } catch {
          toast.error("Error de conexión con la base de datos.");
        }
      } else {
        navigate("/login");
      }
      setCargando(false);
    });

    return () => unsubscribe();
  }, [navigate]);

  const handleCambiarFoto = async (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    setSubiendoFoto(true);
    toast.loading("Actualizando perfil...", { id: "foto" });

    try {
      const usuarioActivo = auth.currentUser;
      const nombreUnico = `perfiles/${usuarioActivo.uid}_${Date.now()}_${archivo.name}`;
      const storageRef = ref(storage, nombreUnico);
      await uploadBytes(storageRef, archivo);
      const urlDescarga = await getDownloadURL(storageRef);

      await updateDoc(doc(db, "usuario", usuarioActivo.uid), { fotoUrl: urlDescarga });
      setFotoPerfil(urlDescarga);
      toast.success("Foto actualizada", { id: "foto" });
      setPerfilDesplegado(false);
    } catch  {
      toast.error("Error al actualizar la foto.", { id: "foto" });
    } finally {
      setSubiendoFoto(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      localStorage.clear();
      navigate("/login");
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  };

  const toggleCategoria = (categoria) => {
    setCategoriasAbiertas(prev => ({
      ...prev,
      [categoria]: !prev[categoria]
    }));
  };

  const allowedMenus = menuItems.filter(item => item.roles.includes(role));
  const currentViewComponent = menuItems.find(item => item.id === activeView)?.component;
  const groupedMenus = allowedMenus.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {});

  if (cargando) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--bg-dark)', color: 'var(--primary)' }}><h2>Iniciando sistema...</h2></div>;

  return (
    <div className="dashboard-container">
      <Toaster position="top-right" toastOptions={{ style: { background: '#0A0E17', color: '#F0F4F8', border: '1px solid #00E5FF' } }} />

      {/* Botón Celular */}
      <button className="menu-toggle" onClick={() => setMenuAbierto(!menuAbierto)} style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: '1.5rem', cursor: 'pointer', zIndex: 100 }}>
        {menuAbierto ? <FiX /> : <FiMenu />}
      </button>

      <aside className={`sidebar ${menuAbierto ? 'open' : ''}`} style={{ display: 'flex', flexDirection: 'column' }}>
        
        {/* LOGO LICORERÍA */}
        <div className="sidebar-header" style={{ padding: '25px 15px', textAlign: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.5rem', fontFamily: "'Playfair Display', serif", color: '#fff', letterSpacing: '1px' }}>
            LA CASA DEL <span style={{color: 'var(--primary)', textShadow: '0 0 10px rgba(0, 229, 255, 0.4)'}}>RON</span>
          </h2>
          <p style={{ margin: '5px 0 0 0', fontSize: '0.7rem', color: 'var(--text-dim)', letterSpacing: '2px' }}>LICORERÍA PREMIUM</p>
        </div>

        {/* CONTENEDOR DEL PERFIL */}
        <div style={{ position: 'relative', margin: '0 15px 20px 15px' }}>
          <div 
            onClick={() => setPerfilDesplegado(!perfilDesplegado)}
            style={{ background: perfilDesplegado ? 'rgba(0, 229, 255, 0.1)' : 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'all 0.3s ease', border: '1px solid var(--border-glass)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img src={fotoPerfil} alt="Perfil" style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }} />
              <div style={{ overflow: 'hidden' }}>
                <strong style={{ color: '#fff', display: 'block', fontSize: '0.95rem', whiteSpace: 'nowrap' }}>{userName}</strong>
                <span style={{ color: 'var(--primary)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 'bold' }}>{role}</span>
              </div>
            </div>
            <span style={{ color: 'var(--text-dim)' }}>
              {perfilDesplegado ? <FiChevronDown /> : <FiChevronRight />}
            </span>
          </div>

          {/* MENU FLOTANTE PERFIL */}
          {perfilDesplegado && (
            <div style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, width: '100%', background: '#0A0E17', borderRadius: '10px', border: '1px solid var(--border-glass)', boxShadow: '0 10px 25px rgba(0,0,0,0.8)', zIndex: 50, overflow: 'hidden', backdropFilter: 'blur(10px)' }}>
              
              <label htmlFor="inputFotoPerfil" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 15px', color: 'var(--text-main)', cursor: 'pointer', fontSize: '0.9rem', borderBottom: '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s' }} onMouseOver={(e) => e.target.style.background = 'rgba(255,255,255,0.05)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <FiCamera style={{ fontSize: '1.2rem', color: 'var(--primary)' }} />
                {subiendoFoto ? "Actualizando..." : "Cambiar foto"}
              </label>
              <input id="inputFotoPerfil" type="file" accept="image/*" onChange={handleCambiarFoto} disabled={subiendoFoto} style={{ display: 'none' }} />
              
              <div onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '14px 15px', color: '#ff4b4b', cursor: 'pointer', fontSize: '0.9rem', transition: 'background 0.2s' }} onMouseOver={(e) => e.target.style.background = 'rgba(255, 75, 75, 0.1)'} onMouseOut={(e) => e.target.style.background = 'transparent'}>
                <FiLogOut style={{ fontSize: '1.2rem' }} />
                Cerrar sesión
              </div>

            </div>
          )}
        </div>

        {/* NAVEGACIÓN TIPO ACORDEÓN */}
        <nav className="sidebar-nav" style={{ padding: '0 15px', flex: 1, overflowY: 'auto' }}>
          {Object.entries(groupedMenus).map(([category, items]) => (
            <div key={category} style={{ marginBottom: '15px' }}>
              
              <button 
                onClick={() => toggleCategoria(category)}
                style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 'none', color: 'var(--text-dim)', padding: '10px 5px', cursor: 'pointer', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: '600' }}
              >
                {category}
                <span>{categoriasAbiertas[category] ? <FiChevronDown /> : <FiChevronRight />}</span>
              </button>

              {categoriasAbiertas[category] && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '8px' }}>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setActiveView(item.id); setMenuAbierto(false); }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '12px', width: '100%', padding: '12px 15px',
                        background: activeView === item.id ? 'rgba(0, 229, 255, 0.08)' : 'transparent',
                        color: activeView === item.id ? 'var(--primary)' : 'var(--text-main)',
                        border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '0.9rem', textAlign: 'left', transition: 'all 0.3s ease',
                        fontWeight: activeView === item.id ? '600' : '400',
                        borderLeft: activeView === item.id ? '4px solid var(--primary)' : '4px solid transparent',
                        boxShadow: activeView === item.id ? 'inset 0 0 15px rgba(0, 229, 255, 0.05)' : 'none'
                      }}
                    >
                      <span style={{ fontSize: '1.3rem', filter: activeView === item.id ? 'drop-shadow(0 0 5px rgba(0, 229, 255, 0.5))' : 'none' }}>
                        {item.icon}
                      </span>
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

            </div>
          ))}
        </nav>
      </aside>

      {menuAbierto && <div className="sidebar-overlay" onClick={() => setMenuAbierto(false)}></div>}

      {/* CONTENEDOR PRINCIPAL DONDE SE CARGAN LOS MÓDULOS */}
      <main className="main-content" style={{ background: 'var(--bg-dark)', minHeight: '100vh', padding: '20px' }}>
        {currentViewComponent ? currentViewComponent : <div style={{ color: 'var(--text-dim)', textAlign: 'center', padding: '4rem', fontSize: '1.2rem', background: 'var(--bg-card)', borderRadius: '15px', border: '1px solid var(--border-glass)' }}>Módulo en desarrollo para La Casa del Ron</div>}
      </main>
    </div>
  );
};

export default MenuPrincipal;