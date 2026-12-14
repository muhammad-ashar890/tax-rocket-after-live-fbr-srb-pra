// Synthetic database integration test. Explicitly refuses any non-local test DB.
const assert = require('node:assert/strict');
const Module = require('node:module');
const { randomUUID } = require('node:crypto');
const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/mock_test') throw Error('Requires isolated local synthetic mock_test database');
let email;
const load = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'next/cache') return { revalidatePath() {} };
  if (request === 'next-auth/next') return { getServerSession: async () => ({ user: { email } }) };
  if (request === '@/lib/auth') return { authOptions: {} };
  return load.call(this, request, parent, isMain);
};
const kit = require('./lib/sales-tax-test-kit.cjs');
const { prisma } = kit.load('lib/prisma.ts');
const actions = kit.load('app/actions/sales-tax.ts');
(async () => {
  let user, foreign;
  try {
    email = `srb-selection-${randomUUID()}@example.invalid`;
    user = await prisma.user.create({data:{email}});
    foreign = await prisma.user.create({data:{email:`foreign-${randomUUID()}@example.invalid`}});
    const create = (userId, name, authorities) => prisma.salesTaxProfile.create({data:{userId,businessName:name,registrationNo:randomUUID(),authorities:JSON.stringify(authorities)}});
    const first = await create(user.id,'Synthetic First',['SRB','FBR']);
    const foreignProfile = await create(foreign.id,'Synthetic Foreign',['SRB']);
    const start = (businessId, month=8) => actions.startSalesTaxMonthAction({businessId,authority:'SRB',year:2026,month});
    const single = await start(undefined); assert.equal(single.success,true); assert.equal(single.alreadyExisted,false);
    const repeat = await start(undefined); assert.equal(repeat.id,single.id); assert.equal(repeat.alreadyExisted,true);
    const second = await create(user.id,'Synthetic Second',['SRB']);
    const before = await prisma.salesTaxFiling.findMany({where:{userId:user.id},orderBy:{id:'asc'}});
    const absent = await start(undefined); assert.deepEqual([absent.success,absent.error],[false,'Choose which business this return is for.']);
    const unknown = await start('not-a-business'); assert.deepEqual([unknown.success,unknown.error],[false,'This business was not found.']);
    const outside = await start(foreignProfile.id); assert.deepEqual([outside.success,outside.error],[false,'This business was not found.']);
    assert.deepEqual(await prisma.salesTaxFiling.findMany({where:{userId:user.id},orderBy:{id:'asc'}}),before);
    const firstAgain = await start(first.id); assert.equal(firstAgain.id,single.id); assert.equal(firstAgain.alreadyExisted,true);
    const secondReturn = await start(second.id); assert.equal(secondReturn.success,true); assert.notEqual(secondReturn.id,single.id);
    const beforeRetry = await prisma.salesTaxFiling.findMany({where:{userId:user.id},orderBy:{id:'asc'}});
    assert.equal((await start(undefined)).success,false);
    assert.deepEqual(await prisma.salesTaxFiling.findMany({where:{userId:user.id},orderBy:{id:'asc'}}),beforeRetry);
    await prisma.salesTaxProfile.update({where:{id:second.id},data:{authorities:JSON.stringify(['FBR'])}});
    const unsupported=await start(second.id,9); assert.equal(unsupported.success,false); assert.match(unsupported.error,/authorities saved/);
    assert.deepEqual(await prisma.salesTaxFiling.findMany({where:{userId:user.id},orderBy:{id:'asc'}}),beforeRetry);
    console.log('PASS SRB: single fallback/create/reopen; multi omission no create/reopen or mutation; explicit existing and second; foreign/unknown/authority refused');
  } finally {
    if(user) await prisma.user.deleteMany({where:{id:user.id}});
    if(foreign) await prisma.user.deleteMany({where:{id:foreign.id}});
    await prisma.$disconnect();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
