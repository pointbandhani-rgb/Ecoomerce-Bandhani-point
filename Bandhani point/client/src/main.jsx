import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { ShopProvider } from "./shop";
import Storefront from "./Storefront";
import "./style.css";
import "react-toastify/dist/ReactToastify.css";

// Mount the React application in the root element.
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <ShopProvider>
        <Storefront />
      </ShopProvider>
    </BrowserRouter>
  </React.StrictMode>
);
