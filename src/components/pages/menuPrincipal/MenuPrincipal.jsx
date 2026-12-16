import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import toast, { Toaster } from "react-hot-toast";
import { ConfirmHost } from "../../utils/Confirmar";
import DeslizarRefrescar from "../../utils/DeslizarRefrescar";
import BannerConexion from "../../utils/BannerConexion";

// Firebase
import { auth, db } from "../../../firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { FiPieChart, FiLogOut, FiChevronDown, FiChevronRight, FiShoppingCart, FiUsers, FiSettings, FiLock, FiMoreHorizontal, FiUser, FiX, FiArrowLeft } from "react-icons/fi";
import { MdOutlineInventory, MdAttachMoney } from "react-icons/md";
import { TbReceiptTax } from "react-icons/tb";
import { BsBoxSeam } from "react-icons/bs";

const Dashboard = lazy(() => import('./Dashboard'));
const Inventario = lazy(() => import('./Inventario'));
const PuntoVenta = lazy(() => import('./PuntoVenta'));
const Caja = lazy(() => import('./Caja'));
const Cuentas = lazy(() => import('./Cuentas'));
const ListaCompras = lazy(() => import('./ListaCompras'));
const GastosYResultados = lazy(() => import('./GastosYResultados'));
const GestionUsuarios = lazy(() => import('./GestionUsuarios'));
const Configuracion = lazy(() => import('./Configuracion'));
import BloqueoHuella from './BloqueoHuella';
import PantallaCarga from '../../utils/PantallaCarga';
import { huellaActiva, verificarHuella, marcarSesionOk, sesionOk, limpiarSesionOk } from '../../utils/biometria';
import logo from '../../../assets/logo.svg';
import iconoMarca from '../../../assets/icono.svg';
import './MenuPrincipal.css';
import './BottomNav.css';

// Minutos en segundo plano antes de volver a pedir la huella
const MINUTOS_BLOQUEO = 5;

const TODOS = ['ti', 'administrador', 'vendedor'];

// Menú de La Previa Muñoz. Roles: ti (soporte), administrador (dueña), vendedor (atiende y cobra)
const MENU = [
  { id: 'venta', label: 'Vender', icon: <FiShoppingCart />, category: 'Operaciones', component: <PuntoVenta />, roles: TODOS },
  { id: 'caja', label: 'Caja', icon: <MdAttachMoney />, category: 'Operaciones', component: <Caja />, roles: ['ti', 'administrador'] },
  { id: 'cuentas', label: 'Cierre de Turno', icon: <TbReceiptTax />, category: 'Operaciones', component: <Cuentas />, roles: ['ti', 'administrador'] },

  { id: 'dashboard', label: 'Resumen', icon: <FiPieChart />, category: 'Negocio', component: <Dashboard />, roles: ['ti', 'administrador'] },
  { id: 'inventario', label: 'Productos', icon: <MdOutlineInventory />, category: 'Negocio', component: <Inventario />, roles: ['ti', 'administrador'] },
  { id: 'listacompras', label: 'Pedidos', icon: <FiShoppingCart />, category: 'Negocio', component: <ListaCompras />, roles: ['ti', 'administrador'] },
  { id: 'gastos', label: 'Gastos', icon: <BsBoxSeam />, category: 'Negocio', component: <GastosYResultados />, roles: ['ti', 'administrador'] },
  { id: 'usuarios', label: 'Usuarios', icon: <FiUsers />, category: 'Negocio', component: <GestionUsuarios />, roles: ['ti'] },

  { id: 'configuracion', label: 'Configuración', icon: <FiSettings />, category: 'Cuenta', component: <Configuracion />, roles: TODOS },
];

// Qué va a cada lado del botón central, en orden de preferencia
const PREF_IZQUIERDA = ['dashboard', 'inventario', 'configuracion'];
const PREF_DERECHA = ['gastos', 'configuracion'];

const MenuPrincipal = () => {
  const navigate = useNavigate();
  const [role, setRole] = useState("");
  const [userName, setUserName] = useState("");
  const [uid, setUid] = useState("");
  const [fotoPerfil, setFotoPerfil] = useState("");
  const [activeView, setActiveView] = useState("");
  const [cargando, setCargando] = useState(true);
  const [bloqueado, setBloqueado] = useState(false);
  const [perfilDesplegado, setPerfilDesplegado] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const [historial, setHistorial] = useState([]); // pantallas por las que pasaste, para el botón Atrás
  const [categoriasAbiertas, setCategoriasAbiertas] = useState({ 'Operaciones': true, 'Negocio': true, 'Cuenta': true });
  const ocultoDesde = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        navigate("/login");
        setCargando(false);
        return;
      }
      try {
        const userDocSnap = await getDoc(doc(db, "usuario", user.uid));
        if (!userDocSnap.exists()) {
          toast.error("Tu usuario no tiene perfil asignado.");
        } else {
          const data = userDocSnap.data();
          if (data.estadoActivo === false) {
            toast.error("Tu usuario está desactivado. Habla con el administrador.");
            await signOut(auth);
            navigate("/login");
            return;
          }
          const rolSeguro = data.rol ? data.rol.toLowerCase() : "sin rol";
          setRole(rolSeguro);
          setUid(user.uid);
          setUserName(data.nombre || "Usuario");
          setFotoPerfil(data.fotoUrl || "");

          const permitidos = MENU.filter(item => item.roles.includes(rolSeguro));
          if (permitidos.length > 0) setActiveView(permitidos[0].id);

          // Con huella activada, al abrir la app se pide antes de mostrar nada
          if (huellaActiva(user.uid) && !sesionOk(user.uid)) setBloqueado(true);
        }
      } catch {
        toast.error("Error de conexión con la base de datos.");
      }
      setCargando(false);
    });
    return () => unsubscribe();
  }, [navigate]);

  // Vuelve a pedir la huella si la app estuvo varios minutos en segundo plano
  useEffect(() => {
    if (!uid) return;
    const alCambiarVisibilidad = () => {
      if (document.hidden) {
        ocultoDesde.current = Date.now();
      } else if (ocultoDesde.current && huellaActiva(uid)) {
        const minutos = (Date.now() - ocultoDesde.current) / 60000;
        if (minutos >= MINUTOS_BLOQUEO) {
          limpiarSesionOk(uid);
          setBloqueado(true);
        }
        ocultoDesde.current = null;
      }
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    return () => document.removeEventListener("visibilitychange", alCambiarVisibilidad);
  }, [uid]);

  const verificar = async () => {
    const ok = await verificarHuella(uid);
    if (ok) {
      marcarSesionOk(uid);
      setBloqueado(false);
    }
    return ok;
  };

  const bloquearAhora = () => {
    limpiarSesionOk(uid);
    setPerfilDesplegado(false);
    setMasAbierto(false);
    setBloqueado(true);
  };

  const handleLogout = async () => {
    try {
      if (uid) limpiarSesionOk(uid);
      await signOut(auth);
      // Solo se borran los datos de sesión; la huella registrada en este dispositivo se conserva
      localStorage.removeItem("userName");
      localStorage.removeItem("userRole");
      navigate("/login");
    } catch (error) {
      console.error("Error al cerrar sesión:", error);
    }
  };

  const irA = (id) => {
    if (id !== activeView) setHistorial(h => [...h.slice(-9), activeView]);
    setActiveView(id);
    setMasAbierto(false);
    setPerfilDesplegado(false);
  };

  // Otras pantallas (ej. Vender al leer un código nuevo) pueden pedir abrir una sección
  useEffect(() => {
    const alPedir = (e) => { if (permitidos.some(i => i.id === e.detail)) irA(e.detail); };
    window.addEventListener("lpm-ir", alPedir);
    return () => window.removeEventListener("lpm-ir", alPedir);
  });

  const volver = () => {
    setHistorial(h => {
      const previa = h[h.length - 1];
      if (previa) setActiveView(previa);
      return h.slice(0, -1);
    });
  };

  const toggleCategoria = (categoria) =>
    setCategoriasAbiertas(prev => ({ ...prev, [categoria]: !prev[categoria] }));

  const permitidos = MENU.filter(item => item.roles.includes(role));
  const vistaActual = MENU.find(item => item.id === activeView)?.component;
  const agrupados = permitidos.reduce((acc, item) => {
    (acc[item.category] = acc[item.category] || []).push(item);
    return acc;
  }, {});

  // Barra inferior (celular): dos a la izquierda, botón Vender al centro, uno a la derecha y "Más"
  const hay = (id) => permitidos.find(i => i.id === id);
  const izquierda = PREF_IZQUIERDA.filter(hay).slice(0, 2).map(hay);
  const usados = new Set(izquierda.map(i => i.id));
  const derecha = PREF_DERECHA.filter(id => hay(id) && !usados.has(id)).slice(0, 1).map(hay);
  [...izquierda, ...derecha].forEach(i => usados.add(i.id));
  const enMas = permitidos.filter(i => i.id !== 'venta' && !usados.has(i.id));
  const hayVender = Boolean(hay('venta'));
  const conHuella = huellaActiva(uid);

  const itemNav = (item) => (
    <button key={item.id} className={`bn-item ${activeView === item.id ? 'activo' : ''}`} onClick={() => irA(item.id)}>
      {item.icon}
      <span>{item.label}</span>
    </button>
  );

  if (cargando) {
    return <PantallaCarga />;
  }

  return (
    <div className="dashboard-container">
      <ConfirmHost />
      <BannerConexion />
      <Toaster position="top-center" toastOptions={{ style: { background: '#0A0E17', color: '#F0F4F8', border: '1px solid #00E5FF' } }} />

      {bloqueado && <BloqueoHuella nombre={userName} onVerificar={verificar} onSalir={handleLogout} />}

      {/* ============ MENÚ LATERAL (computadora) ============ */}
      <aside className="sidebar" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="sidebar-header" style={{ padding: '20px 15px', textAlign: 'center' }}>
          <img src={logo} alt="Licorería La Previa Muñoz" style={{ width: '100%', maxWidth: 170 }} />
        </div>

        <div style={{ position: 'relative', margin: '0 15px 20px 15px' }}>
          <div
            onClick={() => setPerfilDesplegado(!perfilDesplegado)}
            style={{ background: perfilDesplegado ? 'rgba(0, 229, 255, 0.1)' : 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', border: '1px solid var(--border-glass)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
              {fotoPerfil
                ? <img src={fotoPerfil} alt="Perfil" style={{ width: 42, height: 42, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)' }} />
                : <span style={{ width: 42, height: 42, borderRadius: '50%', border: '2px solid var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dim)' }}><FiUser /></span>}
              <div style={{ overflow: 'hidden' }}>
                <strong style={{ color: '#fff', display: 'block', fontSize: '0.95rem', whiteSpace: 'nowrap' }}>{userName}</strong>
                <span style={{ color: 'var(--primary)', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 'bold' }}>{role}</span>
              </div>
            </div>
            <span style={{ color: 'var(--text-dim)' }}>{perfilDesplegado ? <FiChevronDown /> : <FiChevronRight />}</span>
          </div>

          {perfilDesplegado && (
            <div style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, width: '100%', background: '#0A0E17', borderRadius: 10, border: '1px solid var(--border-glass)', boxShadow: '0 10px 25px rgba(0,0,0,0.8)', zIndex: 50, overflow: 'hidden' }}>
              {conHuella && (
                <div onClick={bloquearAhora} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 15px', color: 'var(--text-main)', cursor: 'pointer', fontSize: '0.9rem', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <FiLock style={{ fontSize: '1.2rem', color: 'var(--primary)' }} /> Bloquear
                </div>
              )}
              <div onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 15px', color: '#ff4b4b', cursor: 'pointer', fontSize: '0.9rem' }}>
                <FiLogOut style={{ fontSize: '1.2rem' }} /> Cerrar sesión
              </div>
            </div>
          )}
        </div>

        <nav className="sidebar-nav" style={{ padding: '0 15px', flex: 1, overflowY: 'auto' }}>
          {Object.entries(agrupados).map(([category, items]) => (
            <div key={category} style={{ marginBottom: 15 }}>
              <button
                onClick={() => toggleCategoria(category)}
                style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'transparent', border: 'none', color: 'var(--text-dim)', padding: '10px 5px', cursor: 'pointer', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: 600 }}
              >
                {category}
                <span>{categoriasAbiertas[category] ? <FiChevronDown /> : <FiChevronRight />}</span>
              </button>

              {categoriasAbiertas[category] && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => irA(item.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '12px 15px',
                        background: activeView === item.id ? 'rgba(0, 229, 255, 0.08)' : 'transparent',
                        color: activeView === item.id ? 'var(--primary)' : 'var(--text-main)',
                        border: 'none', borderRadius: 10, cursor: 'pointer', fontSize: '0.9rem', textAlign: 'left',
                        fontWeight: activeView === item.id ? 600 : 400,
                        borderLeft: activeView === item.id ? '4px solid var(--primary)' : '4px solid transparent'
                      }}
                    >
                      <span style={{ fontSize: '1.3rem', display: 'flex' }}>{item.icon}</span>
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
      </aside>

      {/* ============ CONTENIDO ============ */}
      <DeslizarRefrescar className="main-content con-nav" style={{ background: 'var(--bg-dark)', minHeight: '100vh', padding: '20px' }}>
        {/* Barra superior (celular): atrás, logo y cuenta */}
        <header className="tb">
          {historial.length > 0 && (
            <button className="tb-atras" onClick={volver} aria-label="Volver"><FiArrowLeft size={22} /></button>
          )}
          <div className="tb-marca">
            <img src={iconoMarca} alt="" />
            <span>{MENU.find(m => m.id === activeView)?.label ? <b>{MENU.find(m => m.id === activeView).label}</b> : <><b>LA PREVIA</b> <em>MUÑOZ</em></>}</span>
          </div>
          <button className="tb-cuenta" onClick={() => setMasAbierto(true)} aria-label="Cuenta y más opciones">
            {fotoPerfil ? <img src={fotoPerfil} alt="" /> : <FiUser size={18} />}
          </button>
        </header>

        {vistaActual ? <Suspense fallback={<PantallaCarga enLinea />}>{vistaActual}</Suspense> : <div style={{ color: 'var(--text-dim)', textAlign: 'center', padding: '4rem', fontSize: '1.1rem' }}>No tienes módulos disponibles para tu rol</div>}
      </DeslizarRefrescar>

      {/* ============ BARRA INFERIOR (celular) con botón central Vender ============ */}
      <nav className="bn" aria-label="Navegación principal">
        {[0, 1].map(i => izquierda[i] ? itemNav(izquierda[i]) : <span key={`vi${i}`} />)}

        <div className="bn-centro">
          {hayVender && (
            <button className={`bn-fab ${activeView === 'venta' ? 'activo' : ''}`} onClick={() => irA('venta')} aria-label="Vender">
              <FiShoppingCart size={30} />
            </button>
          )}
          <span className={`bn-fab-texto ${activeView === 'venta' ? 'activo' : ''}`}>Vender</span>
        </div>

        {derecha[0] ? itemNav(derecha[0]) : <span />}
        <button className={`bn-item ${masAbierto ? 'activo' : ''}`} onClick={() => setMasAbierto(true)}>
          <FiMoreHorizontal />
          <span>Más</span>
        </button>
      </nav>

      {masAbierto && (
        <div className="bn-sheet-fondo" onClick={() => setMasAbierto(false)}>
          <div className="bn-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Más opciones">
            <div className="bn-sheet-cabecera">
              <div>
                <strong>{userName}</strong>
                <span>{role}</span>
              </div>
              <button onClick={() => setMasAbierto(false)} aria-label="Cerrar"><FiX size={22} /></button>
            </div>

            <div className="bn-sheet-lista">
              {enMas.map(item => (
                <button key={item.id} onClick={() => irA(item.id)}>
                  {item.icon} {item.label}
                </button>
              ))}
              {conHuella && <button onClick={bloquearAhora}><FiLock /> Bloquear ahora</button>}
              <button className="peligro" onClick={handleLogout}><FiLogOut /> Cerrar sesión</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MenuPrincipal;
