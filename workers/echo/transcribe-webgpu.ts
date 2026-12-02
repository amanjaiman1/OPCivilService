/* PROJECT ECHO — the transcription worker with WebGPU (and WebAssembly in the same runtime, should a session need it). */
import * as ort from "onnxruntime-web/webgpu";
import { bindOrt } from "./bind-ort";

bindOrt(ort as never, "ort-wasm-simd-threaded.asyncify.wasm", (device) => (device === "webgpu" ? ["webgpu"] : ["wasm"]));
