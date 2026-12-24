const fs = require('node:fs');
const path = require('node:path');
const csv = require('fast-csv');
const root = path.resolve(__dirname,'..');
function read(name) {
  return new Promise((resolve,reject)=>{
    const rows = [];
    csv.parseFile(path.join(root,'docs/pra-research-2026-12-21/gap-review',name),{headers:true,trim:true})
      .on('error',reject).on('data',r=>rows.push(r)).on('end',()=>resolve(rows));
  });
}
(async()=>{
  const rules = await read('PRA_Withholding_Corrected.csv');
  const fields = await read('PRA_Return_Field_Mapping_Corrected.csv');
  if (rules.length !== 25 || fields.length !== 25 || new Set(rules.map(r=>r.test_id)).size!==25) throw Error('Unexpected reference data');
  const withholding=rules.map(r=>({id:r.test_id,scenario:r.scenario,base:r.base,reference:r.legal_source,condition:r.withholding_pct_of_tax,
    status:r.verification_status}));
  const mapping=fields.map(r=>({section:r.return_section,name:r.field_name,group:r.annexure,source:r.source_calculation,status:r.verification_status}));
  const output=JSON.stringify({withholding,mapping},null,2)+'\n';
  const file=path.join(root,'lib/sales-tax/pra/research-tables.json');
  if(process.argv.includes('--check')){
    if(fs.readFileSync(file,'utf8').replaceAll('\r\n','\n')!==output) throw Error('Run build-pra-references.cjs to refresh the reference tables.');
  } else fs.writeFileSync(file,output);
  console.log('25 withholding and 25 historical return references checked.');
})().catch(error=>{ console.error(error); process.exitCode=1; });
