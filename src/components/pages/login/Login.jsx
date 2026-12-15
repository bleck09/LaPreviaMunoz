import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { auth, db } from "../../../firebase"; 
import { signInWithEmailAndPassword, onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import toast, { Toaster } from "react-hot-toast";

// Iconos
import { FiEye, FiEyeOff, FiMail, FiLock, FiLogIn, FiArrowLeft } from "react-icons/fi";
import { MdFingerprint } from "react-icons/md";
import { huellaActiva, verificarHuella, marcarSesionOk } from "../../utils/biometria";
import logo from "../../../assets/logo.svg";
import "./Login.css";

const Login = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [sesionGuardada, setSesionGuardada] = useState(null); // { uid, nombre, conHuella }
  const [verificando, setVerificando] = useState(false);

  // Si este celular ya tiene una sesión abierta, se ofrece entrar con un toque (con huella si está activada)
  useEffect(() => {
    const cancelar = onAuthStateChanged(auth, async (user) => {
      if (!user) return setSesionGuardada(null);
      let nombre = localStorage.getItem("userName") || "";
      try {
        const snap = await getDoc(doc(db, "usuario", user.uid));
        if (snap.exists() && snap.data().estadoActivo === false) return setSesionGuardada(null);
        if (snap.exists() && snap.data().nombre) nombre = snap.data().nombre;
      } catch { /* sin conexión: se usa el nombre guardado */ }
      setSesionGuardada({ uid: user.uid, nombre, conHuella: huellaActiva(user.uid) });
    });
    return () => cancelar();
  }, []);

  const entrarConHuella = async () => {
    if (!sesionGuardada || verificando) return;
    setVerificando(true);
    const ok = sesionGuardada.conHuella ? await verificarHuella(sesionGuardada.uid) : true;
    setVerificando(false);
    if (!ok) {
      toast.error("No se pudo verificar la huella.", { style: { background: "#0A0E17", color: "#F0F4F8", border: "1px solid #ff4b4b" } });
      return;
    }
    marcarSesionOk(sesionGuardada.uid);
    navigate("/menuPrincipal");
  };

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
      marcarSesionOk(user.uid);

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
            {sesionGuardada && (
              <div className="login-rapido">
                <button type="button" className="login-rapido-boton" onClick={entrarConHuella} disabled={verificando}>
                  <MdFingerprint size={30} />
                  <span>
                    <strong>{sesionGuardada.conHuella ? "Entrar con huella" : "Continuar"}</strong>
                    <small>{sesionGuardada.nombre ? `como ${sesionGuardada.nombre}` : "con la sesión guardada"}</small>
                  </span>
                </button>
                <div className="login-o"><span>o con tu correo</span></div>
              </div>
            )}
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