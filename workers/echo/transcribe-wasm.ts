/* PROJECT ECHO — the transcription worker on WebAssembly only (the smaller runtime, for devices without WebGPU). */
import * as ort from "onnxruntime-web/wasm";
import { bindOrt } from "./bind-ort";

bindOrt(ort as never, "ort-wasm-simd-threaded.wasm", () => ["wasm"]);
