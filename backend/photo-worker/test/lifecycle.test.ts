import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
  applyServicePhoto,
  cleanupAssets,
  cleanupService,
  deleteAccount,
  deleteUnpublishedService,
  reconcileOrphans,
  reserve,
  upload,
  remove,
  restorePhoto,
  reviewPhoto,
} from '../src/index.ts';
import { Cloudinary } from '../src/cloudinary.ts';
import { decode, type Doc, type Env, HttpError, type Store } from '../src/platform.ts';
const env:Env={FIREBASE_PROJECT_ID:'demo-ammar',FIREBASE_CLIENT_EMAIL:'',FIREBASE_PRIVATE_KEY:'',CLOUDINARY_CLOUD_NAME:'test',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',UPLOADS_ENABLED:'true'};
const req=(body:unknown)=>new Request('https://worker.test',{method:'POST',body:JSON.stringify(body)});
const conflict=(error:unknown)=>error instanceof HttpError&&error.status===409;
class MemoryStore {
  docs:Record<string,Doc>;
  constructor(docs:Record<string,Doc>={}){this.docs=structuredClone(docs);}
  name(path:string){return path;}
  async get(path:string){return structuredClone(this.docs[path]??null);}
  write(path:string,data:Doc,merge=false){return {path,data,merge};}
  deleteWrite(path:string){return {delete:path};}
  async commit(writes:any[]){for(const w of writes){if(w.delete)delete this.docs[w.delete];else await this.put(w.path,w.data,w.merge);}}
  async put(path:string,data:Doc,merge=false){this.docs[path]=merge?{...this.docs[path],...data}:data;}
  async transaction<T>(fn:(tx:string,writes:any[])=>Promise<T>){const writes:any[]=[];const result=await fn('test',writes);await this.commit(writes);return result;}
  async list(collection:string,field?:string,_op?:string,value?:unknown,cursor?:string,limit=50){return Object.entries(this.docs).filter(([path,d])=>path.startsWith(collection+'/')&&!path.slice(collection.length+1).includes('/')&&(!field||field.split('.').reduce((v:any,k)=>v?.[k],d)===value)&&(!cursor||path.split('/').at(-1)!>cursor)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([path,d])=>({id:path.split('/').at(-1),...structuredClone(d)}));}
  asStore(){return this as unknown as Store;}
}
test('reservation rejects another service owner and does not write quota',async()=>{
 const db=new MemoryStore({'providers/shop':{ownerId:'other'}});
 await assert.rejects(reserve(req({serviceId:'shop',submissionId:'submission'}),env,db.asStore(),'owner'),e=>e instanceof HttpError&&e.status===403);
 assert.equal(db.docs['photoUploadQuotas/owner'],undefined);
});
test('reservation enforces daily limit and a single active slot',async()=>{
 const db=new MemoryStore({'providers/shop':{ownerId:'owner'},'photoUploadQuotas/owner':{day:new Date().toISOString().slice(0,10),attempts:10}});
 await assert.rejects(reserve(req({serviceId:'shop',submissionId:'submission'}),env,db.asStore(),'owner'),e=>e instanceof HttpError&&e.status===429);
 delete db.docs['photoUploadQuotas/owner'];
 await reserve(req({serviceId:'shop',submissionId:'submission'}),env,db.asStore(),'owner');
 await assert.rejects(reserve(req({serviceId:'shop',submissionId:'submission'}),env,db.asStore(),'owner'),conflict);
});
const oldPhoto={version:'old',thumbnailUrl:'https://old-thumb',detailUrl:'https://old-detail',width:640,height:480};
function reviewDb(action='replace'){
 return new MemoryStore({
 'providers/shop':{ownerId:'owner',placePhoto:oldPhoto},
 'requestSlots/shop':{ownerId:'owner',requestId:'submission'},
 'serviceRequests/submission':{ownerId:'owner',providerId:'shop',status:'pending',photoReviewStatus:'pending',photoChange:action==='replace'?{action,candidateId:'candidate'}:{action,expectedPhotoVersion:'old'}},
 'servicePhotos/candidate':{ownerId:'owner',serviceId:'shop',submissionId:'submission',candidateId:'candidate',status:'uploaded',expectedPhotoVersion:'old',publicId:'private/source'},
 });
}
test('reservation retires a superseded photo review after rejected service resubmission', async () => {
  const db = reviewDb();
  db.docs['serviceRequests/submission'].status = 'rejected';
  db.docs['requestSlots/shop'].requestId = 'resubmission';
  db.docs['serviceRequests/resubmission'] = {
    ownerId: 'owner', providerId: 'shop', status: 'approved',
  };
  db.docs['photoUploadSlots/shop'] = {
    ownerId: 'owner', candidateId: 'candidate',
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const created = await reserve(req({
    serviceId: 'shop', submissionId: 'next-edit', expectedPhotoVersion: 'old',
  }), env, db.asStore(), 'owner');

  assert.equal(db.docs['serviceRequests/submission'].status, 'rejected');
  assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus, 'rejected');
  assert.match(db.docs['serviceRequests/submission'].photoReviewReason, /طلب أحدث/);
  assert.equal(db.docs['servicePhotos/candidate'].status, 'rejected');
  assert.equal(db.docs['photoUploadSlots/shop'].candidateId, created.candidateId);
  assert.equal(db.docs[`servicePhotos/${created.candidateId}`].status, 'reserved');
  assert.deepEqual(db.docs['providers/shop'].placePhoto, oldPhoto);
  const cleanup = db.docs['photoCleanupJobs/private_source_authenticated'];
  assert.equal(cleanup.status, 'pending');
  assert.ok(Date.parse(cleanup.notBefore) >= Date.now() + 6 * 86400000);

  // The newly reserved candidate still locks the slot against duplicate uploads.
  await assert.rejects(reserve(req({
    serviceId: 'shop', submissionId: 'duplicate', expectedPhotoVersion: 'old',
  }), env, db.asStore(), 'owner'), conflict);
  assert.equal(db.docs['photoUploadQuotas/owner'].attempts, 1);

  cleanup.notBefore = '2000-01-01';
  const destroyed: string[] = [];
  const stub = mock.method(Cloudinary.prototype, 'destroy', async (asset: any) => {
    destroyed.push(asset.publicId); return {};
  });
  try {
    await cleanupAssets(db.asStore(), new Cloudinary(env));
    assert.deepEqual(destroyed, ['private/source']);
    assert.deepEqual(db.docs['providers/shop'].placePhoto, oldPhoto);
  } finally { stub.mock.restore(); }
});

test('reservation preserves a current photo review regardless of the text decision', async () => {
  for (const status of ['pending', 'approved', 'rejected']) {
    const db = reviewDb();
    db.docs['serviceRequests/submission'].status = status;
    db.docs['photoUploadSlots/shop'] = { ownerId: 'owner', candidateId: 'candidate' };
    const before = structuredClone(db.docs);
    await assert.rejects(reserve(req({
      serviceId: 'shop', submissionId: 'next-edit', expectedPhotoVersion: 'old',
    }), env, db.asStore(), 'owner'), conflict);
    assert.deepEqual(db.docs, before);
  }
});

test('a superseded photo is not changed by a foreign owner or an over-quota reservation', async () => {
  for (const uid of ['foreign', 'owner']) {
    const db = reviewDb();
    db.docs['requestSlots/shop'].requestId = 'resubmission';
    db.docs['photoUploadSlots/shop'] = { ownerId: 'owner', candidateId: 'candidate' };
    db.docs['photoUploadQuotas/owner'] = {
      day: new Date().toISOString().slice(0, 10), attempts: 10,
    };
    const before = structuredClone(db.docs);
    await assert.rejects(reserve(req({
      serviceId: 'shop', submissionId: 'next-edit', expectedPhotoVersion: 'old',
    }), env, db.asStore(), uid), (error: unknown) =>
      error instanceof HttpError && error.status === (uid === 'foreign' ? 403 : 429));
    assert.deepEqual(db.docs, before);
  }
});

test('rejected replacement preserves public photo and has separate photo decision',async()=>{
 const db=reviewDb();await reviewPhoto(req({decision:'rejected',reason:'Wrong location'}),env,db.asStore(),'submission','admin');
 assert.deepEqual(db.docs['providers/shop'].placePhoto,oldPhoto);
 assert.equal(db.docs['serviceRequests/submission'].status,'pending');assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus,'rejected');
});
test('approved replacement updates only approved photo and maintains text decision',async()=>{
 const db=reviewDb();const photo={...oldPhoto,version:'new'};
 const stub=mock.method(Cloudinary.prototype,'derivatives',async()=>({photo,assets:[]}));
 try{await reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin');assert.equal(db.docs['providers/shop'].placePhoto.version,'new');assert.equal(db.docs['serviceRequests/submission'].status,'pending');assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus,'approved');}
 finally{stub.mock.restore();}
});
test('approval ignores Firestore photoChange field order but rejects changed values', async () => {
  for (const changed of [false, true]) {
    const db = reviewDb();
    const stub = mock.method(Cloudinary.prototype, 'derivatives', async () => {
      db.docs['serviceRequests/submission'].photoChange = {
        candidateId: changed ? 'different-candidate' : 'candidate',
        action: 'replace',
      };
      return { photo: { ...oldPhoto, version: 'new' }, assets: [] };
    });
    try {
      const approval = reviewPhoto(req({ decision: 'approved' }), env, db.asStore(), 'submission', 'admin');
      if (changed) {
        await assert.rejects(approval, conflict);
        assert.equal(db.docs['providers/shop'].placePhoto.version, 'old');
      } else {
        await approval;
        assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus, 'approved');
        assert.equal(db.docs['providers/shop'].placePhoto.version, 'new');
      }
    } finally {
      stub.mock.restore();
    }
  }
});
test('stale remove cannot delete a newly approved photo',async()=>{
 const db=reviewDb('remove');db.docs['providers/shop'].placePhoto={...oldPhoto,version:'newer'};
 await assert.rejects(reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin'),conflict);
 assert.equal(db.docs['providers/shop'].placePhoto.version,'newer');
});
test('cleanup cursor advances past deferred objects rather than starving later jobs',async()=>{
 const db=new MemoryStore({'photoCleanupJobs/a':{status:'pending',notBefore:'2999-01-01'},'photoCleanupJobs/b':{status:'pending',notBefore:'2999-01-01'},'photoCleanupJobs/c':{status:'pending',notBefore:'2000-01-01',publicId:'public/unreferenced/detail',deliveryType:'upload'}});
 const destroyed:string[]=[];const stub=mock.method(Cloudinary.prototype,'destroy',async(asset:any)=>{destroyed.push(asset.publicId);return {};});
 try{await cleanupAssets(db.asStore(),new Cloudinary(env));assert.equal(db.docs['photoSettings/cleanupCursor'].cursor,'b');await cleanupAssets(db.asStore(),new Cloudinary(env));assert.deepEqual(destroyed,['public/unreferenced/detail']);assert.equal(db.docs['photoCleanupJobs/c'].status,'done');}
 finally{stub.mock.restore();}
});
test('cleanup rejects superseded pending photo instead of retaining forever',async()=>{
 const db=reviewDb();db.docs['requestSlots/shop'].requestId='newer';db.docs['photoCleanupJobs/source']={status:'pending',notBefore:'2000-01-01',publicId:'service-photos/private/owner/shop/candidate',deliveryType:'authenticated'};
 await cleanupAssets(db.asStore(),new Cloudinary(env));
 assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus,'rejected');assert.equal(db.docs['servicePhotos/candidate'].status,'rejected');assert.ok(db.docs['photoCleanupJobs/source'].notBefore>new Date().toISOString());
});
test('photo-first approval source remains until pending text is decided',async()=>{
 const db=reviewDb();delete db.docs['providers/shop'];db.docs['servicePhotos/candidate']={...db.docs['servicePhotos/candidate'],status:'approved',approvedPhoto:oldPhoto};db.docs['serviceRequests/submission']={...db.docs['serviceRequests/submission'],photoReviewStatus:'approved',approvedPlacePhoto:oldPhoto};db.docs['photoCleanupJobs/source']={status:'pending',notBefore:'2000-01-01',publicId:'service-photos/private/owner/shop/candidate',deliveryType:'authenticated'};
 const stub=mock.method(Cloudinary.prototype,'destroy',async()=>{throw new Error('Must not delete retained original');});
 try{await cleanupAssets(db.asStore(),new Cloudinary(env));assert.equal(stub.mock.callCount(),0);assert.ok(db.docs['photoCleanupJobs/source'].notBefore>new Date().toISOString());}finally{stub.mock.restore();}
});
test('admin bypasses daily upload quotas and can reserve on foreign services',async()=>{
 const today=new Date().toISOString().slice(0,10);
 const db=new MemoryStore({
  'photoUploadQuotas/admin':{day:today,attempts:10},
  'providers/shop':{ownerId:'owner',placePhoto:oldPhoto},
 });
 const created=await reserve(req({serviceId:'provider-sub4',submissionId:'sub4'}),env,db.asStore(),'admin',true);
 assert.equal(db.docs[`servicePhotos/${created.candidateId}`].ownerId,'admin');
 assert.equal(db.docs['photoUploadQuotas/admin'].attempts,10);
 const foreign=await reserve(req({serviceId:'shop',submissionId:'sub-edit',expectedPhotoVersion:'old'}),env,db.asStore(),'admin',true);
 assert.equal(db.docs[`servicePhotos/${foreign.candidateId}`].ownerId,'owner');
});
test('admin direct photo replace and remove update provider and queue old public assets',async()=>{
 const db=new MemoryStore({
  'providers/shop':{ownerId:'owner',placePhoto:oldPhoto},
  'servicePhotos/candidate':{ownerId:'owner',serviceId:'shop',submissionId:'sub',candidateId:'candidate',status:'uploaded',expectedPhotoVersion:'old',publicId:'private/source'},
 });
 const nextPhoto={...oldPhoto,version:'new'};
 const stub=mock.method(Cloudinary.prototype,'derivatives',async()=>({photo:nextPhoto,assets:[]}));
 try{
  const replaced=await applyServicePhoto(req({action:'replace',candidateId:'candidate',expectedPhotoVersion:'old'}),env,db.asStore(),'shop','admin');
  assert.equal(replaced.placePhoto?.version,'new');
  assert.equal(db.docs['providers/shop'].placePhoto.version,'new');
  assert.equal(db.docs['servicePhotos/candidate'].status,'approved');
  assert.equal(db.docs['photoCleanupJobs/service-photos_public_old_detail_upload'].reason,'replacement');
  const removed=await applyServicePhoto(req({action:'remove',expectedPhotoVersion:'new'}),env,db.asStore(),'shop','admin');
  assert.equal(removed.placePhoto,null);
  assert.equal(db.docs['providers/shop'].placePhoto,null);
  assert.equal(db.docs['photoCleanupJobs/service-photos_public_new_detail_upload'].reason,'replacement');
 }finally{stub.mock.restore();}
});

test('restore request supports photo-first and text-first orders (before and after restorePhoto)', async () => {
  const newPhoto = { ...oldPhoto, version: 'restored-new' };
  const stub = mock.method(Cloudinary.prototype, 'derivatives', async (_id: string, version: string) => ({
    photo: { ...newPhoto, version },
    assets: [
      { publicId: `service-photos/public/${version}/thumbnail`, deliveryType: 'upload' as const },
      { publicId: `service-photos/public/${version}/detail`, deliveryType: 'upload' as const },
    ],
  }));
  try {
    // 1. Photo-first on unpublished archive
    const dbPhotoFirst = new MemoryStore({
      'archivedProviders/shop': { ownerId: 'owner', archiveStatus: 'unpublished', placePhoto: oldPhoto },
      'requestSlots/shop': { ownerId: 'owner', requestId: 'sub1' },
      'serviceRequests/sub1': { ownerId: 'owner', providerId: 'shop', type: 'restore', status: 'pending', photoReviewStatus: 'pending', photoChange: { action: 'replace', candidateId: 'cand1' } },
      'servicePhotos/cand1': { ownerId: 'owner', serviceId: 'shop', submissionId: 'sub1', candidateId: 'cand1', status: 'uploaded', expectedPhotoVersion: 'old', publicId: 'private/cand1' },
    });
    const res1 = await reviewPhoto(req({ decision: 'approved' }), env, dbPhotoFirst.asStore(), 'sub1', 'admin');
    assert.equal(res1.photoReviewStatus, 'approved');
    assert.equal(dbPhotoFirst.docs['providers/shop'], undefined);
    assert.equal(dbPhotoFirst.docs['archivedProviders/shop'].placePhoto.version, res1.approvedPlacePhoto?.version);

    // 2. Text-first with restorePhoto running before photo review
    const dbTextThenRestore = new MemoryStore({
      'providers/shop': { ownerId: 'owner' },
      'archivedProviders/shop': { ownerId: 'owner', archiveStatus: 'restored', placePhoto: oldPhoto },
      'requestSlots/shop': { ownerId: 'owner', requestId: 'sub2' },
      'serviceRequests/sub2': { ownerId: 'owner', providerId: 'shop', type: 'restore', status: 'approved', photoReviewStatus: 'pending', photoChange: { action: 'replace', candidateId: 'cand2' } },
      'servicePhotos/cand2': { ownerId: 'owner', serviceId: 'shop', submissionId: 'sub2', candidateId: 'cand2', status: 'uploaded', expectedPhotoVersion: 'old', publicId: 'private/cand2' },
      'servicePhotos/orig': { ownerId: 'owner', serviceId: 'shop', submissionId: 'old-sub', candidateId: 'orig', status: 'approved', approvedPhoto: oldPhoto, publicId: 'private/orig' },
    });
    const restored = await restorePhoto(env, dbTextThenRestore.asStore(), 'shop');
    assert.ok(restored.placePhoto);
    assert.equal(dbTextThenRestore.docs['servicePhotos/cand2'].expectedPhotoVersion, restored.placePhoto.version);
    const res2 = await reviewPhoto(req({ decision: 'approved' }), env, dbTextThenRestore.asStore(), 'sub2', 'admin');
    assert.equal(res2.photoReviewStatus, 'approved');
    assert.equal(dbTextThenRestore.docs['providers/shop'].placePhoto.version, res2.approvedPlacePhoto?.version);

    // 3. Text-first when restorePhoto has not yet run (archiveStatus === 'restored' and provider has no placePhoto)
    const dbTextNoRestore = new MemoryStore({
      'providers/shop': { ownerId: 'owner' },
      'archivedProviders/shop': { ownerId: 'owner', archiveStatus: 'restored', placePhoto: oldPhoto },
      'requestSlots/shop': { ownerId: 'owner', requestId: 'sub3' },
      'serviceRequests/sub3': { ownerId: 'owner', providerId: 'shop', type: 'restore', status: 'approved', photoReviewStatus: 'pending', photoChange: { action: 'remove', expectedPhotoVersion: 'old' } },
    });
    const res3 = await reviewPhoto(req({ decision: 'approved' }), env, dbTextNoRestore.asStore(), 'sub3', 'admin');
    assert.equal(res3.approvedPlacePhoto, null);
    assert.equal(dbTextNoRestore.docs['providers/shop'].placePhoto, null);
    assert.equal(dbTextNoRestore.docs['archivedProviders/shop'].placePhoto.version, 'old');
  } finally {
    stub.mock.restore();
  }
});

test('photo-first approval followed by text rejection destroys orphaned publicAssets and marks candidate deleted', async () => {
  const thumbAsset = { publicId: 'service-photos/public/v1/thumbnail', deliveryType: 'upload' as const };
  const detailAsset = { publicId: 'service-photos/public/v1/detail', deliveryType: 'upload' as const };
  const db = new MemoryStore({
    'requestSlots/shop': { ownerId: 'owner', requestId: 'sub1' },
    'serviceRequests/sub1': { ownerId: 'owner', providerId: 'shop', status: 'rejected', photoReviewStatus: 'approved', approvedPlacePhoto: oldPhoto },
    'servicePhotos/cand1': { ownerId: 'owner', serviceId: 'shop', submissionId: 'sub1', candidateId: 'cand1', status: 'approved', approvedPhoto: oldPhoto, publicAssets: [thumbAsset, detailAsset], publicId: 'service-photos/private/owner/shop/cand1' },
    'photoCleanupJobs/src': { status: 'pending', notBefore: '2000-01-01', publicId: 'service-photos/private/owner/shop/cand1', deliveryType: 'authenticated' },
  });
  const destroyed: string[] = [];
  const stub = mock.method(Cloudinary.prototype, 'destroy', async (asset: any) => {
    destroyed.push(asset.publicId);
    return { result: 'ok' };
  });
  try {
    await cleanupAssets(db.asStore(), new Cloudinary(env));
    assert.deepEqual(destroyed, [
      'service-photos/public/v1/thumbnail',
      'service-photos/public/v1/detail',
      'service-photos/private/owner/shop/cand1',
    ]);
    assert.equal(db.docs['servicePhotos/cand1'].status, 'deleted');
    assert.deepEqual(db.docs['servicePhotos/cand1'].publicAssets, []);
    assert.equal(db.docs['photoCleanupJobs/src'].status, 'done');
  } finally {
    stub.mock.restore();
  }
});

test('stale restored archivedProviders record does not block reserve or retain obsolete assets in cleanupAssets', async () => {
  const db = new MemoryStore({
    'archivedProviders/provider-sub1': { ownerId: 'owner', archiveStatus: 'restored', placePhoto: oldPhoto },
    'servicePhotos/cand1': { ownerId: 'owner', serviceId: 'provider-sub1', submissionId: 'sub1', candidateId: 'cand1', status: 'approved', approvedPhoto: oldPhoto, publicId: 'service-photos/private/owner/provider-sub1/cand1' },
    'photoCleanupJobs/src': { status: 'pending', notBefore: '2000-01-01', publicId: 'service-photos/private/owner/provider-sub1/cand1', deliveryType: 'authenticated' },
  });
  const reserved = await reserve(req({ serviceId: 'provider-sub1', submissionId: 'sub1' }), env, db.asStore(), 'owner');
  assert.ok(reserved.candidateId);
  const destroyed: string[] = [];
  const stub = mock.method(Cloudinary.prototype, 'destroy', async (asset: any) => {
    destroyed.push(asset.publicId);
    return { result: 'ok' };
  });
  try {
    await cleanupAssets(db.asStore(), new Cloudinary(env));
    assert.deepEqual(destroyed, ['service-photos/private/owner/provider-sub1/cand1']);
    assert.equal(db.docs['servicePhotos/cand1'].status, 'deleted');
  } finally {
    stub.mock.restore();
  }
});

test('cleanupService paginates delete jobs with cursor and preserves assets for active providers', async () => {
  const db = new MemoryStore({
    'providers/active-svc': { ownerId: 'owner' },
    'servicePhotos/c0': { ownerId: 'owner', serviceId: 'active-svc', candidateId: 'c0', status: 'approved', publicId: 'service-photos/private/owner/active-svc/c0', publicAssets: [{ publicId: 'service-photos/public/v1/detail', deliveryType: 'upload' }] },
    'servicePhotos/c1': { ownerId: 'owner', serviceId: 'deleted-svc', candidateId: 'c1', status: 'uploaded', publicId: 'service-photos/private/owner/deleted-svc/c1', publicAssets: [] },
    'servicePhotos/c2': { ownerId: 'owner', serviceId: 'deleted-svc', candidateId: 'c2', status: 'uploaded', publicId: 'service-photos/private/owner/deleted-svc/c2', publicAssets: [] },
    'servicePhotos/c3': { ownerId: 'owner', serviceId: 'deleted-svc', candidateId: 'c3', status: 'uploaded', publicId: 'service-photos/private/owner/deleted-svc/c3', publicAssets: [] },
    'servicePhotos/c4': { ownerId: 'owner', serviceId: 'deleted-svc', candidateId: 'c4', status: 'uploaded', publicId: 'service-photos/private/owner/deleted-svc/c4', publicAssets: [] },
    'photoServiceCleanupJobs/active-job': { id: 'active-job', providerId: 'active-svc', ownerId: 'owner', reason: 'delete', state: 'pending' },
    'photoServiceCleanupJobs/del-job': { id: 'del-job', providerId: 'deleted-svc', ownerId: 'owner', reason: 'delete', state: 'pending' },
  });
  const destroyed: string[] = [];
  const stub = mock.method(Cloudinary.prototype, 'destroy', async (asset: any) => {
    destroyed.push(asset.publicId);
    return { result: 'ok' };
  });
  try {
    await cleanupService(db.asStore(), new Cloudinary(env), { ...db.docs['photoServiceCleanupJobs/active-job'], id: 'active-job' });
    assert.deepEqual(destroyed, []);
    assert.equal(db.docs['servicePhotos/c0'].status, 'approved');
    assert.equal(db.docs['photoServiceCleanupJobs/active-job'].state, 'done');

    await cleanupService(db.asStore(), new Cloudinary(env), { ...db.docs['photoServiceCleanupJobs/del-job'], id: 'del-job' });
    assert.deepEqual(destroyed, [
      'service-photos/private/owner/deleted-svc/c1',
      'service-photos/private/owner/deleted-svc/c2',
      'service-photos/private/owner/deleted-svc/c3',
    ]);
    assert.equal(db.docs['photoServiceCleanupJobs/del-job'].state, 'pending');
    assert.equal(db.docs['photoServiceCleanupJobs/del-job'].cursor, 'c3');

    await cleanupService(db.asStore(), new Cloudinary(env), { ...db.docs['photoServiceCleanupJobs/del-job'], id: 'del-job' });
    assert.deepEqual(destroyed, [
      'service-photos/private/owner/deleted-svc/c1',
      'service-photos/private/owner/deleted-svc/c2',
      'service-photos/private/owner/deleted-svc/c3',
      'service-photos/private/owner/deleted-svc/c4',
    ]);
    assert.equal(db.docs['servicePhotos/c4'].status, 'deleted');
    assert.equal(db.docs['photoServiceCleanupJobs/del-job'].state, 'done');
    assert.equal(db.docs['photoServiceCleanupJobs/del-job'].cursor, null);
  } finally {
    stub.mock.restore();
  }
});

test('reconcileOrphans queues unreferenced assets older than 25h and skips recent or referenced assets', async () => {
  const oldIso = new Date(Date.now() - 26 * 3600000).toISOString();
  const freshIso = new Date(Date.now() - 2 * 3600000).toISOString();
  const db = new MemoryStore({
    'providers/shop': { ownerId: 'owner', placePhoto: oldPhoto },
    'requestSlots/shop': { ownerId: 'owner', requestId: 'sub1' },
    'serviceRequests/sub1': { ownerId: 'owner', providerId: 'shop', status: 'pending', photoReviewStatus: 'pending', photoChange: { action: 'replace', candidateId: 'activeCand' } },
    'servicePhotos/activeCand': { ownerId: 'owner', serviceId: 'shop', submissionId: 'sub1', candidateId: 'activeCand', status: 'uploaded', publicId: 'service-photos/private/owner/shop/activeCand' },
  });
  const stub = mock.method(Cloudinary.prototype, 'listResources', async () => ({
    resources: [
      { public_id: 'service-photos/private/owner/shop/activeCand', created_at: oldIso },
      { public_id: 'service-photos/private/owner/shop/freshCand', created_at: freshIso },
      { public_id: 'service-photos/private/owner/shop/orphanCand', created_at: oldIso },
    ],
  }));
  try {
    await reconcileOrphans(db.asStore(), new Cloudinary(env));
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_shop_activeCand_authenticated'], undefined);
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_shop_freshCand_authenticated'], undefined);
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_shop_orphanCand_authenticated'].reason, 'orphan-reconcile');
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_shop_orphanCand_authenticated'].status, 'pending');
    assert.equal(db.docs['photoSettings/reconcileCursor'].deliveryType, 'upload');
  } finally {
    stub.mock.restore();
  }
});

test('Cloudinary.derivatives enforces exact 80KB thumbnail and 300KB detail size limits', async () => {
  const cloud = new Cloudinary(env);
  const fetchStub = mock.method(cloud, 'privateBytes', async (_id: string, transform: string) => {
    if (transform.includes('w_480')) return new Uint8Array(90_000);
    if (transform.includes('w_400')) return new Uint8Array(60_000);
    if (transform.includes('q_82')) return new Uint8Array(320_000);
    return new Uint8Array(250_000);
  });
  const uploadStub = mock.method(cloud, 'upload', async (publicId: string, bytes: Uint8Array, _type: 'authenticated' | 'upload', maxBytes = 500_000) => {
    assert.ok(bytes.byteLength <= maxBytes);
    return {
      public_id: publicId,
      secure_url: `https://res.cloudinary.com/test/image/upload/${publicId}.jpg`,
      width: publicId.endsWith('thumbnail') ? 400 : 1280,
      height: publicId.endsWith('thumbnail') ? 300 : 960,
      bytes: bytes.byteLength,
    };
  });
  try {
    const result = await cloud.derivatives('private/source', 'v99');
    assert.equal(result.photo.version, 'v99');
    assert.equal(uploadStub.mock.calls[0].arguments[3], 80_000);
    assert.equal(uploadStub.mock.calls[1].arguments[3], 300_000);
  } finally {
    fetchStub.mock.restore();
    uploadStub.mock.restore();
  }
});

test('restorePhoto enforces processing pause while retaining private source during cleanup and reconcile, and allows removals while paused', async () => {
  const pausedEnv: Env = { ...env, UPLOADS_ENABLED: 'false' };
  const oldIso = new Date(Date.now() - 26 * 3600000).toISOString();
  const db = new MemoryStore({
    'photoSettings/control': { uploadsEnabled: false },
    'providers/shop': { ownerId: 'owner' },
    'archivedProviders/shop': {
      ownerId: 'owner',
      archiveStatus: 'restored',
      placePhoto: oldPhoto,
    },
    'servicePhotos/cand1': {
      ownerId: 'owner',
      serviceId: 'shop',
      submissionId: 'old-sub',
      candidateId: 'cand1',
      status: 'approved',
      approvedPhoto: oldPhoto,
      publicId: 'service-photos/private/owner/shop/cand1',
    },
    'photoCleanupJobs/src': {
      status: 'pending',
      notBefore: '2000-01-01',
      publicId: 'service-photos/private/owner/shop/cand1',
      deliveryType: 'authenticated',
    },
  });

  const derivStub = mock.method(
    Cloudinary.prototype,
    'derivatives',
    async () => ({
      photo: { ...oldPhoto, version: 'restored-v2' },
      assets: [
        {
          publicId: 'service-photos/public/restored-v2/thumbnail',
          deliveryType: 'upload' as const,
        },
      ],
    }),
  );
  const destroyStub = mock.method(Cloudinary.prototype, 'destroy', async () => {
    throw new Error('Must not destroy private source awaiting paused restore');
  });
  const listStub = mock.method(
    Cloudinary.prototype,
    'listResources',
    async () => ({
      resources: [
        {
          public_id: 'service-photos/private/owner/shop/cand1',
          created_at: oldIso,
        },
      ],
    }),
  );

  try {
    await assert.rejects(
      restorePhoto(env, db.asStore(), 'shop'),
      (error) => error instanceof HttpError && error.status === 503,
    );
    await assert.rejects(
      restorePhoto(pausedEnv, { ...db.asStore(), get: async (p: string) => (p === 'photoSettings/control' ? null : db.get(p)) } as unknown as Store, 'shop'),
      (error) => error instanceof HttpError && error.status === 503,
    );
    assert.equal(derivStub.mock.callCount(), 0);
    assert.equal(
      Object.keys(db.docs).some((key) =>
        db.docs[key]?.reason === 'failed-restoration',
      ),
      false,
    );

    // Source remains protected during cleanupAssets and reconcileOrphans while restore awaits processing resume.
    await cleanupAssets(db.asStore(), new Cloudinary(env));
    assert.equal(destroyStub.mock.callCount(), 0);
    assert.ok(db.docs['photoCleanupJobs/src'].notBefore > new Date().toISOString());

    await reconcileOrphans(db.asStore(), new Cloudinary(env));
    assert.equal(
      db.docs[
        'photoCleanupJobs/service-photos_private_owner_shop_cand1_authenticated'
      ],
      undefined,
    );

    // Lifting pause lets restorePhoto generate derivatives cleanly.
    db.docs['photoSettings/control'] = { uploadsEnabled: true };
    const restored = await restorePhoto(env, db.asStore(), 'shop');
    assert.equal(restored.placePhoto.version, 'restored-v2');
    assert.equal(derivStub.mock.callCount(), 1);

    // Explicit removal (placePhoto: null) never regenerates archived photo even if restored earlier.
    db.docs['providers/shop'].placePhoto = null;
    const explicitRemoved = await restorePhoto(env, db.asStore(), 'shop');
    assert.equal(explicitRemoved.placePhoto, null);
    assert.equal(derivStub.mock.callCount(), 1);

    // Paused control blocks replace approval (503) while still allowing remove approval.
    db.docs['photoSettings/control'] = { uploadsEnabled: false };
    const replaceDb = reviewDb('replace');
    replaceDb.docs['photoSettings/control'] = { uploadsEnabled: false };
    await assert.rejects(
      reviewPhoto(
        req({ decision: 'approved' }),
        env,
        replaceDb.asStore(),
        'submission',
        'admin',
      ),
      (error) => error instanceof HttpError && error.status === 503,
    );

    const removeDb = reviewDb('remove');
    removeDb.docs['photoSettings/control'] = { uploadsEnabled: false };
    const removed = await reviewPhoto(
      req({ decision: 'approved' }),
      env,
      removeDb.asStore(),
      'submission',
      'admin',
    );
    assert.equal(removed.photoReviewStatus, 'approved');
    assert.equal(removed.approvedPlacePhoto, null);
  } finally {
    derivStub.mock.restore();
    destroyStub.mock.restore();
    listStub.mock.restore();
  }
});

test('deleteAccount rejects admins and stale authentication without modifying records', async () => {
  const db = new MemoryStore({
    'users/admin1': { displayName: 'مشرف', role: 'admin' },
    'users/owner': { displayName: 'صاحب خدمة' },
    'providers/p1': { ownerId: 'owner' },
  });
  const freshAuthTime = Math.floor(Date.now() / 1000);
  await assert.rejects(
    deleteAccount(env, db.asStore(), { uid: 'owner', admin: true, authTime: freshAuthTime }),
    (error) => error instanceof HttpError && error.status === 403,
  );
  await assert.rejects(
    deleteAccount(env, db.asStore(), { uid: 'admin1', admin: false, authTime: freshAuthTime }),
    (error) => error instanceof HttpError && error.status === 403,
  );
  await assert.rejects(
    deleteAccount(env, db.asStore(), { uid: 'owner', admin: false, authTime: freshAuthTime - 600 }),
    (error) => error instanceof HttpError && error.status === 401 && error.message === 'Recent login required',
  );
  assert.ok(db.docs['users/owner']);
  assert.ok(db.docs['providers/p1']);
  assert.ok(db.docs['users/admin1']);
});

test('deleteAccount removes all owned records and photos even when uploads are disabled while preserving other users data', async () => {
  const pausedEnv: Env = {
    ...env,
    UPLOADS_ENABLED: 'false',
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
  };
  const db = new MemoryStore({
    'photoSettings/control': { uploadsEnabled: false },
    'users/owner': { displayName: 'أحمد' },
    'users/other': { displayName: 'سارة' },
    'serviceQuotas/owner': { serviceIds: ['p1'] },
    'serviceQuotas/other': { serviceIds: ['p-other'] },
    'photoUploadQuotas/owner': { day: '2026-11-19', attempts: 2 },
    'providers/p1': { ownerId: 'owner', placePhoto: oldPhoto },
    'providers/p-other': { ownerId: 'other' },
    'archivedProviders/a1': { ownerId: 'owner', archiveStatus: 'unpublished' },
    'archivedProviders/a-other': { ownerId: 'other', archiveStatus: 'unpublished' },
    'photoUploadSlots/p1': { ownerId: 'owner', candidateId: 'cand1' },
    'requestSlots/p1': { ownerId: 'owner', requestId: 'r1' },
    'serviceRequests/r1': { ownerId: 'owner', providerId: 'p1', status: 'approved' },
    'serviceRequests/r1/scheduleValidation/0': { ownerId: 'owner' },
    'serviceRequests/r1/scheduleValidation/1': { ownerId: 'owner' },
    'serviceRequests/r1/scheduleValidation/2': { ownerId: 'owner' },
    'serviceRequests/r1/scheduleValidation/3': { ownerId: 'owner' },
    'serviceRequests/r-other': { ownerId: 'other', providerId: 'p-other', status: 'pending' },
    'reports/rep1': { reporterId: 'owner', providerId: 'p-other', reason: 'بلاغ' },
    'reports/rep-other': { reporterId: 'other', providerId: 'p1', reason: 'بلاغ من غيره' },
    'serviceClaims/p-other_owner': { claimantId: 'owner', providerId: 'p-other', status: 'pending' },
    'serviceClaims/p1_stranger': { claimantId: 'stranger', providerId: 'p1', status: 'pending' },
    'serviceClaims/p-other_stranger': { claimantId: 'stranger', providerId: 'p-other', status: 'pending' },
    'supportRequests/sup1': { ownerId: 'owner', kind: 'support', message: 'مساعدة' },
    'supportRequests/sup-other': { ownerId: 'other', kind: 'support', message: 'أخرى' },
    'servicePhotos/cand1': {
      ownerId: 'owner',
      serviceId: 'p1',
      candidateId: 'cand1',
      status: 'approved',
      publicId: 'service-photos/private/owner/p1/cand1',
      approvedPhoto: oldPhoto,
      publicAssets: [
        { publicId: 'service-photos/public/old/thumbnail', deliveryType: 'upload' },
        { publicId: 'service-photos/public/old/detail', deliveryType: 'upload' },
      ],
    },
    'servicePhotos/cand-other': {
      ownerId: 'other',
      serviceId: 'p-other',
      candidateId: 'cand-other',
      status: 'uploaded',
      publicId: 'service-photos/private/other/p-other/cand-other',
    },
    'photoServiceCleanupJobs/job1': { ownerId: 'owner', providerId: 'p1', reason: 'unpublish', state: 'pending' },
  });
  const destroyed: string[] = [];
  const stub = mock.method(Cloudinary.prototype, 'destroy', async (asset: any) => {
    destroyed.push(asset.publicId);
    return { result: 'ok' };
  });
  try {
    const result = await deleteAccount(pausedEnv, db.asStore(), {
      uid: 'owner',
      admin: false,
      authTime: Math.floor(Date.now() / 1000),
    });
    assert.deepEqual(result, {
      deleted: true,
      hasMore: false,
      deletedProviderIds: ['p1'],
    });
    assert.deepEqual(destroyed.sort(), [
      'service-photos/private/owner/p1/cand1',
      'service-photos/public/old/detail',
      'service-photos/public/old/thumbnail',
    ]);
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_p1_cand1_authenticated'].status, 'done');
    assert.equal(db.docs['photoCleanupJobs/service-photos_public_old_thumbnail_upload'].status, 'done');
    assert.equal(db.docs['photoCleanupJobs/service-photos_public_old_detail_upload'].status, 'done');

    for (const deletedPath of [
      'users/owner',
      'serviceQuotas/owner',
      'photoUploadQuotas/owner',
      'providers/p1',
      'archivedProviders/a1',
      'photoUploadSlots/p1',
      'requestSlots/p1',
      'serviceRequests/r1',
      'serviceRequests/r1/scheduleValidation/0',
      'serviceRequests/r1/scheduleValidation/3',
      'reports/rep1',
      'serviceClaims/p-other_owner',
      'serviceClaims/p1_stranger',
      'supportRequests/sup1',
      'servicePhotos/cand1',
      'photoServiceCleanupJobs/job1',
    ]) {
      assert.equal(db.docs[deletedPath], undefined, `${deletedPath} should be deleted`);
    }

    for (const preservedPath of [
      'users/other',
      'serviceQuotas/other',
      'providers/p-other',
      'archivedProviders/a-other',
      'serviceRequests/r-other',
      'reports/rep-other',
      'serviceClaims/p-other_stranger',
      'supportRequests/sup-other',
      'servicePhotos/cand-other',
    ]) {
      assert.ok(db.docs[preservedPath], `${preservedPath} should be preserved`);
    }

    // Idempotent second call when nothing remains
    const repeat = await deleteAccount(pausedEnv, db.asStore(), {
      uid: 'owner',
      admin: false,
      authTime: Math.floor(Date.now() / 1000),
    });
    assert.deepEqual(repeat, { deleted: true, hasMore: false, deletedProviderIds: [] });
  } finally {
    stub.mock.restore();
  }
});

test('deleteAccount caps immediate Cloudinary destroys at 6, leaves failed/overflow pending, and paginates multi-pass deletion', async () => {
  const cloudEnv: Env = {
    ...env,
    CLOUDINARY_API_KEY: 'key',
    CLOUDINARY_API_SECRET: 'secret',
  };
  const docs: Record<string, Doc> = {
    'users/owner': { displayName: 'أحمد' },
    'serviceQuotas/owner': { serviceIds: [] },
    'photoUploadQuotas/owner': { day: '2026-11-19', attempts: 1 },
  };
  for (let i = 0; i < 12; i += 1) {
    docs[`providers/p${String(i).padStart(2, '0')}`] = { ownerId: 'owner' };
  }
  for (let i = 0; i < 8; i += 1) {
    docs[`servicePhotos/c${i}`] = {
      ownerId: 'owner',
      serviceId: 'p00',
      candidateId: `c${i}`,
      status: 'uploaded',
      publicId: `service-photos/private/owner/p00/c${i}`,
    };
  }
  const db = new MemoryStore(docs);
  let calls = 0;
  const stub = mock.method(Cloudinary.prototype, 'destroy', async () => {
    calls += 1;
    if (calls === 2) throw new Error('cloudinary transient error');
    return { result: 'ok' };
  });
  try {
    const authTime = Math.floor(Date.now() / 1000);
    const pass1 = await deleteAccount(cloudEnv, db.asStore(), { uid: 'owner', admin: false, authTime });
    assert.equal(pass1.deleted, false);
    assert.equal(pass1.hasMore, true);
    assert.equal(pass1.deletedProviderIds.length, 10);
    assert.ok(db.docs['users/owner'], 'user profile retained until final pass');
    assert.ok(db.docs['serviceQuotas/owner']);
    assert.equal(calls, 6);
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_p00_c0_authenticated'].status, 'done');
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_p00_c1_authenticated'].status, 'pending');
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_p00_c6_authenticated'].status, 'pending');
    assert.equal(db.docs['photoCleanupJobs/service-photos_private_owner_p00_c7_authenticated'].status, 'pending');

    const pass2 = await deleteAccount(cloudEnv, db.asStore(), { uid: 'owner', admin: false, authTime });
    assert.equal(pass2.deleted, true);
    assert.equal(pass2.hasMore, false);
    assert.equal(pass2.deletedProviderIds.length, 2);
    assert.equal(db.docs['users/owner'], undefined);
    assert.equal(db.docs['serviceQuotas/owner'], undefined);
    assert.equal(db.docs['photoUploadQuotas/owner'], undefined);
  } finally {
    stub.mock.restore();
  }
});

test('rejected create can upload on resubmission with its original service ID', async () => {
  const db = new MemoryStore({
    'requestSlots/provider-original': { ownerId: 'owner', requestId: 'original' },
    'serviceRequests/original': { ownerId: 'owner', providerId: 'provider-original', type: 'create', status: 'rejected' },
  });
  const result = await reserve(req({ serviceId: 'provider-original', submissionId: 'retry' }), env, db.asStore(), 'owner');
  assert.ok(result.candidateId);
  assert.equal(db.docs[`servicePhotos/${result.candidateId}`].ownerId, 'owner');
  assert.equal(db.docs[`servicePhotos/${result.candidateId}`].submissionId, 'retry');
});

test('rejected-create retry cannot bypass ownership, service identity or pending review', async () => {
  for (const override of [{ ownerId: 'other' }, { providerId: 'different' }, { status: 'pending' }, { type: 'update' }]) {
    const db = new MemoryStore({
      'requestSlots/provider-original': { ownerId: 'owner', requestId: 'original' },
      'serviceRequests/original': { ownerId: 'owner', providerId: 'provider-original', type: 'create', status: 'rejected', ...override },
    });
    await assert.rejects(reserve(req({ serviceId: 'provider-original', submissionId: 'retry' }), env, db.asStore(), 'owner'), e => e instanceof HttpError && e.status === 403);
    assert.equal(db.docs['photoUploadQuotas/owner'], undefined);
  }
});

test('owner permanently deletes only pending or rejected never-published services', async () => {
  for (const status of ['pending', 'rejected']) {
    const db = new MemoryStore({
      'requestSlots/shop': { ownerId: 'owner', requestId: 'r1' },
      'serviceRequests/r1': { ownerId: 'owner', providerId: 'shop', type: 'create', status },
      'serviceRequests/r1/scheduleValidation/0': { ownerId: 'owner' },
    });
    await deleteUnpublishedService(db.asStore(), 'shop', 'owner');
    assert.equal(db.docs['serviceRequests/r1'], undefined);
    assert.equal(db.docs['requestSlots/shop'], undefined);
    assert.equal(db.docs['serviceRequests/r1/scheduleValidation/0'], undefined);
    assert.equal(db.docs['photoServiceCleanupJobs/withdraw-shop'].state, 'pending');
    await deleteUnpublishedService(db.asStore(), 'shop', 'owner');
  }
});
test('withdrawal rejects strangers, approved requests, published and archived services', async () => {
  const base = {
    'requestSlots/shop': { ownerId: 'owner', requestId: 'r1' },
    'serviceRequests/r1': { ownerId: 'owner', providerId: 'shop', type: 'create', status: 'pending' },
  };
  await assert.rejects(deleteUnpublishedService(new MemoryStore(base).asStore(), 'shop', 'stranger'));
  for (const extra of [
    { 'providers/shop': { ownerId: 'owner' } },
    { 'archivedProviders/shop': { ownerId: 'owner' } },
    { 'serviceRequests/r1': { ...base['serviceRequests/r1'], status: 'approved' } },
  ]) {
    const db = new MemoryStore({ ...base, ...extra });
    await assert.rejects(deleteUnpublishedService(db.asStore(), 'shop', 'owner'));
    assert.ok(db.docs['serviceRequests/r1']);
  }
});

test('admin can reject a superseded photo without changing the newer service or request', async () => {
  const db = reviewDb();
  db.docs['serviceRequests/submission'].status = 'rejected';
  db.docs['requestSlots/shop'].requestId = 'newer';
  db.docs['serviceRequests/newer'] = { ownerId: 'owner', status: 'approved' };
  db.docs['providers/shop'].placePhoto = { ...oldPhoto, version: 'newer' };
  const before = structuredClone(db.docs);
  await reviewPhoto(req({ decision: 'rejected', reason: 'Superseded QA request' }), env, db.asStore(), 'submission', 'admin');
  assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus, 'rejected');
  assert.equal(db.docs['serviceRequests/submission'].photoReviewedBy, 'admin');
  assert.equal(db.docs['servicePhotos/candidate'].status, 'rejected');
  for (const path of ['providers/shop', 'requestSlots/shop', 'serviceRequests/newer'])
    assert.deepEqual(db.docs[path], before[path]);
});

test('superseded photo approval remains blocked and missing candidates do not trap rejection', async () => {
  const db = reviewDb();
  db.docs['requestSlots/shop'].requestId = 'newer';
  await assert.rejects(reviewPhoto(req({ decision: 'approved' }), env, db.asStore(), 'submission', 'admin'), conflict);
  delete db.docs['servicePhotos/candidate'];
  await reviewPhoto(req({ decision: 'rejected', reason: 'Photo no longer available' }), env, db.asStore(), 'submission', 'admin');
  assert.equal(db.docs['serviceRequests/submission'].photoReviewStatus, 'rejected');
  assert.deepEqual(db.docs['providers/shop'].placePhoto, oldPhoto);
});

test('rejecting obsolete photos preserves newer upload slots and requires no Cloudinary operation', async () => {
  const db = reviewDb();
  db.docs['requestSlots/shop'].requestId = 'newer';
  db.docs['photoUploadSlots/shop'] = { candidateId: 'new-candidate', expiresAt: '2999-01-01' };
  const before = structuredClone(db.docs['photoUploadSlots/shop']);
  const stub = mock.method(Cloudinary.prototype, 'derivatives', async () => { throw new Error('Must not publish'); });
  try {
    await reviewPhoto(req({ decision: 'rejected', reason: 'Obsolete photo' }), { ...env, UPLOADS_ENABLED: 'false' }, db.asStore(), 'submission', 'admin');
    assert.deepEqual(db.docs['photoUploadSlots/shop'], before);
    assert.equal(stub.mock.callCount(), 0);
    assert.ok(Date.parse(db.docs['photoCleanupJobs/private_source_authenticated'].notBefore) >= Date.now() + 6 * 86400000);
  } finally { stub.mock.restore(); }
});

test('photo rejection preserves active review locks and foreign candidate records', async () => {
  for (const locked of [true, false]) {
    const db = reviewDb();
    if (locked) db.docs['photoReviewLocks/submission'] = { token: 'running', expiresAt: '2999-01-01' };
    else db.docs['servicePhotos/candidate'].submissionId = 'other-request';
    const before = structuredClone(db.docs);
    await assert.rejects(reviewPhoto(req({ decision: 'rejected', reason: 'QA rejection' }), env, db.asStore(), 'submission', 'admin'), conflict);
    assert.deepEqual(db.docs, before);
  }
});


test('gallery reservation validates bounded counts without writes and reserves all private assets', async () => {
  for (const photoCount of [0, 4, 5, 1.5, '2', null]) {
    const db = new MemoryStore({'providers/shop': {ownerId: 'owner'}});
    await assert.rejects(reserve(req({serviceId:'shop',submissionId:'s',photoCount}),env,db.asStore(),'owner'), e => e instanceof HttpError && e.status === 400);
    assert.equal(Object.keys(db.docs).length,1);
  }
  const db = new MemoryStore({'providers/shop': {ownerId:'owner'}});
  const {candidateId} = await reserve(req({serviceId:'shop',submissionId:'s',photoCount:3}),env,db.asStore(),'owner');
  assert.equal(db.docs[`servicePhotos/${candidateId}`].photoCount,3);
  assert.equal(Object.keys(db.docs).filter(p=>p.startsWith('photoCleanupJobs/')).length,3);
});
test('gallery upload enforces owner, bounds and sequential completion; removal queues every source', async () => {
  const db = new MemoryStore({'providers/shop':{ownerId:'owner'}});
  const {candidateId} = await reserve(req({serviceId:'shop',submissionId:'s',photoCount:2}),env,db.asStore(),'owner');
  const bytes = new Uint8Array([255,216,255,192,0,17,8,1,224,2,128,3,1,0,0,2,0,0,3,0,0,255,217]);
  const request = (index:number)=>new Request(`https://worker.test?index=${index}`,{method:'PUT',headers:{'content-type':'image/jpeg'},body:bytes});
  const uploaded:string[]=[];
  const stub=mock.method(Cloudinary.prototype,'upload',async(publicId:string)=>{uploaded.push(publicId);return {width:640,height:480,bytes:23,secure_url:'https://example.test/photo'};});
  try {
    await assert.rejects(upload(request(0),env,db.asStore(),'stranger',candidateId),e=>e instanceof HttpError && e.status===404);
    await assert.rejects(upload(request(2),env,db.asStore(),'owner',candidateId),e=>e instanceof HttpError && e.status===400);
    await assert.rejects(upload(request(3),env,db.asStore(),'owner',candidateId),e=>e instanceof HttpError && e.status===400);
    await assert.rejects(upload(request(1),env,db.asStore(),'owner',candidateId),conflict);
    const first=await upload(request(0),env,db.asStore(),'owner',candidateId);
    assert.equal(first.status,'reserved');
    await assert.rejects(upload(request(0),env,db.asStore(),'owner',candidateId),conflict);
    const last=await upload(request(1),env,db.asStore(),'owner',candidateId);
    assert.equal(last.status,'uploaded');
    assert.equal(db.docs[`servicePhotos/${candidateId}`].photos.length,2);
    assert.equal(uploaded[1],`${uploaded[0]}-1`);
    await remove(db.asStore(),'owner',candidateId);
    const jobs=Object.values(db.docs).filter(d=>d.reason==='owner-removed');
    assert.equal(jobs.length,2);
  } finally {stub.mock.restore();}
});
test('gallery approval publishes all images atomically and validates declared review count', async () => {
  const db=reviewDb();
  db.docs['servicePhotos/candidate'].photoCount=3;
  await assert.rejects(reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin'),conflict);
  db.docs['serviceRequests/submission'].photoChange.photoCount=3;
  const sources:string[]=[];
  const stub=mock.method(Cloudinary.prototype,'derivatives',async(source:string,version:string)=>{sources.push(source);return {photo:{...oldPhoto,version},assets:[]};});
  try {
    await reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin');
    const photo=db.docs['providers/shop'].placePhoto;
    assert.equal(photo.gallery.length,2);
    assert.equal(photo.gallery[0].version,`${photo.version}-1`);
    assert.equal(photo.gallery[1].gallery,undefined);
    assert.deepEqual(sources,['private/source','private/source-1','private/source-2']);
  } finally {stub.mock.restore();}
});
test('failed gallery derivatives leave every partial public output queued without publishing', async () => {
  const db=reviewDb();
  db.docs['servicePhotos/candidate'].photoCount=3;
  db.docs['serviceRequests/submission'].photoChange.photoCount=3;
  let calls=0;
  const stub=mock.method(Cloudinary.prototype,'derivatives',async(_source:string,version:string)=>{if(++calls===2)throw new Error('failed derivative');return {photo:{...oldPhoto,version},assets:[]};});
  try {
    await assert.rejects(reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin'),/failed derivative/);
    assert.deepEqual(db.docs['providers/shop'].placePhoto,oldPhoto);
    assert.equal(Object.values(db.docs).filter(d=>d.reason==='failed-publication').length,6);
    assert.equal(db.docs['servicePhotos/candidate'].status,'uploaded');
  } finally {stub.mock.restore();}
});
test('gallery account deletion queues all private and public assets', async () => {
  const db=new MemoryStore({'servicePhotos/c':{ownerId:'owner',status:'approved',publicId:'private/c',photoCount:3,approvedPhoto:{...oldPhoto,gallery:[{...oldPhoto,version:'old-1'},{...oldPhoto,version:'old-2'}]}}});
  await deleteAccount({...env,CLOUDINARY_CLOUD_NAME:''},db.asStore(),{uid:'owner',admin:false,authTime:Math.floor(Date.now()/1000)});
  assert.equal(Object.values(db.docs).filter(d=>d.reason==='account-delete').length,9);
});

test('gallery archive restoration republishes every image and unpublish preserves all private sources', async () => {
  const original={...oldPhoto,gallery:[{...oldPhoto,version:'old-1'}]};
  const db=new MemoryStore({
    'providers/shop':{ownerId:'owner'},
    'archivedProviders/shop':{ownerId:'owner',archiveStatus:'restored',placePhoto:original},
    'servicePhotos/candidate':{ownerId:'owner',serviceId:'shop',submissionId:'s',status:'approved',publicId:'private/source',photoCount:2,approvedPhoto:original},
  });
  const derivatives=mock.method(Cloudinary.prototype,'derivatives',async(_source:string,version:string)=>({photo:{...oldPhoto,version},assets:[{publicId:`service-photos/public/${version}/detail`,deliveryType:'upload' as const}]}));
  const destroyed:string[]=[];
  const destroy=mock.method(Cloudinary.prototype,'destroy',async(asset:any)=>{destroyed.push(asset.publicId);return {};});
  try {
    const result=await restorePhoto(env,db.asStore(),'shop');
    assert.equal(result.placePhoto.gallery.length,1);
    delete db.docs['providers/shop'];
    db.docs['archivedProviders/shop'].archiveStatus='unpublished';
    await cleanupService(db.asStore(),new Cloudinary(env),{id:'job',providerId:'shop',ownerId:'owner',reason:'unpublish'});
    assert.equal(destroyed.length,2);
    assert.ok(destroyed.every(value=>value.startsWith('service-photos/public/')));
    await cleanupService(db.asStore(),new Cloudinary(env),{id:'delete-job',providerId:'shop',ownerId:'owner',reason:'delete'});
    assert.deepEqual(destroyed.slice(-2),['private/source','private/source-1']);
  } finally {derivatives.mock.restore();destroy.mock.restore();}
});

test('partial gallery upload failure can be removed and all three sources remain queued', async () => {
  const db=new MemoryStore({'providers/shop':{ownerId:'owner'}});
  const {candidateId}=await reserve(req({serviceId:'shop',submissionId:'s',photoCount:3}),env,db.asStore(),'owner');
  const bytes=new Uint8Array([255,216,255,192,0,17,8,1,224,2,128,3,1,0,0,2,0,0,3,0,0,255,217]);
  const request=(index:number)=>new Request(`https://worker.test?index=${index}`,{method:'PUT',headers:{'content-type':'image/jpeg'},body:bytes});
  let count=0;
  const stub=mock.method(Cloudinary.prototype,'upload',async()=>{if(++count===2)throw new Error('upload failed');return {width:640,height:480,bytes:23,secure_url:'https://example.test/image'};});
  try {
    await upload(request(0),env,db.asStore(),'owner',candidateId);
    await assert.rejects(upload(request(1),env,db.asStore(),'owner',candidateId),/upload failed/);
    assert.equal(db.docs[`servicePhotos/${candidateId}`].status,'uploading');
    await remove(db.asStore(),'owner',candidateId);
    assert.equal(db.docs[`servicePhotos/${candidateId}`].status,'deleted');
    assert.equal(Object.values(db.docs).filter(d=>d.reason==='owner-removed').length,3);
    assert.equal(db.docs['photoUploadQuotas/owner'].attempts,1);
  } finally {stub.mock.restore();}
});
test('three-photo approval registers six cleanup jobs before its first external derivative', async () => {
  const db=reviewDb();
  db.docs['servicePhotos/candidate'].photoCount=3;
  db.docs['serviceRequests/submission'].photoChange.photoCount=3;
  const stub=mock.method(Cloudinary.prototype,'derivatives',async()=>{
    assert.equal(Object.values(db.docs).filter(d=>d.reason==='failed-publication').length,6);
    throw new Error('stop before publication');
  });
  try {await assert.rejects(reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin'),/stop before publication/);}
  finally {stub.mock.restore();}
});
test('admin direct publication rejects a tampered out-of-range candidate count', async () => {
  const db=reviewDb();
  db.docs['servicePhotos/candidate'].photoCount=4;
  await assert.rejects(applyServicePhoto(req({action:'replace',candidateId:'candidate',expectedPhotoVersion:'old'}),env,db.asStore(),'shop','admin'),conflict);
  assert.deepEqual(db.docs['providers/shop'].placePhoto,oldPhoto);
  assert.equal(Object.values(db.docs).filter(d=>d.reason==='failed-publication').length,0);
});

test('gallery derivatives bound each image to six calls and preserve strict size caps and full detail framing', async () => {
  const cloud=new Cloudinary(env);
  const transformations:string[]=[];
  const privateBytes=mock.method(cloud,'privateBytes',async(_source:string,transform:string)=>{
    transformations.push(transform);
    return new Uint8Array(transform.includes('q_75')?80001:transform.includes('q_82')?300001:100);
  });
  const uploads:{limit:number,bytes:number}[]=[];
  const upload=mock.method(cloud,'upload',async(_id:string,bytes:Uint8Array,_type:string,limit:number)=>{
    uploads.push({limit,bytes:bytes.length});
    return {width:800,height:600,bytes:bytes.length,secure_url:'https://example.test/image'};
  });
  try {
    await cloud.derivatives('private/source','version',true);
    assert.equal(transformations.length+uploads.length,6);
    assert.deepEqual(transformations,[
      'c_fill,w_480,h_360,g_center/f_jpg,q_75',
      'c_fill,w_240,h_180,g_center/f_jpg,q_40',
      'c_limit,w_1280,h_1280/f_jpg,q_82',
      'c_limit,w_800,h_800/f_jpg,q_45',
    ]);
    assert.deepEqual(uploads.map(entry=>entry.limit),[80000,300000]);
    assert.ok(uploads.every(entry=>entry.bytes<=entry.limit));
  } finally {privateBytes.mock.restore();upload.mock.restore();}
});
test('gallery derivatives reject an oversized fallback after two calls and clean failed uploads within eight calls', async () => {
  const cloud=new Cloudinary(env);
  let reads=0,uploads=0,destroys=0;
  let oversized=true;
  const privateBytes=mock.method(cloud,'privateBytes',async(_source:string,transform:string)=>{
    reads++;
    return new Uint8Array(oversized?500000:transform.includes('q_75')?80001:transform.includes('q_82')?300001:100);
  });
  const upload=mock.method(cloud,'upload',async()=>{if(++uploads===2)throw new Error('second output failed');return {width:800,height:600,bytes:100,secure_url:'https://example.test/image'};});
  const destroy=mock.method(cloud,'destroy',async()=>{destroys++;return {};});
  try {
    await assert.rejects(cloud.derivatives('private/source','version',true),e=>e instanceof HttpError&&e.status===422);
    assert.equal(reads,2);
    assert.equal(uploads,0);
    oversized=false;reads=0;
    await assert.rejects(cloud.derivatives('private/source','version',true),/second output failed/);
    assert.equal(reads+uploads+destroys,8);
    assert.equal(destroys,2);
  } finally {privateBytes.mock.restore();upload.mock.restore();destroy.mock.restore();}
});
test('three-photo review uses gallery fitting mode while legacy single-photo review retains original mode', async () => {
  for(const count of [1,3]) {
    const db=reviewDb();
    db.docs['servicePhotos/candidate'].photoCount=count;
    db.docs['serviceRequests/submission'].photoChange.photoCount=count;
    const modes:boolean[]=[];
    const stub=mock.method(Cloudinary.prototype,'derivatives',async(_source:string,version:string,mode=false)=>{modes.push(mode);return {photo:{...oldPhoto,version},assets:[]};});
    try {await reviewPhoto(req({decision:'approved'}),env,db.asStore(),'submission','admin');assert.deepEqual(modes,Array(count).fill(count>1));}
    finally {stub.mock.restore();}
  }
});
