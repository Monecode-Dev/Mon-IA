import { Component, type ReactNode } from "react";

/** Si algo de la interfaz falla, muestra un aviso con opción de recargar en vez de una pantalla en blanco. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("Error de interfaz", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="content-view" style={{ textAlign: "center", marginTop: "18vh" }}>
      <h1>Algo salió mal</h1>
      <p className="muted">Mon IA tuvo un problema al mostrar esta pantalla. Tus conversaciones están a salvo.</p>
      <button className="primary" onClick={() => location.reload()}>Recargar</button>
    </div>;
  }
}
