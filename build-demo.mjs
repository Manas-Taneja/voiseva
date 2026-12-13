import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
const read = name => readFileSync(name,"utf8");
const copy = (name,dest=name) => cpSync(name,"dist/"+dest,{recursive:true});
mkdirSync("dist/forms-demo",{recursive:true});
for(const file of ["index.html","styles.css","app.js","decision.js","interpreter.js","locales.js","forms","voiseva.png","voiseva-icon.png"])
  copy(file,"forms-demo/"+file);
for(const file of ["privacy.html","voiseva.png","voiseva-icon.png"]) copy(file);
for(const file of ["data.js","app.js","styles.css"]) copy("ors-replica/site/"+file,file);
for(const file of ["index.html","demo.css"]) copy("hosted/"+file,file);
const ext = "ors-replica/extension/";
const version = JSON.parse(read(ext+"manifest.json")).version;
const bundle = ["decision.js","ors-adapter.js","ors-rules.js","nearby.js","background.js","content.js"].map(file=>read(ext+file)).join("\n;\n");
// Keep the browser bridge scoped to this bundle, leaving window.chrome untouched.
writeFileSync("dist/assistant.js", `(() => {
const demoVersion = ${JSON.stringify(version)};
${read("hosted/bridge.js")}
${bundle}
})();`);
