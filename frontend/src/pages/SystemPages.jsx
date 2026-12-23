import { useState } from "react";
import Button from "../components/ui/Button";
import Icon from "../components/ui/Icon";
import { Link, useRouter } from "../router";
import { logout } from "../services/authService";

/**
 * TP5 system pages: 404 (unknown route), 403 (member opening an admin-only URL)
 * and 500 (render-only, used by AppErrorBoundary). They reuse the shared status styles.
 */
function SystemStatus({ code, icon, title, text, children }) {
  return (
    <main className="status">
      <div className="status__box">
        <span className="status__icon" aria-hidden="true"><Icon name={icon} size={22} /></span>
        <p className="status__code">{code}</p>
        <h1>{title}</h1>
        <p>{text}</p>
        {children}
      </div>
    </main>
  );
}

/** Unknown route. App.jsx renders it instead of silently falling back to "/". */
export function NotFound() {
  const { back } = useRouter();
  return (
    <SystemStatus code="Error 404" icon="search" title="Page introuvable" text="La page demandée n'existe pas ou a été déplacée. Vérifiez l'adresse ou revenez à l'accueil.">
      <div className="status__actions">
        <Link to="/" className="btn btn--primary">Return to home</Link>
        <Button variant="secondary" onClick={back}>Go back</Button>
      </div>
    </SystemStatus>
  );
}

/** A signed-in member opening an admin-only URL. App.jsx renders it for the "/admin" guard. */
export function Forbidden() {
  return (
    <SystemStatus code="Error 403" icon="lock" title="Access denied" text="Vous n'avez pas les droits nécessaires pour ouvrir cette page. Seuls les administrateurs y accèdent.">
      <div className="status__actions">
        <Link to="/" className="btn btn--primary">Return to my space</Link>
        <Button variant="secondary" onClick={() => logout()}>Log out</Button>
      </div>
    </SystemStatus>
  );
}

/** Server error fallback. Also the fallback UI of <AppErrorBoundary /> (404/403 are route states). */
export function ServerError({ error }) {
  return (
    <SystemStatus code="Error 500" icon="alert" title="Erreur du serveur" text="Une erreur inattendue est survenue. Vous pouvez réessayer ou revenir à l'accueil.">
      {error && (
        <details className="status__detail">
          <summary>Error details</summary>
          <pre>{error.message || String(error)}</pre>
        </details>
      )}
      <div className="status__actions">
        <Button onClick={() => window.location.reload()}>Try again</Button>
        <Link to="/" className="btn btn--secondary">Return home</Link>
      </div>
    </SystemStatus>
  );
}

/** Convenience export so tests can import one module. */
export default { NotFound, Forbidden, ServerError };
