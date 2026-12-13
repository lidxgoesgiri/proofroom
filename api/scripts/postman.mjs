// Builds postman/Proofroom.postman_collection.json from openapi.yaml so the collection never drifts from the contract.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import converter from "openapi-to-postmanv2";

const spec = readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8");

converter.convert(
  { type: "string", data: spec },
  {
    folderStrategy: "Tags",
    requestParametersResolution: "Schema",
    exampleParametersResolution: "Schema",
    includeAuthInfoInExample: false,
  },
  (err, result) => {
    if (err || !result.result) {
      console.error(err ?? result.reason);
      process.exit(1);
    }
    const collection = result.output[0].data;
    collection.variable = [{ key: "baseUrl", value: "http://localhost:8000", type: "string" }];
    const out = new URL("../postman/", import.meta.url);
    mkdirSync(out, { recursive: true });
    // Drop random ids, and collapse the random number of faked map keys (key_0, key_1, ...) to one, so
    // regenerating gives identical output and CI can diff it.
    const oneKey = (v) => {
      if (Array.isArray(v)) return v.map(oneKey);
      if (!v || typeof v !== "object") return v;
      const keys = Object.keys(v);
      if (keys.length > 0 && keys.every((k) => /^key_\d+$/.test(k))) return { key_0: oneKey(v[keys[0]]) };
      return Object.fromEntries(keys.map((k) => [k, oneKey(v[k])]));
    };
    const body = (text) => {
      try {
        return JSON.stringify(oneKey(JSON.parse(text)), null, 2);
      } catch {
        return text; // not JSON (form data, empty body)
      }
    };
    const stable = JSON.stringify(
      collection,
      (k, v) => (k === "id" || k === "_postman_id" ? undefined : (k === "raw" || k === "body") && typeof v === "string" ? body(v) : v),
      2,
    );
    writeFileSync(new URL("Proofroom.postman_collection.json", out), stable + "\n");
    console.log("wrote postman/Proofroom.postman_collection.json");
  },
);
