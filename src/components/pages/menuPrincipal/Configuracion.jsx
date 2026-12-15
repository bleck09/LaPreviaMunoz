import React, { useState, useEffect } from "react";
import { auth, db } from "../../../firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import toast from "react-hot-toast";
import { FiUser, FiLock, FiCamera } from "react-icons/fi";
import { MdFingerprint } from "react-icons/md";
import { comprimirImagen } from "../../utils/imagenes";
import { biometriaDisponible, huellaActiva, registrarHuella, quitarHuella, marcarSesionOk } from "../../utils/biometria";
import "./Configuracion.css";

const Configuracion = () => {
  const usuario = auth.currentUser;
  const [perfil, setPerfil] = useState(null);
  const [soportaHuella, setSoportaHuella] = useState(false);
  const [conHuella, setConHuella] = useState(() => huellaActiva(usuario?.uid));
  const [trabajando, setTrabajando] = useState(false);
  const [claves, setClaves] = useState({ actual: "", nueva: "", repetir: "" });

  useEffect(() => {
    biometriaDisponible().then(setSoportaHuella);
    if (usuario) {
      getDoc(doc(db, "usuario", usuario.uid)).then(s => s.exists() && setPerfil(s.data())).catch(() => {});
    }
  }, [usuario]);

  const activarHuella = async () => {
    setTrabajando(true);
    try {
      await registrarHuella({ uid: usuario.uid, email: usuario.email, nombre: perfil?.nombre });
      marcarSesionOk(usuario.uid);
      setConHuella(true);
      toast.success("Huella activada. Se pedirá al abrir la app.");
    } catch (error) {
      if (error?.name !== "NotAllowedError") toast.error("No se pudo activar la huella en este dispositivo.");
    } finally {
      setTrabajando(false);
    }
  };

  const desactivarHuella = () => {
    quitarHuella(usuario.uid);
    setConHuella(false);
    toast.success("Huella desactivada en este dispositivo.");
  };

  const cambiarClave = async (e) => {
    e.preventDefault();
    if (claves.nueva.length < 6) return toast.error("La nueva contraseña debe tener al menos 6 caracteres.");
    if (claves.nueva !== claves.repetir) return toast.error("Las contraseñas nuevas no coinciden.");
    setTrabajando(true);
    try {
      const credencial = EmailAuthProvider.credential(usuario.email, claves.actual);
      await reauthenticateWithCredential(usuario, credencial);
      await updatePassword(usuario, claves.nueva);
      setClaves({ actual: "", nueva: "", repetir: "" });
      toast.success("Contraseña cambiada.");
    } catch (error) {
      if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password") toast.error("La contraseña actual no es correcta.");
      else toast.error("No se pudo cambiar la contraseña.");
    } finally {
      setTrabajando(false);
    }
  };

  const cambiarFoto = async (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    setTrabajando(true);
    try {
      const fotoUrl = await comprimirImagen(archivo, 200, 0.75);
      await updateDoc(doc(db, "usuario", usuario.uid), { fotoUrl });
      setPerfil({ ...perfil, fotoUrl });
      toast.success("Foto actualizada. Se verá al volver a entrar.");
    } catch {
      toast.error("No se pudo guardar la foto.");
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <div className="cfg">
      <h2>Configuración</h2>

      <section className="cfg-bloque">
        <h3><FiUser /> Mi cuenta</h3>
        <div className="cfg-cuenta">
          <label className="cfg-foto" aria-label="Cambiar foto">
            {perfil?.fotoUrl ? <img src={perfil.fotoUrl} alt="" /> : <FiUser size={30} />}
            <span><FiCamera /></span>
            <input type="file" accept="image/*" onChange={cambiarFoto} disabled={trabajando} hidden />
          </label>
          <div>
            <strong>{perfil?.nombre || "—"}</strong>
            <span>{usuario?.email}</span>
            <span className="cfg-rol">{perfil?.rol}</span>
          </div>
        </div>
      </section>

      <section className="cfg-bloque">
        <h3><MdFingerprint /> Entrar con huella</h3>
        <p className="cfg-ayuda">
          Inicia sesión una sola vez en este celular. Después, al abrir la app o tras unos minutos sin usarla,
          basta con tu huella para seguir vendiendo, sin escribir correo ni contraseña.
        </p>
        {soportaHuella ? (
          conHuella ? (
            <div className="cfg-fila">
              <span className="cfg-activa">✓ Activada en este dispositivo</span>
              <button className="cfg-boton cfg-boton-claro" onClick={desactivarHuella}>Desactivar</button>
            </div>
          ) : (
            <button className="cfg-boton" onClick={activarHuella} disabled={trabajando}>
              <MdFingerprint size={22} /> Activar huella
            </button>
          )
        ) : (
          <p className="cfg-aviso">
            No disponible aquí. Necesita abrir la app desde la dirección segura (HTTPS) en un celular con huella,
            rostro o bloqueo de pantalla.
          </p>
        )}
      </section>

      <section className="cfg-bloque">
        <h3><FiLock /> Cambiar contraseña</h3>
        <form onSubmit={cambiarClave} className="cfg-form">
          <input type="password" placeholder="Contraseña actual" autoComplete="current-password" value={claves.actual}
            onChange={(e) => setClaves({ ...claves, actual: e.target.value })} required />
          <input type="password" placeholder="Nueva contraseña (mínimo 6)" autoComplete="new-password" value={claves.nueva}
            onChange={(e) => setClaves({ ...claves, nueva: e.target.value })} required />
          <input type="password" placeholder="Repite la nueva contraseña" autoComplete="new-password" value={claves.repetir}
            onChange={(e) => setClaves({ ...claves, repetir: e.target.value })} required />
          <button type="submit" className="cfg-boton" disabled={trabajando}>Guardar contraseña</button>
        </form>
      </section>
    </div>
  );
};

export default Configuracion;
