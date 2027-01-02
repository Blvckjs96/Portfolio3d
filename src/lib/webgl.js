// A renderer with no GPU behind it (SwiftShader, llvmpipe: a crawler's or a test lab's headless Chrome, a machine whose GPU is blocked)
// draws this scene at a frame every few seconds and freezes the page for that long, so it counts as no WebGL: the flat page carries everything.
export const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

export const hasWebGL = () => {
  try {
    const c = document.createElement("canvas"), ask = { failIfMajorPerformanceCaveat: true }; // the browser's own word for "only in software"
    const gl = c.getContext("webgl2", ask) || c.getContext("webgl", ask);
    const info = gl?.getExtension("WEBGL_debug_renderer_info"); // not every browser admits to software, so the renderer's name is read too
    const soft = gl && SOFTWARE.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // only a question: do not hold a context open
    return Boolean(gl) && !soft;
  } catch {
    return false;
  }
};
