import { Component } from "react";

// Decorative 3D/WebGL pieces must never take the page down: on any render error show nothing.
export default class SafeBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
