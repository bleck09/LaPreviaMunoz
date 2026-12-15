import React, { useState, useEffect } from "react";
import { auth, db } from "../../../firebase";
import { doc, getDoc, updateDoc, collection, getDocs, getCountFromServer } from "firebase/firestore";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import toast from "react-hot-toast";
import { FiUser, FiLock, FiCamera, FiDatabase, FiDownload } from "react-icons/fi";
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

  const [puedeInstalar, setPuedeInstalar] = useState(!!window.__instalarPwa);
  const instalada = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  useEffect(() => {
    const alCambiar = () => setPuedeInstalar(!!window.__instalarPwa);
    window.addEventListener("pwa-lista", alCambiar);
    return () => window.removeEventListener("pwa-lista", alCambiar);
  }, []);
  const instalarApp = async () => {
    const evento = window.__instalarPwa;
    if (!evento) return;
    evento.prompt();
    await evento.userChoice;
    window.__instalarPwa = null;
    setPuedeInstalar(false);
  };

  const [uso, setUso] = useState(null);
  const [midiendo, setMidiendo] = useState(false);
  const esGestor = perfil && ["ti", "administrador"].includes(perfil.rol);

  // Estimación del espacio usado en Firestore (plan gratis: 1 GiB). Solo lee al pulsar el botón.
  const medirUso = async () => {
    setMidiendo(true);
    try {
      const inv = await getDocs(collection(db, "inventario"));
      let bytesFotos = 0, conFoto = 0;
      inv.forEach(d => { const f = d.data().fotoUrl; if (f) { bytesFotos += f.length; conFoto++; } });
      const ventas = (await getCountFromServer(collection(db, "ventas"))).data().count;
      const bytes = bytesFotos + inv.size * 1200 + ventas * 900;
      setUso({ productos: inv.size, conFoto, ventas, bytesFotos, bytes });
    } catch {
      toast.error("No se pudo calcular el uso.");
    } finally {
      setMidiendo(false);
    }
  };
  const mb = (b) => (b / 1048576).toFixed(b < 10485760 ? 2 : 1);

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
    <div className="cfg pagina pagina--angosta">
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
              <button className="btn btn--fantasma" onClick={desactivarHuella}>Desactivar</button>
            </div>
          ) : (
            <button className="btn btn--primario" onClick={activarHuella} disabled={trabajando}>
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

      {!instalada && (
        <section className="cfg-bloque">
          <h3><FiDownload /> Instalar la app</h3>
          {puedeInstalar ? (
            <>
              <p className="cfg-ayuda">Agrégala a tu pantalla de inicio: abre como una app, sin barra del navegador.</p>
              <button className="btn btn--primario" onClick={instalarApp}><FiDownload /> Instalar ahora</button>
            </>
          ) : esIOS ? (
            <p className="cfg-ayuda">En iPhone: toca <strong>Compartir</strong> (el cuadro con flecha) y luego <strong>Agregar a pantalla de inicio</strong>.</p>
          ) : (
            <p className="cfg-ayuda">Abre el menú ⋮ del navegador y elige <strong>Instalar app</strong> o <strong>Agregar a pantalla de inicio</strong>. Debe estar abierta en la dirección https de la app, no dentro de otra aplicación.</p>
          )}
        </section>
      )}

      {esGestor && (
        <section className="cfg-bloque">
          <h3><FiDatabase /> Uso de datos y fotos</h3>
          <p className="cfg-ayuda">
            Este proyecto está en el plan gratuito (Spark) y no tiene tarjeta: <strong>nunca se cobra ni se recarga nada</strong>.
            Si algún día se llenara el límite gratis (1 GB guardado, 50 000 lecturas y 20 000 escrituras por día),
            Firebase solo detiene las operaciones hasta el día siguiente o hasta que se libere espacio.
          </p>
          {uso ? (
            <>
              <div className="uso-barra" aria-label="Espacio usado"><div style={{ width: `${Math.max(1, Math.min(100, (uso.bytes / 1073741824) * 100))}%` }} /></div>
              <p className="cfg-ayuda">
                <strong>{mb(uso.bytes)} MB</strong> de 1024 MB (aprox. {((uso.bytes / 1073741824) * 100).toFixed(2)}%).<br />
                {uso.productos} productos ({uso.conFoto} con foto, {mb(uso.bytesFotos)} MB en fotos) · {uso.ventas} ventas guardadas.<br />
                Con fotos de ~30 KB caben unos {Math.floor((1073741824 * 0.8) / 30000).toLocaleString("es")} productos más.
              </p>
            </>
          ) : null}
          <button className="btn btn--fantasma" onClick={medirUso} disabled={midiendo}>
            {midiendo ? "Calculando…" : uso ? "Volver a calcular" : "Calcular uso ahora"}
          </button>
          <p className="cfg-ayuda" style={{ marginTop: 12 }}>Cifras exactas del día: consola de Firebase → Firestore → pestaña «Uso».</p>
        </section>
      )}

      <section className="cfg-bloque">
        <h3><FiLock /> Cambiar contraseña</h3>
        <form onSubmit={cambiarClave} className="cfg-form">
          <input className="input" type="password" placeholder="Contraseña actual" autoComplete="current-password" value={claves.actual}
            onChange={(e) => setClaves({ ...claves, actual: e.target.value })} required />
          <input className="input" type="password" placeholder="Nueva contraseña (mínimo 6)" autoComplete="new-password" value={claves.nueva}
            onChange={(e) => setClaves({ ...claves, nueva: e.target.value })} required />
          <input className="input" type="password" placeholder="Repite la nueva contraseña" autoComplete="new-password" value={claves.repetir}
            onChange={(e) => setClaves({ ...claves, repetir: e.target.value })} required />
          <button type="submit" className="btn btn--primario" disabled={trabajando}>Guardar contraseña</button>
        </form>
      </section>
    </div>
  );
};

export default Configuracion;
