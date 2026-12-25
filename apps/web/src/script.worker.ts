import variant from "@jitl/quickjs-singlefile-browser-release-sync";
import {
  newQuickJSWASMModuleFromVariant,
  shouldInterruptAfterDeadline,
} from "quickjs-emscripten-core";
import { transform } from "sucrase";
// The host only compiles TypeScript. All execution happens in a fresh guest VM
// with a string input, no host functions, module loader, DOM or network bridge.
self.onmessage = async ({ data: { source, stdin, language } }) => {
  try {
    if (
      typeof source !== "string" ||
      source.length > 12000 ||
      typeof stdin !== "string" ||
      stdin.length > 4096
    )
      throw Error("Input too large");
    const code =
      language === "TypeScript"
        ? transform(source, { transforms: ["typescript"] }).code
        : source;
    const engine = await newQuickJSWASMModuleFromVariant(variant);
    const setup =
      "const stdin=" +
      JSON.stringify(stdin) +
      ';const lines=stdin.split(/\\r?\\n/);const readline=()=>lines.shift();let output="";const print=(...xs)=>{output+=(xs.join(" ")+"\\n");if(output.length>5000)throw Error("Output limit reached")};const console={log:print,error:print,warn:print};';
    const text = engine.evalCode(setup + "\n" + code + "\n;String(output)", {
      memoryLimitBytes: 16 * 1024 * 1024,
      maxStackSizeBytes: 512 * 1024,
      shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 2000),
    });
    self.postMessage({ ok: true, output: String(text).slice(0, 5000) });
  } catch (e) {
    self.postMessage({ ok: false, output: String(e).slice(0, 5000) });
  }
};
