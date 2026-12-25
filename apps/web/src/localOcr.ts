import { createWorker, OEM } from "tesseract.js";
export async function readImage(file: File) {
  const root = location.origin + "/ocr/";
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 16000000)
    throw Error("Resize the image to 16 megapixels or less.");
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: root + "worker.min.js",
    corePath: root + "tesseract-core-lstm.wasm.js",
    langPath: root,
    workerBlobURL: false,
  });
  try {
    const { data } = await worker.recognize(file);
    if (!data.text.trim())
      throw Error("No text found. Try a clearer image or upload a text file.");
    return data.text;
  } finally {
    await worker.terminate();
  }
}
