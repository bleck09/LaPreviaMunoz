import React, { useState, useEffect } from 'react';
import './MenuPrincipal.css';
import { auth, db } from "../../../firebase";
import { signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

import Dashboard from './Dashboard'; 
import Inventario from './Inventario';
import ListaMesa from './ListaMesa';
import Cocina from './Cocina';
import Caja from './Caja';
import GestionUsuarios from './GestionUsuarios';

const MenuPrincipal = () => {
  const [seccionActiva, setSeccionActiva] = useState('dashboard');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    console.log("=== Iniciando escucha de autenticación en MenuPrincipal ===");
    
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        console.log("1. Usuario detectado en Auth con UID real:", user.uid);
        
        try {
          // Buscamos en la colección 'usuario' en singular
          const userDocRef = doc(db, 'usuario', user.uid);
          console.log("2. Buscando documento en Firestore: usuario/" + user.uid);
          
          const userDocSnap = await getDoc(userDocRef);
          
          if (userDocSnap.exists()) {
            const datosFirestore = userDocSnap.data();
            console.log("3. ¡Documento encontrado con éxito! Datos:", datosFirestore);
            
            // Guardamos todo en el estado
            setCurrentUser({ 
              uid: user.uid, 
              email: user.email, 
              ...datosFirestore 
            });
          } else {
            console.warn(`3. [ALERTA] No existe ningún documento en la colección 'usuario' con el ID: ${user.uid}`);
            setCurrentUser({ uid: user.uid, email: user.email, rol: 'invitado', nombre: 'Invitado' });
          }
        } catch (error) {
          console.error("3. [ERROR CRÍTICO] Falló la lectura en Firestore:", error);
          setCurrentUser({ uid: user.uid, email: user.email, rol: 'invitado', nombre: 'Error de Red/Permisos' });
        }
      } else {
        console.log("1. No hay ningún usuario autenticado.");
        setCurrentUser(null);
      }
    });

    return () => unsubscribe();
  }, []);

  const cerrarSesion = () => {
    console.log("Cerrando sesión...");
    signOut(auth);
  };

  const cambiarSeccion = (seccion) => { 
    setSeccionActiva(seccion); 
    setMenuAbierto(false); 
  };

  const renderContent = () => {
    const sections = {
      dashboard: <Dashboard currentUser={currentUser} />,
      inventario: <Inventario currentUser={currentUser} />,
      listamesa: <ListaMesa currentUser={currentUser} />,
      cocina: <Cocina currentUser={currentUser} />,
      caja: <Caja currentUser={currentUser} />,
      gestionUsuarios: <GestionUsuarios currentUser={currentUser} />,
    };
    return sections[seccionActiva] || <Dashboard currentUser={currentUser} />;
  };

  return (
    <div className="dashboard-container">
      {/* Botón de Hamburguesa - Solo visible en móviles */}
      <button className="menu-toggle" onClick={() => setMenuAbierto(!menuAbierto)}>
        {menuAbierto ? '✕' : '☰'}
      </button>

      {/* Sidebar con clase dinámica para abrir/cerrar en móvil */}
      <aside className={`sidebar ${menuAbierto ? 'open' : ''}`}>
        <div className="sidebar-header">
          <h2 className="logo-text">Fuego<span>Sagrado</span></h2>
        </div>
        
        <nav className="sidebar-nav">
          {[
            { id: 'dashboard', label: '📊 Dashboard', roles: ['ti', 'administrador', 'cajero', 'mesero', 'chef'] },
            { id: 'inventario', label: '📦 Inventario', roles: ['ti', 'administrador', 'chef'] },
            { id: 'ventas', label: '🔥 Ventas', roles: ['ti', 'administrador', 'mesero'] },
            { id: 'catalogo', label: '📖 Catálogo', roles: ['ti', 'administrador', 'chef'] },
            { id: 'listamesa', label: '🪑 Gestión de Mesas', roles: ['ti', 'administrador', 'mesero'] },
            { id: 'cocina', label: '👨‍🍳 Cocina', roles: ['ti', 'administrador', 'chef'] },
            { id: 'caja', label: '💰 Caja', roles: ['ti', 'administrador', 'cajero'] },
            { id: 'gestionUsuarios', label: '👥 Usuarios', roles: ['ti'] }, // Solo para TI
          ]
          .filter(item => currentUser && item.roles.includes(currentUser.rol?.toLowerCase()))
          .map((item) => (
            <button
              key={item.id}
              className={seccionActiva === item.id ? 'active' : ''}
              onClick={() => cambiarSeccion(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        
        <div className="sidebar-footer">
          <div className="user-info">
            <span style={{ textTransform: 'capitalize', fontWeight: 'bold' }}>
              {currentUser?.nombre ? `👋 ¡Hola, ${currentUser.nombre}!` : currentUser?.email || 'Cargando...'}
            </span>
            <small>Rol: <strong style={{ color: '#ff6b00', textTransform: 'uppercase' }}>{currentUser?.rol || 'Ninguno'}</strong></small>
          </div>
          <button onClick={cerrarSesion} className="btn-logout">Cerrar Sesión</button>
        </div>
      </aside>

      {/* Overlay para cerrar el menú en móviles */}
      {menuAbierto && <div className="sidebar-overlay" onClick={() => setMenuAbierto(false)}></div>}

      <main className="main-content">
        {renderContent()}
      </main>
    </div>
  );
};

export default MenuPrincipal;