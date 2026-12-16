import PantallaCarga from "../../utils/PantallaCarga";
import { confirmar } from "../../utils/Confirmar";
import React, { useState, useEffect } from "react";
import { auth, db, crearCuentaAuth } from "../../../firebase";
import { collection, getDocs, setDoc, updateDoc, doc, Timestamp } from "firebase/firestore";
import { sendPasswordResetEmail } from "firebase/auth";
import toast from "react-hot-toast";
import { FiUserPlus, FiMail, FiPower } from "react-icons/fi";
import "./GestionUsuarios.css";

const ROLES = [
  { id: "ti", etiqueta: "TI (soporte, ve todo)" },
  { id: "administrador", etiqueta: "Administrador (dueña)" },
  { id: "vendedor", etiqueta: "Vendedor (solo vende)" }
];

const FORM_VACIO = { nombre: "", email: "", password: "", rol: "vendedor" };

const GestionUsuarios = () => {
  const [usuarios, setUsuarios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(FORM_VACIO);
  const [creando, setCreando] = useState(false);
  const [mostrarForm, setMostrarForm] = useState(false);

  const cargar = async () => {
    try {
      const snap = await getDocs(collection(db, "usuario"));
      const lista = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
      setUsuarios(lista);
    } catch {
      toast.error("No se pudo cargar la lista de usuarios.");
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const crearUsuario = async (e) => {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (form.password.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    setCreando(true);
    try {
      const uid = await crearCuentaAuth(email, form.password);
      await setDoc(doc(db, "usuario", uid), {
        nombre: form.nombre.trim(),
        email,
        rol: form.rol,
        estadoActivo: true,
        creado: Timestamp.now()
      });
      toast.success(`Usuario ${form.nombre.trim()} creado.`);
      setForm(FORM_VACIO);
      setMostrarForm(false);
      cargar();
    } catch (error) {
      if (error.code === "auth/email-already-in-use") toast.error("Ese correo ya tiene una cuenta.");
      else if (error.code === "auth/invalid-email") toast.error("El correo no es válido.");
      else if (error.code === "auth/weak-password") toast.error("La contraseña es muy débil.");
      else if (error.code === "permission-denied") toast.error("Sin permiso: revisa las reglas de Firestore.");
      else toast.error("No se pudo crear el usuario.");
      console.error(error);
    } finally {
      setCreando(false);
    }
  };

  const cambiarRol = async (usuario, rol) => {
    if (usuario.id === auth.currentUser?.uid) {
      toast.error("No puedes cambiar tu propio rol.");
      return;
    }
    try {
      await updateDoc(doc(db, "usuario", usuario.id), { rol });
      toast.success("Rol actualizado.");
      cargar();
    } catch {
      toast.error("No se pudo cambiar el rol.");
    }
  };

  const alternarActivo = async (usuario) => {
    if (usuario.id === auth.currentUser?.uid) {
      toast.error("No puedes desactivarte a ti mismo.");
      return;
    }
    const activar = usuario.estadoActivo === false;
    if (!(await confirmar(activar ? { titulo: "¿Reactivar usuario?", mensaje: `${usuario.nombre} podrá volver a entrar al sistema.`, textoOk: "Sí, reactivar" } : { titulo: "¿Desactivar usuario?", mensaje: `${usuario.nombre} no podrá usar el sistema hasta que lo reactives.`, textoOk: "Sí, desactivar", peligro: true }))) return;
    try {
      await updateDoc(doc(db, "usuario", usuario.id), { estadoActivo: activar });
      toast.success(activar ? "Usuario reactivado." : "Usuario desactivado.");
      cargar();
    } catch {
      toast.error("No se pudo cambiar el estado.");
    }
  };

  const enviarRestablecer = async (usuario) => {
    try {
      await sendPasswordResetEmail(auth, usuario.email);
      toast.success(`Correo enviado a ${usuario.email}`);
    } catch {
      toast.error("No se pudo enviar el correo.");
    }
  };

  return (
    <div className="usuarios-container">
      <div className="usuarios-header">
        <div>
          <h2>Usuarios</h2>
          <p>Quién puede entrar al sistema y qué puede hacer.</p>
        </div>
        <button className="btn-cyan-glow" onClick={() => setMostrarForm(!mostrarForm)}>
          <FiUserPlus size={18} /> {mostrarForm ? "Cerrar" : "Nuevo usuario"}
        </button>
      </div>

      {mostrarForm && (
        <form className="usuarios-form" onSubmit={crearUsuario}>
          <div className="input-group">
            <label>Nombre</label>
            <input name="nombre" value={form.nombre} onChange={handleChange} placeholder="Ej. María Muñoz" required />
          </div>
          <div className="input-group">
            <label>Correo (será su usuario para entrar)</label>
            <input type="email" name="email" value={form.email} onChange={handleChange} placeholder="nombre@lapreviamunoz.com" required />
          </div>
          <div className="input-group">
            <label>Contraseña (mínimo 6 caracteres)</label>
            <input type="text" name="password" value={form.password} onChange={handleChange} placeholder="Contraseña inicial" required />
          </div>
          <div className="input-group">
            <label>Rol</label>
            <select name="rol" value={form.rol} onChange={handleChange}>
              {ROLES.map(r => <option key={r.id} value={r.id}>{r.etiqueta}</option>)}
            </select>
          </div>
          <button type="submit" className="btn-cyan-glow" disabled={creando}>
            {creando ? "Creando..." : "Crear usuario"}
          </button>
        </form>
      )}

      <div className="usuarios-lista">
        {cargando ? (
          <PantallaCarga enLinea />
        ) : usuarios.length === 0 ? (
          <p className="usuarios-vacio">No hay usuarios.</p>
        ) : (
          usuarios.map(u => {
            const inactivo = u.estadoActivo === false;
            const esYo = u.id === auth.currentUser?.uid;
            return (
              <div key={u.id} className={`usuario-card ${inactivo ? "inactivo" : ""}`}>
                <div className="usuario-datos">
                  <strong>{u.nombre || "(sin nombre)"}{esYo && " (tú)"}</strong>
                  <span>{u.email}</span>
                  {inactivo && <span className="usuario-baja">Desactivado</span>}
                </div>
                <select value={u.rol || ""} onChange={(e) => cambiarRol(u, e.target.value)} disabled={esYo}>
                  {!ROLES.some(r => r.id === (u.rol || "").toLowerCase()) && <option value={u.rol || ""}>{u.rol || "sin rol"}</option>}
                  {ROLES.map(r => <option key={r.id} value={r.id}>{r.id}</option>)}
                </select>
                <div className="usuario-acciones">
                  <button onClick={() => enviarRestablecer(u)} title="Enviar correo para cambiar contraseña"><FiMail /></button>
                  <button onClick={() => alternarActivo(u)} title={inactivo ? "Reactivar" : "Desactivar"} disabled={esYo}><FiPower /></button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default GestionUsuarios;
