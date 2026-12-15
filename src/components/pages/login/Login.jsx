import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { auth, db } from "../../../firebase"; 
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import toast, { Toaster } from "react-hot-toast";

// Iconos
import { FiEye, FiEyeOff, FiMail, FiLock, FiLogIn, FiArrowLeft } from "react-icons/fi";
import logo from "../../../assets/logo.svg";
import "./Login.css";

const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // En celular el teclado cubre la parte baja: al enfocar un campo se centra en pantalla
  const alEnfocar = (e) => {
    const campo = e.target;
    setTimeout(() => campo.scrollIntoView({ block: "center", behavior: "smooth" }), 300);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    const email = e.target.email.value.trim();
    const password = e.target.password.value.trim();

    try {
      // 1. Autenticar en Firebase Auth
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      let nombreUsuario = "Administrador";
      
      try {
        // 2. Buscar datos del perfil en Firestore (Colección "usuario")
        const userDocRef = doc(db, "usuario", user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const data = userDocSnap.data();
          if (data.nombre) {
            nombreUsuario = data.nombre;
            localStorage.setItem("userName", data.nombre); 
          }
          if (data.rol) {
            localStorage.setItem("userRole", data.rol); 
          }
        }
      } catch (firestoreError) {
        console.error("Error al obtener perfil de Firestore:", firestoreError);
      }

      // 3. Mostrar notificación de éxito estilo Neón Cian
      toast.success(`¡Bienvenido, ${nombreUsuario}! 🥃`, {
        duration: 3000,
        style: { background: "#0A0E17", color: "#F0F4F8", border: "1px solid #00E5FF" },
        iconTheme: { primary: "#00E5FF", secondary: "#0A0E17" },
      });

      // 4. Redirigir al Menú Principal después de 2 segundos
      setTimeout(() => {
        navigate("/menuPrincipal"); 
      }, 2000);

    } catch (error) {
      if (error.code === "auth/invalid-credential" || error.code === "auth/user-not-found" || error.code === "auth/wrong-password") {
        toast.error("Credenciales incorrectas. Revisa tu correo o contraseña.", {
          style: { background: "#0A0E17", color: "#F0F4F8", border: "1px solid #ff4b4b" },
          iconTheme: { primary: "#ff4b4b", secondary: "#0A0E17" }
        });
      } else if (error.code === "auth/network-request-failed") {
        toast.error("Sin conexión. Verifica tu internet.", {
          style: { background: "#0A0E17", color: "#F0F4F8", border: "1px solid #ff4b4b" }
        });
      } else {
        toast.error("Ocurrió un error inesperado.", {
          style: { background: "#0A0E17", color: "#F0F4F8", border: "1px solid #ff4b4b" }
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page-container">
      <Toaster position="top-center" reverseOrder={false} />

      {/* Formas geométricas flotantes del fondo */}
      <div className="bg-shape shape-circle-1"></div>
      <div className="bg-shape shape-circle-2"></div>
      <div className="bg-shape shape-pill-1"></div>
      <div className="bg-shape shape-pill-2"></div>

      <div className="login-content-wrapper">
        
        {/* Lado Izquierdo: Bienvenida */}
        <div className="login-left-side">
          <div className="login-logo">
            <img src={logo} alt="Licorería La Previa Muñoz" style={{ width: "100%", maxWidth: 220 }} />
          </div>
          <h1 className="welcome-title">Bienvenido!</h1>
          <div className="title-divider"></div>
          <p className="welcome-text">
            Ingresa a la plataforma administrativa de La Previa Muñoz.
            Gestiona el inventario, registra las ventas y mira cómo va tu negocio.
          </p>
        </div>

        {/* Lado Derecho: Tarjeta Formulario Glassmorphism */}
        <div className="login-right-side">
          <div className="glass-card">
            <h2 className="glass-card-title">Iniciar Sesión</h2>
            
            <form onSubmit={handleSubmit} className="login-form">
              
              {/* Input: Correo */}
              <div className="input-group">
                <label htmlFor="email">Correo Electrónico</label>
                <div className="input-wrapper">
                  <FiMail className="input-icon" />
                  <input 
                    id="email"
                    type="email" 
                    name="email"
                    placeholder="tucorreo@ejemplo.com"
                    autoComplete="username"
                    inputMode="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onFocus={alEnfocar}
                    required
                    disabled={loading}
                    className="modern-input"
                  />
                </div>
              </div>

              {/* Input: Contraseña */}
              <div className="input-group">
                <label htmlFor="password">Contraseña</label>
                <div className="input-wrapper">
                  <FiLock className="input-icon" />
                  <input 
                    id="password"
                    type={showPassword ? "text" : "password"} 
                    name="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                    onFocus={alEnfocar}
                    required
                    disabled={loading}
                    className="modern-input"
                  />
                  <button
                    type="button" 
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={loading}
                    className="toggle-password-btn"
                  >
                    {showPassword ? <FiEyeOff /> : <FiEye />}
                  </button>
                </div>
              </div>

              {/* Botón de Submit */}
              <button 
                type="submit" 
                disabled={loading}
                className="btn-cyan-glow submit-btn"
              >
                {loading ? (
                  <span className="loading-state">
                    <span className="spinner"></span> Verificando...
                  </span>
                ) : (
                  <>
                    <FiLogIn size={18} /> Ingresar
                  </>
                )}
              </button>
            </form>

            <Link to="/" className="login-volver"><FiArrowLeft /> Volver al inicio</Link>

          </div>
        </div>

      </div>
    </div>
  );
};

export default Login;