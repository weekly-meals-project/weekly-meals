import { Component } from "react";
import { ServerError } from "../../pages/SystemPages";

/**
 * TP5 global ErrorBoundary: catches React rendering errors anywhere in the app
 * (including Navbar/Sidebar) and shows the friendly 500 interface with
 * "Try again" / "Return home". App.jsx mounts it with key={page}, so a
 * successful navigation resets the boundary state automatically.
 * The dedicated AdminErrorBoundary stays nested under /admin.
 */
export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unexpected app error:", error, info?.componentStack);
  }

  render() {
    if (this.state.error) return <ServerError error={this.state.error} />;
    return this.props.children;
  }
}
