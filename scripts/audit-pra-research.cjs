// Read-only inspection of supplied research. Only reviewed data formats are copied.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const zip=require('jszip'), xlsx=require('@e965/xlsx'), csv=require('fast-csv');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const tally=(rows,key)=>rows.reduce((a,r)=>{a[r[key]]=(a[r[key]]||0)+1;return a},{});
async function inspect(){
  const archive=fs.readFileSync(process.argv[2]);
  const files=await zip.loadAsync(archive,{checkCRC32:true});
  const dest=path.resolve(__dirname,'../docs/pra-research-2026-12-21/gap-review');
  fs.mkdirSync(dest,{recursive:true});
  const inventory=[], tables={}, issues=[];
  for(const entry of Object.values(files.files)){
    if(entry.dir)continue;
    const name=path.posix.basename(entry.name), b=await entry.async('nodebuffer');
    const item={path:entry.name,bytes:b.length,sha256:hash(b)};
    inventory.push(item);
    if(name.endsWith('.zip')){
      const inner=await zip.loadAsync(b,{checkCRC32:true});
      item.identicalFiles=0;
      for(const member of Object.values(inner.files)){
        if(member.dir) continue;
        const sibling=files.file('02_PRA_Final_Gap_Resolution/'+path.posix.basename(member.name));
        if(sibling && (await sibling.async('nodebuffer')).equals(await member.async('nodebuffer'))) item.identicalFiles++;
        else issues.push('Nested mismatch '+member.name);
      }
      console.log('Matching nested files',item.identicalFiles);
    }
    if(/\.xlsm?$/i.test(name)){
      const wb=xlsx.read(b,{type:'buffer',bookVBA:false,cellFormula:false});
      item.sheets=wb.SheetNames.map((id,i)=>({id,range:wb.Sheets[id]['!ref'],hidden:wb.Workbook?.Sheets?.[i]?.Hidden||0}));
    }
    if(/\.(csv|json)$/i.test(name)){
      let rows;
      if(name.endsWith('.json')){
        const data=JSON.parse(b.toString().replace(/^\uFEFF/,''));
        rows=Array.isArray(data)?data:data.rules;
      }else{
        rows=[];
        for await(const row of csv.parseString(b.toString(),{headers:true,ignoreEmpty:true}))rows.push(row);
      }
      tables[name]=rows;
      item.rows=rows.length;
      const id=Object.keys(rows[0])[0];
      item.firstColumn=id;
      item.distinctFirstColumn=new Set(rows.map(r=>r[id])).size;
      if(entry.name.startsWith('02_'))console.log(name,item.rows,id,item.distinctFirstColumn);
    }
    if(entry.name.startsWith('02_') && /^PRA_[A-Za-z0-9_]+\.(md|csv|json)$/.test(name))
      fs.writeFileSync(path.join(dest,name),b);
  }
  const rates=tables['PRA_Service_Rates_Corrected.json'], tests=tables['PRA_Regression_Tests_Corrected.json'];
  for(const [oldRows,rows,key] of [[tables['rates-candidate.json'],rates,'service_code'],[tables['tests-candidate.json'],tests,'test_id']]){
    for(const r of oldRows)if(!rows.some(t=>t[key]===r[key]))issues.push('Missing '+r[key]);
  }
  for(const r of rates){
    const c=tables['PRA_Service_Rates_Corrected.csv'].find(t=>t.service_code===r.service_code);
    if(!c||Object.keys(r).some(k=>String(r[k]??'').toLowerCase()!==String(c[k]??'').toLowerCase()))issues.push('Rate CSV mismatch '+r.service_code);
  }
  for(const t of tests){
    for(const k of ['expected_tax_payable','expected_carry_forward']){
      if(t[k]!=null && (!Number.isSafeInteger(t[k])||String(BigInt(t[k])*100n)!==t[k+'_paisa']))issues.push(t.test_id+' '+k);
    }
    if(t.schedule_paisa && t.schedule_paisa.reduce((a,b)=>a+b,0)!==t.inputs_rs.capital_input_paisa)issues.push(t.test_id+' schedule');
  }
  const summary={archiveHash:hash(archive),files:inventory.length,groups:tally(inventory.map(i=>({group:i.path.split('/')[0]})),'group'),
    rates:tally(rates,'verification_status'),grades:tally(rates,'classification_grade'),tests:tally(tests,'classification'),issues};
  fs.writeFileSync(path.join(dest,'inventory.json'),JSON.stringify({summary,inventory},null,2));
  console.log(summary);
}
inspect().catch(e=>{console.error(e);process.exitCode=1});
