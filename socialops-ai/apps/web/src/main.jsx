import ClientReview from "./ClientReview.jsx";
import { apiRequest } from "./App.jsx";
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";

const root = createRoot(document.getElementById("root"));
root.render(<React.StrictMode>{window.location.hash.startsWith("#review=") ? <ClientReview api={apiRequest} token={window.location.hash.slice(8)} /> : <App />}</React.StrictMode>);
