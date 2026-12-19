import { Component } from "react";

// Decorative 3D/WebGL pieces must never take the page down: on any render error show the fallback (default nothing).
export default class SafeBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
