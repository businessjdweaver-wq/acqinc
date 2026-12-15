const {test}=require('node:test');
const assert=require('node:assert/strict');
const {
 isStudioUnityBundle,validateStudioUnityBundle,decodeUnityMiniatureTexture
}=require('./studio-miniature-unity.js');

function bundle({name='CAB-abcd',expanded=8,blockType=0,dictionary=0,format=6,
 version=format===8?'6000.0.62f1':'2019.1.0f2',flags=format===8?0x240:0x40}={}){
 const prefix=Buffer.from('UnityFS\0\0\0\0\0'+'5.x.x\0'+version+'\0');
 prefix.writeUInt32BE(format,8);
 const info=Buffer.alloc(55+name.length);
 info.writeUInt32BE(1,16);
 info.writeUInt32BE(expanded,20);
 info.writeUInt32BE(8,24);
 info.writeUInt16BE(blockType,28);
 info.writeUInt32BE(1,30);
 info.writeBigUInt64BE(8n,42);
 info.write(name,54);
 const header=Buffer.alloc(20);
 header.writeUInt32BE(info.length,8);
 header.writeUInt32BE(info.length,12);
 header.writeUInt32BE(flags,16);
 const block=Buffer.alloc(8);
 block.writeUInt32LE(dictionary,1);
 const headerPadding=Buffer.alloc(format===8?(-(prefix.length+header.length))&15:0);
 const infoAtEnd=(flags&128)!==0;
 const beforeData=prefix.length+header.length+headerPadding.length+(infoAtEnd?0:info.length);
 const dataPadding=Buffer.alloc(flags&512?(-beforeData)&15:0);
 header.writeBigUInt64BE(BigInt(beforeData+dataPadding.length+block.length+(infoAtEnd?info.length:0)));
 return Buffer.concat([prefix,header,headerPadding,...(infoAtEnd?[dataPadding,block,info]:[info,dataPadding,block])]);
}
const unneeded=()=>assert.fail('Metadata is uncompressed');

test('accepts bounded UnityFS archive metadata and rejects other signatures',()=>{
 const valid=bundle();
 assert.equal(isStudioUnityBundle(valid),true);
 assert.doesNotThrow(()=>validateStudioUnityBundle(valid,unneeded));
 assert.throws(()=>validateStudioUnityBundle(valid.subarray(1),unneeded),/Expected a UnityFS/);
 assert.throws(()=>validateStudioUnityBundle(bundle({version:'2019.0.0f2'}),unneeded),/Expected a Unity 2019/);
});
test('rejects expanded-size, LZMA dictionary and path violations before unpacking',()=>{
 assert.throws(()=>validateStudioUnityBundle(bundle({expanded:40*1024*1024,blockType:3}),unneeded),/expansion limit/);
 assert.throws(()=>validateStudioUnityBundle(bundle({blockType:1,dictionary:40*1024*1024}),unneeded),/dictionary/);
 assert.throws(()=>validateStudioUnityBundle(bundle({name:'../CAB-abcd'}),unneeded),/file path/);
});
test('accepts aligned Unity 6.0 format 8 bundles with either metadata location',()=>{
 for(const flags of [0x40,0xc0,0x240,0x2c0]){
  assert.doesNotThrow(()=>validateStudioUnityBundle(bundle({format:8,flags}),unneeded));
 }
 const lzma=bundle({format:8,blockType:1,dictionary:1024*1024});
 assert.doesNotThrow(()=>validateStudioUnityBundle(lzma,unneeded));
 assert.throws(()=>validateStudioUnityBundle(bundle({format:8,blockType:1,dictionary:40*1024*1024}),unneeded),/dictionary/);
});
test('rejects unsupported format 8 revisions and truncated padded blocks',()=>{
 assert.throws(()=>validateStudioUnityBundle(bundle({format:8,version:'2019.1.0f2'}),unneeded),/Unity 6.0/);
 assert.throws(()=>validateStudioUnityBundle(bundle({flags:0x240}),unneeded),/unsupported bundle metadata/);
 const truncated=bundle({format:8}).subarray(0,-1);
 truncated.writeBigUInt64BE(BigInt(truncated.length),30);
 assert.throws(()=>validateStudioUnityBundle(truncated,unneeded),/Unsupported data block/);
});
test('decodes DXT texture blocks and reverses Unity row order',()=>{
 const blocks=Buffer.alloc(16);
 blocks.writeUInt16LE(0xf800,0);
 blocks.writeUInt16LE(0x001f,8);
 const {rgba}=decodeUnityMiniatureTexture({m_Width:4,m_Height:8,m_TextureFormat:10,imageData:blocks});
 assert.deepEqual([...rgba.slice(0,4)],[0,0,255,255]);
 assert.deepEqual([...rgba.slice(-4)],[255,0,0,255]);
 assert.throws(()=>decodeUnityMiniatureTexture({m_Width:4,m_Height:8,m_TextureFormat:10,imageData:blocks.subarray(0,8)}),/Truncated/);
});
