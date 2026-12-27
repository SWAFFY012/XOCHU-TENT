const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const test = require("node:test");
const source = fs.readFileSync("app/api/orders/resume/route.ts", "utf8");
const {outputText} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const url = "https://example.org/pay/mock";
for (const [status,payment,link,expected] of [
  ["new","pending",url,"pending"],
  ["paid","paid",url,"paid"],
  ["cancelled","pending",url,"closed"],
  ["new","failed",url,"closed"],
  ["new","refunded",url,"closed"],
  ["new","pending","https://example.org/not-the-link","unknown"],
  ["new","pending","","unknown"],
]) test(status+" "+payment+" -> "+expected, async ()=>{
  const api={};
  vm.runInNewContext(outputText,{exports:api, Response, require(name){
    assert.equal(name,"@/lib/orders/store");
    return {getOrder:async()=>({status,payment:{status:payment,url,provider:"ozonpay"}})};
  }});
  const response=await api.POST({json:async()=>({id:"1001",url:link})});
  assert.deepEqual(await response.json(),{state:expected});
});
