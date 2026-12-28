// Read the central directory so unrelated account data never needs inflating.
async function* spotifyFiles(files){
 const archive=files.find(f=>/\.zip$/i.test(f.name))
 if(!archive){
  for(const f of files)yield JSON.parse((await f.text()).replace(/^\uFEFF/,''))
  return
 }
 if(files.length!==1)throw Error('Choose one Spotify ZIP by itself to avoid counting plays twice.')
 const broken='Couldn’t read this ZIP. Download it again or select the extracted music history JSON files.'
 const check=ok=>{if(!ok)throw Error(broken)}
 const view=async(start,length)=>{
  check(start>=0&&start+length<=archive.size)
  return new DataView(await archive.slice(start,start+length).arrayBuffer())
 }
 const tailSize=Math.min(65557,archive.size),tail=await view(archive.size-tailSize,tailSize)
 let end=tailSize-22
 while(end>=0&&(tail.getUint32(end,true)!==0x06054b50||end+22+tail.getUint16(end+20,true)!==tailSize))end--
 check(end>=0&&tail.getUint32(end+4,true)===0)
 const count=tail.getUint16(end+10,true),length=tail.getUint32(end+12,true)
 const offset=tail.getUint32(end+16,true)
 check(length<=8*1024*1024&&offset+length<=archive.size-tailSize+end)
 const dir=await view(offset,length),decoder=new TextDecoder()
 let pos=0,total=0,found=false
 for(let i=0;i<count;i++){
  check(pos+46<=length&&dir.getUint32(pos,true)===0x02014b50)
  const u16=n=>dir.getUint16(pos+n,true),u32=n=>dir.getUint32(pos+n,true)
  const flags=u16(8),method=u16(10),crc=u32(16),packed=u32(20),size=u32(24),local=u32(42)
  const nameLength=u16(28),start=pos+46
  pos=start+nameLength+u16(30)+u16(32)
  check(pos<=length)
  const name=decoder.decode(new Uint8Array(dir.buffer,start,nameLength))
  if(!/(?:^|\/)(?:Streaming_History_Audio[^/]*|StreamingHistory(?:_music)?_?\d*)\.json$/i.test(name)||name.includes('__MACOSX/'))continue
  found=true
  total+=size
  if(size>64*1024*1024||total>512*1024*1024)throw Error('Large archive. Extract the music history JSON files and import them directly.')
  check(!(flags&1)&&(method===0||method===8))
  const header=await view(local,30)
  check(header.getUint32(0,true)===0x04034b50&&header.getUint16(8,true)===method)
  const data=local+30+header.getUint16(26,true)+header.getUint16(28,true)
  check(data+packed<=offset)
  let stream=archive.slice(data,data+packed).stream()
  const bytes=new Uint8Array(size)
  let written=0
  try{
   if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
   const reader=stream.getReader()
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    if(written+value.length>size){await reader.cancel();throw Error(broken)}
    bytes.set(value,written);written+=value.length
   }
  }catch{throw Error(broken)}
  check(written===size&&zipChecksum(bytes)===crc)
  yield JSON.parse(decoder.decode(bytes))
 }
 if(!found)throw Error('No Spotify music history in this ZIP. Choose the Account Data or Extended Streaming History download.')
}
const zipTable=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
 return n
})
function zipChecksum(bytes){
 let n=-1
 for(let i=0;i<bytes.length;i++)n=(n>>>8)^zipTable[(n^bytes[i])&255]
 return ~n>>>0
}
