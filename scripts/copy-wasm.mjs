// Serves the barcode reader from this site instead of a public CDN.
// Runs before every build, so it always matches the installed version.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/wasm", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/wasm/zxing_reader.wasm");
