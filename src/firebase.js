import { initializeApp, deleteApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { getStorage } from "firebase/storage";

// Proyecto Firebase de La Previa Muñoz (plan Spark, sin costo)
const firebaseConfig = {
  apiKey: "AIzaSyD8b7HqrZwbkhOwpaBg4Hx1XmtfHjPq0Nw",
  authDomain: "lapreviamunoz.firebaseapp.com",
  projectId: "lapreviamunoz",
  storageBucket: "lapreviamunoz.firebasestorage.app",
  messagingSenderId: "80889210497",
  appId: "1:80889210497:web:d9c93bdc5a4bbfe4ed4f80",
  measurementId: "G-0BLP8B3TVF"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
// Storage no está activado (requiere plan Blaze): subir archivos fallará hasta que se use otra opción.
export const storage = getStorage(app);

// Crea una cuenta de acceso sin cerrar la sesión de quien la crea: usa una app temporal aparte,
// porque createUserWithEmailAndPassword inicia sesión con la cuenta nueva.
export const crearCuentaAuth = async (email, password) => {
  const temporal = initializeApp(firebaseConfig, `temporal-${Date.now()}`);
  try {
    const authTemporal = getAuth(temporal);
    const cred = await createUserWithEmailAndPassword(authTemporal, email, password);
    await signOut(authTemporal);
    return cred.user.uid;
  } finally {
    await deleteApp(temporal);
  }
};
