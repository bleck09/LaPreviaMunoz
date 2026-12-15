// Desbloqueo con huella / rostro / PIN del celular mediante WebAuthn.
// La sesión de Firebase ya queda abierta en el dispositivo; esto agrega un candado rápido encima:
// la app pide la huella al abrirse o tras unos minutos en segundo plano.
// La verificación la hace el sistema del celular. No sustituye a las reglas de Firestore.

const clave = (uid) => `huella_${uid}`;
const claveSesion = (uid) => `sesion_ok_${uid}`;

const aBase64Url = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deBase64Url = (texto) => {
  const b = atob(texto.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const reto = () => crypto.getRandomValues(new Uint8Array(32));

// Necesita HTTPS (o localhost) y un celular con huella, rostro o bloqueo de pantalla
export const biometriaDisponible = async () => {
  try {
    return Boolean(window.isSecureContext && window.PublicKeyCredential &&
      await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
};

export const huellaActiva = (uid) => Boolean(uid && localStorage.getItem(clave(uid)));

export const registrarHuella = async ({ uid, email, nombre }) => {
  const credencial = await navigator.credentials.create({
    publicKey: {
      challenge: reto(),
      rp: { name: "La Previa Muñoz" },
      user: { id: new TextEncoder().encode(uid), name: email || uid, displayName: nombre || email || "Usuario" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      attestation: "none",
      timeout: 60000
    }
  });
  localStorage.setItem(clave(uid), aBase64Url(credencial.rawId));
};

// true si el usuario se identificó con su huella (o el método del celular)
export const verificarHuella = async (uid) => {
  const id = localStorage.getItem(clave(uid));
  if (!id) return false;
  try {
    await navigator.credentials.get({
      publicKey: {
        challenge: reto(),
        allowCredentials: [{ type: "public-key", id: deBase64Url(id) }],
        userVerification: "required",
        timeout: 60000
      }
    });
    return true;
  } catch {
    return false;
  }
};

export const quitarHuella = (uid) => localStorage.removeItem(clave(uid));

// Marca de "ya me identifiqué en esta sesión": se pierde al cerrar la app, y entonces vuelve a pedir la huella
export const marcarSesionOk = (uid) => sessionStorage.setItem(claveSesion(uid), "1");
export const sesionOk = (uid) => sessionStorage.getItem(claveSesion(uid)) === "1";
export const limpiarSesionOk = (uid) => sessionStorage.removeItem(claveSesion(uid));
