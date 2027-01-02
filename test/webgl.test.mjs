import assert from "node:assert/strict";
import { test } from "node:test";
import { SOFTWARE } from "../src/lib/webgl.js";

test("a renderer with no GPU behind it is told apart from a real one", () => {
  for (const soft of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)", "llvmpipe (LLVM 15.0.7, 256 bits)", "Microsoft Basic Render Driver", "Apple Software Renderer"]) assert.ok(SOFTWARE.test(soft), soft);
  for (const gpu of ["ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Max, Unspecified Version)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)", "Adreno (TM) 650", "Mali-G78", "Apple GPU", "WebKit WebGL"]) assert.ok(!SOFTWARE.test(gpu), gpu);
});
