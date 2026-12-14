const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {checkExistingDividendIncome:check,VIEW,BONUS_VIEW}=require('../tr-filing-agent/iris-dividend-existing-income');
const route={active:true,agentFields:[{irisCode:'64030055',values:[{columnIndex:0,value:'100000'},{columnIndex:1,value:'15000'}]}]};
const bonusRoute={active:true,agentFields:[],bonusSharesFields:[{irisCode:'64151351',values:[{columnIndex:0,value:'50000'},{columnIndex:1,value:'5000'}]}]};
const mixedRoute={active:true,agentFields:route.agentFields,bonusSharesFields:bonusRoute.bonusSharesFields};
const row=(code,gross,tax,description='income')=>({code,description,cells:[{value:gross},{value:tax}]});
const census=rows=>({complete:true,views:[{key:VIEW,ok:true,rows}]});
const bonusCensus=rows=>({complete:true,views:[{key:BONUS_VIEW,ok:true,rows}]});
const mixedCensus=(cashRows,whtRows)=>({complete:true,views:[{key:VIEW,ok:true,rows:cashRows},{key:BONUS_VIEW,ok:true,rows:whtRows}]});
test('empty income surface is allowed',()=>assert.equal(check(census([]),route).ok,true));
test('matching existing dividend allows idempotent resume',()=>assert.equal(check(census([row('64030055','100,000','15,000')]),route).ok,true));
test('UBL parent/detail detected once without summing twice',()=>{const c=check(census([row('64040052','2,465','494','UBL'),row('64040052','2,465','494','UBL --')]),route);assert.equal(c.ok,false);assert.equal(c.conflicts.length,1);assert.equal(c.conflicts[0].gross,2465);assert.equal(c.conflicts[0].tax,494);});
test('different existing dividend blocks overwrite',()=>assert.equal(check(census([row('64030055','50','7')]),route).ok,false));
test('unplanned withholding without gross blocks',()=>assert.equal(check(census([row('64040052','','494')]),route).ok,false));
for(const [name,c]of [['missing',null],['incomplete',{...census([]),complete:false}],['unknown amount',census([row('64040052','?','4')])],['duplicate details',census([row('64040052','1','1','x --'),row('64040052','1','1','y --')])]])test(name,()=>assert.equal(check(c,route).ok,false));
test('headers ignored',()=>assert.equal(check(census([row('999919','100','50')]),route).ok,true));
test('real captured UBL preflight refuses before entry',()=>{const f='/home/user/uploads/latest-census.json';if(!fs.existsSync(f))return;const data=JSON.parse(fs.readFileSync(f));if(!(data.start?.views||[]).some(v=>v.key===VIEW))return;const r=check(data.start,route);assert.equal(r.ok,false);assert.equal(r.conflicts[0].gross,2465);});
test('§236Z bonus-shares preflight skips all WHT summary headers (640000, 64000101, 64000102, 64000103)',()=>{
  const headers=[row('640000','1000','100'),row('64000101','50000','5000'),row('64000102','2000','200'),row('64000103','3000','300')];
  assert.equal(check(bonusCensus(headers),bonusRoute).ok,true);
});
test('§236Z bonus-shares preflight allows idempotent resume and FBR Adjustable Tax prefills (640000 / 64150002), while refusing differing 64151351 or unplanned Final Tax rows',()=>{
  assert.equal(check(bonusCensus([row('64000101','',''),row('64151351','50,000','5,000')]),bonusRoute).ok,true);
  assert.equal(check(bonusCensus([row('640000','261','39'),row('64150002','261','39','Cellphone Bill u/s 236(1)(a)'),row('64150002','261','39','Cellphone Bill u/s 236(1)(a) --'),row('64150001','12,000','1,800','Electricity Bill'),row('64000101','','')]),bonusRoute).ok,true);
  assert.equal(check(bonusCensus([row('64150002','261','39','Cellphone Bill u/s 236(1)(a)')]),bonusRoute).ok,true);
  assert.equal(check(bonusCensus([row('64151351','40,000','4,000')]),bonusRoute).ok,false);
  assert.equal(check(bonusCensus([row('64000101','',''),row('64220158','200,000','30,000','Capital Gains u/s 37A')]),bonusRoute).ok,false);
  assert.equal(check(bonusCensus([row('64000101','',''),row('64040052','2,465','494','Profit on Debt u/s 151(1)(b)')]),bonusRoute).ok,false);
});
test('mixed §150 + §236Z preflight checks both Other Sources and Withholding Tax views and deduplicates mirrored 64040052 while allowing 64150002',()=>{
  assert.equal(check(mixedCensus([row('64030055','100,000','15,000')],[row('640000','261','39'),row('64150002','261','39','Cellphone Bill u/s 236(1)(a)'),row('64000101','',''),row('64151351','50,000','5,000')]),mixedRoute).ok,true);
  assert.equal(check(mixedCensus([row('64030055','100,000','15,000')],[row('64000101','',''),row('64151351','60,000','6,000')]),mixedRoute).ok,false);
  assert.equal(check(census([row('64030055','100,000','15,000')]),mixedRoute).ok,false);
  const liveLike=check(
    mixedCensus(
      [row('999918','',''),row('999919','2,465','494'),row('64040052','2,465','494','Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits'),row('64040052','2,465','494','Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits --')],
      [row('640000','261','39'),row('64150002','261','39','Cellphone Bill u/s 236(1)(a)'),row('64150002','261','39','Cellphone Bill u/s 236(1)(a) --'),row('64000101','2,465','494'),row('64040052','2,465','494','Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits'),row('64040052','2,465','494','Profit on Debt u/s 151(1)(b) from Bank Accounts / Deposits --')]
    ),
    mixedRoute
  );
  assert.equal(liveLike.ok,false);
  assert.equal(liveLike.conflicts.length,1);
  assert.equal(liveLike.conflicts[0].code,'64040052');
  assert.equal(liveLike.conflicts[0].gross,2465);
  assert.equal(liveLike.conflicts[0].tax,494);
});
test('mixed §150 + §236Z idempotent re-run accepts IRIS-mirrored Cash Dividends under Withholding Tax > Final Tax (64000101), while still rejecting mismatched mirrored rows',()=>{
  const cashMirrored=row('64030055','100,000','15,000','Dividend u/s 150 @15%');
  const cashMismatch=row('64030055','90,000','15,000','Dividend u/s 150 @15%');
  const bonusRow=row('64151351','50,000','5,000','Bonus shares issued by companies u/s 236Z');
  assert.equal(
    check(
      mixedCensus(
        [row('999919','100,000','15,000'), cashMirrored],
        [row('640000','261','39'), row('64150002','261','39','Cellphone Bill u/s 236(1)(a)'), row('64000101','150,000','20,000'), cashMirrored, bonusRow],
      ),
      mixedRoute,
    ).ok,
    true,
  );
  assert.equal(
    check(
      mixedCensus(
        [row('999919','100,000','15,000'), cashMirrored],
        [row('64000101','140,000','20,000'), cashMismatch, bonusRow],
      ),
      mixedRoute,
    ).ok,
    false,
  );
  // Bonus-only packet (agentFields = []) must STILL block Cash Dividend rows sitting under 64000101.
  assert.equal(
    check(
      bonusCensus([row('64000101','150,000','20,000'), cashMirrored, bonusRow]),
      bonusRoute,
    ).ok,
    false,
  );
});
test('main guard precedes setup/write paths, distinguishes non-Dividend IRIS rows, and returns on conflict',()=>{const s=fs.readFileSync('tr-filing-agent/main.js','utf8');const a=s.indexOf('// Read-only Dividend preflight BEFORE');assert.ok(a>0);assert.ok(a<s.indexOf('// Before ANY autofill:',a));const b=s.slice(a,s.indexOf('// Before ANY autofill:',a));assert.ok(b.includes('if (!existingIncomeCheck.ok)'));assert.ok(b.includes('hasNonDividendConflict'));assert.ok(b.includes('Existing FBR IRIS non-Dividend income blocks Dividend-only filing'));assert.ok(b.includes('return {paused:true'));assert.equal(b.includes('fillDividendEntries'),false);});
