export const hasWebGL = () => {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    gl?.getExtension("WEBGL_lose_context")?.loseContext(); // only a question: do not hold a context open
    return Boolean(gl);
  } catch {
    return false;
  }
};
