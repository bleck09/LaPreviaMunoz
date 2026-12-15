import React, { lazy, Suspense } from 'react';
import { createHashRouter } from "react-router-dom"; // 👈 cambia aquí
import Error404 from "../components/pages/error404/Error404";
import App from '../components/templates/App';
import Home from '../components/pages/home/Home';
const Login = lazy(() => import('../components/pages/login/Login'));
const MenuPrincipal = lazy(() => import('../components/pages/menuPrincipal/MenuPrincipal'));
import PantallaCarga from '../components/utils/PantallaCarga';

const conCarga = (el) => <Suspense fallback={<PantallaCarga />}>{el}</Suspense>;

const router = createHashRouter([  // 👈 también aquí
  {
    path: "/",
    element: <App />,
    errorElement: <Error404 />,
    children: [
      {
        index: true,
        element: <Home />,
      },
       {
        path: "/menuPrincipal",
        element: conCarga(<MenuPrincipal />),
      },
    ],
  },
  {
    path: "/login",
    element: conCarga(<Login />),
  },
]);

export default router;
