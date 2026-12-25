// Only the tutor goes online in this mode. The other study tools stay local.
export const hostedTutor = import.meta.env.VITE_AI_MODE === "cloudflare";
export const cloudEnabled = import.meta.env.VITE_AI_MODE === "gemini";
// Only the public model weights are cached, never a conversation or identity.
export const modelUrl =
  "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf";
export const modelHash =
  "74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db";
export const modelBytes = 491400032;
const modelKey = "nexus-qwen-" + modelHash + ".gguf";
export async function savedWeights() {
  try {
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle(modelKey)).getFile();
    if (file.size === modelBytes) return file;
  } catch {
    /* Browser storage is optional. */
  }
}
export async function cacheWeights(blob: Blob, signal: AbortSignal) {
  const root = await navigator.storage.getDirectory();
  const handle = await root.getFileHandle(modelKey, { create: true });
  await blob.stream().pipeTo(await handle.createWritable(), { signal });
}
export async function removeWeights() {
  await (await navigator.storage.getDirectory()).removeEntry(modelKey);
}
export async function hasWeights() {
  try {
    return Boolean(await savedWeights());
  } catch {
    return false;
  }
}
