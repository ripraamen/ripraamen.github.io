'use strict';
const $=q=>document.querySelector(q);
const $$=q=>Array.from(document.querySelectorAll(q));
const icon=(btn,id)=>btn.querySelector('use').setAttribute('href','#i-'+id);
const label=(btn,txt)=>{btn.title=txt;btn.setAttribute('aria-label',txt)};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let theme='natsuki';
let noticeId;
function toast(msg){
  clearTimeout(noticeId);
  $('#toast').textContent=msg;
  $('#toast').hidden=false;
  noticeId=setTimeout(()=>$('#toast').hidden=true,3300);
}
const play=$('#play'),mute=$('#mute'),volume=$('#vol'),seek=$('#seek');
const soundtrack=$('#soundtrack'),diavoloReply=$('#diavoloReply');
const natsukiTrack={
  audio:$('#music'),title:$('#title').textContent,artist:$('.artist').textContent,
  cover:$('.cover img').getAttribute('src'),url:$('#title').href,duration:+seek.max
};
const diavoloTrack={
  audio:$('#diavoloMusic'),title:'Black Hole Sun',artist:'Soundgarden',duration:320.16,
  cover:'black-hole-sun.jpg',url:'https://open.spotify.com/track/2EoOZnxNgtmZaD8uUmz2nD'
};
const regulusTrack={
  audio:$('#regulusMusic'),title:'bleed (slowed)',artist:'Amotti',duration:91.54,
  cover:'lion-heart.svg',url:'https://open.spotify.com/search/Amotti%20bleed%20slowed'
};
const echidnaTrack={
  audio:$('#echidnaMusic'),title:'Stress Relief',artist:'late night drive home',duration:207.122,
  cover:'stress-relief.jpg',url:'https://open.spotify.com/search/late%20night%20drive%20home%20Stress%20Relief'
};
const greeting=$('#echidnaIntro'),echidnaReply=$('#echidnaReply');
const intro=$('#regulusIntro'),reply=$('#regulusReply');
let audio=natsukiTrack.audio,musicGain=1;
let dragging=false,pendingSeek=null;
function mixMusic(gain){
  musicGain=gain;
  const next=+volume.value/100*gain;
  if(audio.volume!==next)audio.volume=next;
}
// A complete local source can seek even on hosts that ignore Range requests.
// Start fetching on the first club tap, while the introduction plays.
function prepareSong(track){
  const next=track.audio;
  const songFile=track.file??=next.src;
  if(location.protocol==='file:'||!window.fetch||!URL.createObjectURL)return;
  track.buffer??=fetch(songFile).then(response=>{
    if(!response.ok)throw Error('Song download failed');
    return response.blob();
  }).then(blob=>{
    if(!blob.size)throw Error('Empty song');
    return URL.createObjectURL(blob);
  }).catch(()=>{track.buffer=null;return songFile});
  track.buffer.then(url=>{
    // The direct file may already be playing. Never restart it.
    if(audio!==next&&next.src!==url)next.src=url;
  });
}
function warmTrack(track){
  const next=track.audio;
  prepareSong(track);
  next.preload=track.buffer?'metadata':'auto';
  next.muted=true;
  next.play()?.catch(()=>{});
  next.pause();
}
for(const track of [diavoloTrack,regulusTrack,echidnaTrack])track.audio.addEventListener('error',()=>{
  // Fall back to the indexed MP3 if this browser disallows blob media.
  const next=track.audio;
  if(!next.src.startsWith('blob:'))return;
  URL.revokeObjectURL(next.src);
  next.src=track.file;
  track.buffer=null;
  if(audio===next)playSong();
});
const time=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
function read(k,d){try{return JSON.parse(localStorage.getItem('ramen/'+k))??d}catch{return d}}
function save(k,v){try{localStorage.setItem('ramen/'+k,JSON.stringify(v))}catch{}}
function reflectPlaying(){
  const playing=!audio.paused&&!audio.ended;
  document.body.classList.toggle('playing',playing);
  label(play,playing?'Pause song':'Play song');
  icon(play,playing?'pause':'play');
}
function reflectTime(){
  const duration=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:Number(seek.max);
  const position=dragging?+seek.value:pendingSeek?.position??audio.currentTime;
  seek.max=duration;
  if(!dragging)seek.value=position;
  seek.style.setProperty('--fill',(position/duration*100)+'%');
  seek.setAttribute('aria-valuetext',time(position)+' of '+time(duration));
  $('#elapsed').textContent=time(position);
  $('#duration').textContent=time(duration);
}
function setVolume(v){
  volume.value=v;
  volume.style.setProperty('--thumb',theme==='echidna'?'hsl(160 15% '+(100-v*.32)+'%)':
    'hsl('+(theme==='regulus'?206:334)+' 100% '+(100-v*.31)+'%)');
  volume.setAttribute('aria-valuetext',v+'%');
  mixMusic(musicGain);
  audio.muted=v===0;
  for(const clip of [soundtrack,diavoloReply,intro,reply,greeting,echidnaReply]){
    clip.volume=v/100;
    clip.muted=v===0;
  }
  label(mute,v===0?'Unmute':'Mute');
  icon(mute,v===0?'muted':'sound');
  if(v>0)save('volume',v);
}
setVolume(read('volume',45));
volume.oninput=()=>setVolume(+volume.value);
mute.onclick=()=>setVolume(audio.muted?read('volume',45):0);
$('#repeat').onclick=()=>{
  audio.loop=!audio.loop;
  $('#repeat').setAttribute('aria-pressed',String(audio.loop));
};
async function commitSeek(){
  dragging=false;
  const target=+seek.value;
  const request=pendingSeek={position:target,waiting:false};
  reflectTime();
  // If the transition beat the download and the server has no byte ranges, use
  // the completed file at the requested position, preserving pause state.
  const ranges=audio.seekable;
  const track=profiles[theme].track;
  if(track.buffer&&audio.src===track.file&&
     (!ranges.length||ranges.end(ranges.length-1)<target)){
    request.waiting=true;
    const url=await track.buffer;
    if(pendingSeek!==request)return;
    request.waiting=false;
    const playing=!audio.paused;
    if(audio.src!==url)audio.src=url;
    audio.currentTime=target;
    if(playing)playSong();
  }else audio.currentTime=target;
}
function finishDrag(){
  if(dragging)commitSeek();
}
seek.addEventListener('pointerdown',()=>{dragging=true});
seek.oninput=()=>dragging?reflectTime():commitSeek();
seek.onchange=seek.onblur=finishDrag;
addEventListener('pointerup',finishDrag);
addEventListener('pointercancel',()=>{
  dragging=false;
  reflectTime();
});
function syncPosition(event){
  if(event.target!==audio||pendingSeek?.waiting)return;
  if(pendingSeek!==null){
    if(event.type==='loadedmetadata'&&Number.isFinite(audio.duration)){
      audio.currentTime=Math.min(pendingSeek.position,audio.duration);
    }else if(!audio.seeking&&(Math.abs(audio.currentTime-pendingSeek.position)<.5||event.type==='seeked')){
      pendingSeek=null;
    }
  }
  reflectTime();
}
async function playSong(){
  const current=audio;
  try{
    if(current.error)current.load();
    await current.play();
  }catch(e){
    if(current===audio&&e.name!=='AbortError'){
      reflectPlaying();
      toast(e.name==='NotAllowedError'?'Tap play to start the song.':'Audio unavailable. Tap the song title to open Spotify.');
    }
  }
}
function togglePlay(){
  if(audio.paused)playSong();
  else audio.pause();
}
function switchTrack(track){
  if(audio===track.audio)return;
  const start=track!==natsukiTrack||!audio.paused;
  const loop=audio.loop;
  dragging=false;
  pendingSeek=null;
  audio.pause();
  audio=track.audio;
  audio.loop=loop;
  setVolume(+volume.value);
  if(track!==natsukiTrack)audio.currentTime=0;
  $('#title').textContent=$('.listening h2').textContent=track.title;
  $('.artist').textContent=$('.listening p').textContent=track.artist;
  $('#title').href=$('.cover').href=track.url;
  $('#title').title=track.url.includes('/search/')?'Search Spotify for '+track.title:'Open in Spotify';
  label($('.cover'),$('#title').title);
  $('.cover img').src=$('.vinyl img').src=track.cover;
  $('.vinyl img').alt=track.title+' cover';
  seek.max=track.duration;
  reflectTime();
  reflectPlaying();
  if(start)playSong();
}
play.onclick=togglePlay;
for(const track of [natsukiTrack,diavoloTrack,regulusTrack,echidnaTrack]){
  for(const ev of ['play','pause','ended','error'])track.audio.addEventListener(ev,reflectPlaying);
  for(const ev of ['timeupdate','loadedmetadata','durationchange','seeked'])track.audio.addEventListener(ev,syncPosition);
}
reflectTime();
const art=$('#art'),panel=$('#panel'),reaction=$('#reaction'),reactionGif=$('#reactionGif');
art.setAttribute('aria-label','Natsuki dunking a basketball');
$('#portrait').onclick=()=>art.showModal();
const club=$('#club'),caption=$('#reactionCaption');
const warning=caption.textContent;
const originalQuote=$('.quote').textContent;
const profiles={
  natsuki:{
    title:'ramen ♡',colour:'#54283f',icon:'logo.png',portrait:'Natsuki dunking a basketball',
    character:'natsuki-chan',series:'doki doki Literacy Club',sticker:'Natsuki',
    falling:'petals',speed:'Petal',track:natsukiTrack
  },
  diavolo:{
    title:'ramen ✦',colour:'#300b2c',icon:'clock.svg',portrait:'Diavolo',
    character:'diavolo king of time',series:"JoJo's Bizarre Adventure",sticker:'Doppio',
    falling:'shards',speed:'Shard',track:diavoloTrack
  },
  regulus:{
    title:'ramen ⋆ Regulus Corneas',colour:'#153a70',icon:'lion-heart.svg',portrait:'Regulus Corneas',
    character:'Regulus Corneas',series:'Re:Zero − Starting Life in Another World',sticker:'Regulus',
    quote:'나한테 잘난 척하지 마',falling:'ice crystals',speed:'Crystal',track:regulusTrack
  },
  echidna:{
    title:'ramen ⋆ Echidna',colour:'#17181c',icon:'grimoire.svg?v=mono',portrait:'Echidna',
    character:'echidna witch of greed',series:'Re:Zero − Starting Life in Another World',sticker:'Echidna',
    quote:'당신은 언제나 사랑받을 거예요',falling:'pages & butterflies',speed:'Page',track:echidnaTrack
  }
};
function setProfile(name){
  const profile=profiles[name],home=name==='natsuki',crimson=name==='diavolo';
  const ice=name==='regulus',book=name==='echidna';
  if(theme==='regulus'&&!ice)leaveRegulus();
  theme=name;
  switchTrack(profile.track);
  document.body.classList.toggle('crimson',crimson);
  document.body.classList.toggle('regulus',ice);
  document.body.classList.toggle('echidna',book);
  seedStars();
  refresh();
  document.title=profile.title;
  $('meta[name=theme-color]').content=profile.colour;
  $('link[rel=icon]').href=profile.icon;
  $('.avatar').setAttribute('aria-label',profile.portrait);
  art.setAttribute('aria-label',profile.portrait);
  $('#club img').hidden=!home;
  $('.diavolo-icon').hidden=!crimson;
  $('.ice-icon').hidden=!ice;
  $('.book-icon').hidden=!book;
  $('.quote').textContent=profile.quote??originalQuote;
  $('#character').textContent=profile.character;
  $('#series').textContent=profile.series;
  label(club,home?'Show Natsuki’s reaction':'Return to Natsuki');
  club.setAttribute('aria-haspopup',home?'dialog':'false');
  icon($('#heart'),book?'book':ice?'ring':crimson?'frog':'heart');
  label($('#heart'),book?'Book sparkles':ice?'Wedding ring sparkles':crimson?'Frog sparkles':'Send a heart');
  icon($('.sticker'),home?'heart':'spark');
  label($('.sticker'),profile.sticker+' sticker');
  $('.chibi').setAttribute('aria-label',profile.sticker+' chibi sticker');
  $('#stickerLabel').textContent=profile.sticker+' sticker';
  $('#fallingLabel').textContent='Falling '+profile.falling;
  $('#speedLabel').textContent=profile.speed+' speed';
  if(!reduce&&!ice&&!book){
    for(const el of $$('.card,.player,.sticker')){
      el.animate?.([{opacity:.44,transform:'translateY(7px)'},{opacity:1}],{duration:600,easing:'ease-out'});
    }
  }
}

// One shared audio clock keeps both entry paths in sync. Diavolo arrives
// at 4.27 s. Speech starts with the caption fade at 4.45 s, followed by
// the King Crimson call at 7.002 s and the time-erase wipe at 7.692 s.
const cut=2*16*.12, entrance=cut+.43, erase=7.692;
const frameDuration=1001/24000,impactFrame=11,impact=impactFrame*frameDuration;
let scene=null;

// Each character sheet has 360px cells. Reactions use ten columns.
function sheet(filename){
  const img=new Image();
  img.src=filename;
  img.decode?.().catch(()=>{});
  return img;
}
function paintPose(ctx,sheets,angry,index){
  const image=angry?sheets.mad:sheets.calm,cols=angry?10:11;
  if(!image.complete||!image.naturalWidth)return false;
  ctx.clearRect(0,0,360,360);
  ctx.drawImage(image,index%cols*360,Math.floor(index/cols)*360,360,360,0,0,360,360);
  return true;
}
const arrivalCanvas=$('#diavoloArrival');
let diavoloSheets;
function loadDiavolo(){
  return diavoloSheets??={mad:sheet('diavolo-mad.webp'),calm:sheet('diavolo-idle.webp')};
}
function loopTake(step,first,last){
  if(step<=last)return step;
  const span=last-first;
  return first+Math.abs((step-last)%(2*span)-span);
}
function paintDiavolo(canvas,angry,step){
  // Reverse smoothly at the two ends of each take. Play the red flash
  // (frames 0–4 of the reaction) only once per entrance or tap.
  const index=angry?loopTake(step,5,99):loopTake(step,0,114);
  const ctx=canvas.getContext('2d');
  const ready=paintPose(ctx,loadDiavolo(),angry,index);
  canvas.classList.toggle('waiting',!ready);
  canvas.classList.toggle('angry',angry);
  if(!ready)ctx.clearRect(0,0,360,360);
  return ready;
}

const skipCanvas=$('#timeskip'),skipCtx=skipCanvas.getContext('2d'),skipSheet=new Image();
skipSheet.src='time-skip.webp';
skipSheet.decode?.().catch(()=>{});
function drawSkip(frame){
  if(reduce||frame<0||frame>=24||!skipSheet.complete||!skipSheet.naturalWidth){
    skipCanvas.hidden=true;
    return;
  }
  if(scene.skipFrame===frame)return;
  const {width:w,height:h}=skipCanvas;
  skipCtx.clearRect(0,0,w,h);
  skipCtx.drawImage(skipSheet,frame%4*w,Math.floor(frame/4)*h,w,h,0,0,w,h);
  skipCanvas.hidden=false;
  scene.skipFrame=frame;
}

// iOS can bypass SVG filters on video. The wipe uses 20 transparent
// 720p frames decoded during the lead-in, with no live chroma key.
const eraseCanvas=$('#timeErase'),eraseCtx=eraseCanvas.getContext('2d');
function loadEraseFrame(_,index){
  const image=new Image();
  image.src='time-erase/'+index+'.webp';
  image.decode?.().catch(()=>{});
  return image;
}
function drawErase(frame){
  if(scene.eraseFrame===frame)return;
  const image=scene.eraseFrames[frame];
  if(!image.complete||!image.naturalWidth){
    eraseCanvas.hidden=true;
    return;
  }
  eraseCtx.clearRect(0,0,eraseCanvas.width,eraseCanvas.height);
  eraseCtx.drawImage(image,0,0);
  eraseCanvas.hidden=false;
  scene.eraseFrame=frame;
}

function updateScene(now){
  if(!scene||!reaction.open)return;
  // Follow the audio clock, with a fallback for blocked playback.
  const t=scene.silent?(now-scene.start)/1000:soundtrack.currentTime;
  if(t>scene.time){scene.progress=now;scene.time=t}
  else if(now-scene.progress>1800&&!scene.silent){
    scene.silent=true;
    scene.start=now-t*1000;
    soundtrack.pause();
  }
  let stage=t<cut?'natsuki':t<entrance?'shift':'diavolo';
  if(t>=erase){
    // Use the same clock as the soundtrack. Swap profiles under the opaque
    // frame even if a slow device skipped over it between animation ticks.
    let frame=Math.floor((t-erase)/frameDuration);
    if(frame>=scene.eraseFrames.length){
      finishScene(true);
      return;
    }
    if(theme!=='diavolo'&&frame>=impactFrame)frame=impactFrame;
    drawErase(frame);
    stage=frame>=impactFrame?'reveal':'erase';
  }
  if(reaction.dataset.stage!==stage){
    reaction.dataset.stage=stage;
    if(stage==='diavolo')caption.textContent="Didn't I say you're not supposed to be here?";
    if(stage==='reveal')setProfile('diavolo');
  }
  if(stage==='diavolo'||stage==='erase'){
    const step=Math.floor((t-entrance)*30);
    if(step!==scene.bossFrame&&paintDiavolo(arrivalCanvas,true,step))scene.bossFrame=step;
  }
  drawSkip(Math.floor((t-cut)*24));
  if(theme!=='diavolo'){
    const duck=Math.max(0,Math.min(1,(t-cut+.54)/.54));
    const mix=(+volume.value/100)*(1-duck*.83)*Math.max(0,Math.min(1,(erase+impact-t)/.5));
    if(Math.abs(audio.volume-mix)>.001)audio.volume=mix;
  }
  scene.raf=requestAnimationFrame(updateScene);
}
function stopSoundtrack(){
  soundtrack.pause();
  soundtrack.currentTime=0;
}
function stopScene(keepTail=false){
  if(!scene)return;
  cancelAnimationFrame(scene.raf);
  scene=null;
  if(!keepTail)stopSoundtrack();
  audio.volume=+volume.value/100;
  reactionGif.removeAttribute('src');
  skipCanvas.hidden=true;
  eraseCanvas.hidden=true;
  reaction.removeAttribute('data-stage');
  caption.textContent=warning;
}
function finishScene(keepTail=false){
  if(!scene||!reaction.open)return;
  // Let the full cue ring out over the new profile without blocking clicks.
  stopScene(keepTail);
  reaction.close();
  if(theme!=='diavolo')setProfile('diavolo');
}
soundtrack.addEventListener('ended',()=>finishScene());
club.onclick=()=>{
  if(scene||reaction.open||frostScene||bookScene)return;
  if(theme!=='natsuki'){stopSoundtrack();setProfile('natsuki');return}
  loadDiavolo();
  reaction.dataset.stage='natsuki';
  club.setAttribute('aria-expanded','true');
  reactionGif.src='natsuki-reaction.gif';
  reaction.showModal();
  const now=performance.now();
  // Load the wipe only on activation and release the frames with the scene.
  const current=scene={start:now,progress:now,time:0,
    eraseFrames:Array.from({length:20},loadEraseFrame)
  };
  // Prepare the second player on the original tap for mobile browsers.
  warmTrack(diavoloTrack);
  soundtrack.volume=+volume.value/100;
  soundtrack.muted=audio.muted;
  // Start on the user's click, including the silent lead-in, for mobile audio.
  soundtrack.play()?.catch(()=>{if(scene===current)current.silent=true});
  current.raf=requestAnimationFrame(updateScene);
};
$('#head').onclick=()=>{
  if(!scene||reaction.dataset.stage!=='natsuki')return;
  soundtrack.currentTime=cut;
  scene.start=performance.now()-cut*1000;
  reaction.querySelector('.close').focus({preventScroll:true});
};
reaction.onclose=()=>{
  if(reaction.open)return;
  club.removeAttribute('aria-expanded');
  stopScene();
};
for(const d of [art,panel,reaction]){
  d.querySelector('.close').onclick=()=>d.close();
  d.onclick=e=>{if(e.target===d)d.close()};
}
function showPanel(id,title){
  $('.panel-head h2').textContent=title;
  panel.setAttribute('aria-label',title);
  for(const el of $$('#panel>div:not(.panel-head)'))el.hidden=el.id!==id;
  panel.showModal();
}
$('#fx').onclick=()=>showPanel('options','Effects');
$('#share').onclick=()=>{
  $('#shareBox input').value=location.href;
  $('#shareBox button').textContent='Copy link';
  showPanel('shareBox','Share profile');
};
$('#shareBox button').onclick=async()=>{
  const field=$('#shareBox input');
  let copied=false;
  try{await navigator.clipboard.writeText(field.value);copied=true}
  catch{field.select();copied=document.execCommand('copy')}
  $('#shareBox button').textContent=copied?'Link copied!':'Select and copy the link';
};
for(const link of $$('.featured a,.socials a')){
  const copy=link.cloneNode(false);
  copy.removeAttribute('class');
  copy.append(link.querySelector('svg').cloneNode(true),link.getAttribute('aria-label')||link.querySelector('.account').firstChild.textContent,$('.go').cloneNode(true));
  $('#linkList').append(copy);
}
$('#links').onclick=()=>showPanel('linkList','Quick links');
for(let i=0;i<27;i++){
  const bar=document.createElement('i');
  bar.style.animationDuration=(.25+Math.random()*.45)+'s';
  bar.style.animationDelay=(-Math.random())+'s';
  $('.equalizer').append(bar);
}
function mode(view){
  $('main').dataset.view=view;
  $('.profile').hidden=!!view;
  $('.listening').hidden=view!=='listen';
  $('.player').hidden=view==='scene';
  refresh();
  $('.exit').hidden=!view;
  if(view)$('.exit').focus({preventScroll:true});
}
$('.exit').onclick=()=>mode('');
$('#scene').onclick=()=>mode('scene');
$('#listen').onclick=()=>{
  mode('listen');
  if(audio.paused)togglePlay();
};
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||$('dialog[open]')||e.target.matches('input'))return;
  if(e.key==='Escape')mode('');
  if(e.key==='/'){e.preventDefault();$('#links').click()}
  if(e.key===' '&&e.target===document.body){e.preventDefault();togglePlay()}
});

// A burst of long prisms followed by a frozen pane. Each facet extends
// from the impact point, then breaks loose as the new page appears.
const unit=n=>Math.min(1,Math.max(0,n));
function ease(a,b,t){
  const u=unit((t-a)/(b-a));
  return u*u*(3-2*u);
}
function makeStorm(canvas,subtle){
  const ctx=canvas.getContext('2d');
  const sectors=31,rows=8,facets=[],spikes=[];
  function ring(row){
    return Array.from({length:sectors},(_,i)=>{
      const a=(i+(row%2)*.5+random(-.2,.2))*2*Math.PI/sectors;
      const d=row?(row+random(-.34,.34))/rows:0;
      return [d*Math.cos(a),d*Math.sin(a)];
    });
  }
  function triangle(a,b,c,row){
    const x=(a[0]+b[0]+c[0])/3,y=(a[1]+b[1]+c[1])/3;
    const r=Math.hypot(x,y);
    const tone=random(0,1);
    facets.push({points:[a,b,c],x,y,delay:row*.045+random(-.11,.03),
      start:.53+r*.29+random(-.045,.1),speed:random(.5,1.8),
      hue:'hsl('+(190+tone*22)+' 96% '+(95-tone*32)+'%)'});
  }
  let prev=ring(0);
  for(let j=1;j<=rows;j++){
    const next=ring(j);
    for(let i=0;i<sectors;i++){
      const k=(i+1)%sectors;
      triangle(prev[i],next[i],next[k],j);
      if(j>1)triangle(prev[i],prev[k],next[k],j);
    }
    prev=next;
  }
  for(let i=0;i<122;i++)spikes.push({angle:i*2.39996,delay:random(-.03,.32),
    length:random(.06,.74),width:random(.003,.042),speed:random(1.4,3.4)});
  function polygon(points,fill){
    ctx.beginPath();
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.stroke();
  }
  return p=>{
    const ratio=Math.min(1.5,1800/Math.max(innerWidth,innerHeight),devicePixelRatio||1);
    const width=Math.round(innerWidth*ratio),height=Math.round(innerHeight*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    const r=Math.hypot(width,height)*.62;
    ctx.clearRect(0,0,width,height);
    ctx.save();
    ctx.translate(width*.5,height*.48);
    ctx.scale(r,r);
    const seal=ease(.21,.46,p)*(1-ease(.61,.86,p));
    // Solid through the profile swap, including the seams between ice pieces.
    if(seal){
      ctx.globalAlpha=seal;ctx.fillStyle='#b9edff';ctx.fillRect(-1,-1,2,2);
    }
    ctx.lineWidth=1.25/r;
    ctx.strokeStyle='rgba(244,255,255,.69)';
    for(const f of facets){
      const formed=ease(f.delay,f.delay+.18,p);
      const drift=ease(f.start,Math.min(1,f.start+.28),p);
      const opacity=formed*(1-drift);
      if(opacity<=0)continue;
      ctx.globalAlpha=opacity*(subtle ? .33 : .82);
      const move=subtle?0:(drift*drift*f.speed-(1-formed)*.3);
      ctx.save();
      ctx.translate(f.x*move,f.y*move);
      polygon(f.points,f.hue);
      ctx.restore();
    }
    if(!subtle)for(const s of spikes){
      const dt=p-s.delay;
      if(dt<0||dt>.65)continue;
      const x=.012+dt*dt*s.speed*3.4;
      const l=s.length*(.09+dt*3.6),b=s.width*(.1+dt*4);
      ctx.globalAlpha=ease(0,.09,dt)*(1-ease(.32,.58,dt));
      ctx.save();ctx.rotate(s.angle);ctx.translate(x,0);
      polygon([[0,0],[l*.22,b],[l,0],[l*.29,-b*.75]],'#89d9ff');
      polygon([[0,0],[l*.22,b],[l,0]],'#ebfeff');
      polygon([[l*.29,-b*.75],[l*.22,b],[l*.35,0]],'#458ee2');
      ctx.restore();
    }
    const light=ctx.createRadialGradient(0,0,0,0,0,1.1);
    light.addColorStop(0,'#fff');light.addColorStop(.48,'#defaff');light.addColorStop(1,'#a8dbff');
    ctx.globalAlpha=ease(.34,.54,p)*(1-ease(.56,.77,p))*.67;
    ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  };
}

// Second tap on angry Natsuki. Use the original media clock up to the
// end of "woman", falling back to elapsed time when muted playback fails.
const frost=$('#frost'),arrival=$('#arrival'),storm=$('#iceStorm');
const attitude=3.34,change=4.04,clearIce=4.60;
let frostScene=null,regulusSheets=null;
function loadRegulus(){
  if(regulusSheets)return regulusSheets;
  const mad=sheet('regulus-mad.webp'),calm=sheet('regulus-idle.webp');
  sheet('regulus-profile.png');
  sheet('knife-toss.webp');
  return regulusSheets={mad,calm};
}
function regFrame(ctx,angry,index){
  return paintPose(ctx,loadRegulus(),angry,index);
}
function revealIce(){
  if(theme==='regulus')return;
  mixMusic(0);
  if($('.profile').hidden)mode('');
  setProfile('regulus');
}
function finishFrost(cancelled=false){
  if(!frostScene)return;
  cancelAnimationFrame(frostScene.raf);
  frostScene=null;
  if(cancelled){intro.pause();intro.currentTime=0}
  else revealIce();
  if(frost.open)frost.close();
  storm.width=1;
  mixMusic(1);
  refresh();
  if(theme==='regulus')$('#natsukiHead').focus({preventScroll:true});
}
function renderFrost(now){
  const s=frostScene;
  if(!s||!frost.open)return;
  let t=s.silent?(now-s.origin)/1000:intro.currentTime;
  if(t>s.time){s.last=now;s.time=t}
  else if(!s.silent&&now-s.last>1600){
    s.origin=now-t*1000;s.silent=true;intro.pause();
  }
  if(t>=clearIce){finishFrost();return}
  const enter=ease(0,.45,t),p=unit((t-attitude)/(clearIce-attitude));
  const covered=t>=change;
  frost.style.setProperty('--in',enter);
  frost.style.setProperty('--out',1-ease(.49,.7,p));
  frost.style.setProperty('--zoom',s.subtle?1:.92+enter*.08+p*.05);
  const text=$('#iceCaption');
  const line=t<1.8?'Don’t get cocky with that':t<3.32?'snide and unassuming':'attitude, woman!';
  if(text.textContent!==line)text.textContent=line;
  text.style.opacity=ease(.36,.53,t)*(1-ease(.41,.58,p));
  // Play the 100 angry frames backwards, including the blue flash into calm.
  // Slow the last few frames under the ice so both settle together.
  const frame=covered?Math.ceil(7*(clearIce-t)/(clearIce-change)):99-Math.floor(t/change*92);
  if(!covered&&(s.frame!==frame)&&regFrame(s.ctx,true,frame))s.frame=frame;
  if(p>0)s.paint(p);
  if(covered){
    arrival.hidden=true;
    revealIce();
    // Continue the same reversed take on the side of the page while the ice
    // clears, so the previous character never shows through a crack.
    const canvas=$('#natsuki canvas'),side=canvas.getContext('2d');
    if(s.sideFrame!==frame){
      const ready=regFrame(side,true,frame);
      canvas.classList.toggle('waiting',!ready);
      canvas.classList.remove('angry');
      if(ready)s.sideFrame=frame;
      else side.clearRect(0,0,360,360);
    }
    mixMusic(.28*ease(change,clearIce,t)+.72*ease(clearIce-.12,clearIce,t));
  }else{
    arrival.classList.toggle('waiting',s.frame===undefined);
    mixMusic((1-enter*.89)*(1-ease(attitude,change,t)));
  }
  s.raf=requestAnimationFrame(renderFrost);
}
function enterRegulus(){
  if(theme==='regulus'||frostScene||scene||bookScene||$('dialog[open]'))return;
  endReaction();
  loadRegulus();
  warmTrack(regulusTrack);
  stopSoundtrack();
  const now=performance.now(),subtle=reduce||!enabled;
  const s=frostScene={origin:now,last:now,time:0,subtle,
    ctx:arrival.getContext('2d'),paint:makeStorm(storm,subtle)};
  arrival.hidden=false;
  arrival.width=360;
  storm.width=1;
  intro.currentTime=0;
  frost.showModal();
  refresh();
  intro.play()?.catch(()=>{if(frostScene===s)s.silent=true});
  renderFrost(now);
}
frost.onclose=()=>{if(!frost.open)finishFrost(true)};
intro.addEventListener('ended',()=>{if(frostScene)finishFrost()});

// The white flash between the two takes in Echidna-White is omitted.
const library=$('#library'),witch=$('#witch'),greetingLine=$('#greetingLine');
const turn=$('#turn'),oldPage=$('#oldPage'),paper=$('#paper');
const pageInk=$('#pageInk'),crease=$('#crease');
const blushAt=2.58,greetingLength=4.441;
let bookScene=null,echidnaSheets,pageRoot,inkRoot;
function loadEchidna(){
  return echidnaSheets??={calm:sheet('echidna-idle.webp'),mad:sheet('echidna-blush.webp')};
}
function paintEchidna(canvas,blush,step){
  const ctx=canvas.getContext('2d');
  const index=loopTake(step,0,blush?89:114);
  const ready=paintPose(ctx,loadEchidna(),blush,index);
  canvas.classList.toggle('waiting',!ready);
  canvas.classList.toggle('blush',blush);
  if(!ready)ctx.clearRect(0,0,360,360);
  return ready;
}

// Keep both faces of the turning sheet independent of the live page. One
// shows the outgoing site, the other lets its ink show through in reverse.
function preparePage(){
  if(pageRoot)return;
  pageRoot=oldPage.attachShadow({mode:'closed'});
  inkRoot=pageInk.attachShadow({mode:'closed'});
  for(const css of $$('link[rel=stylesheet]')){
    pageRoot.append(css.cloneNode());
    inkRoot.append(css.cloneNode());
  }
}
function capturePage(root,back=false){
  const copy=document.createElement('body');
  copy.inert=true;
  copy.className=document.body.className;
  copy.style.cssText='position:absolute;left:0;width:100%;top:'+(-window.scrollY)+'px';
  const layers=back?'.defs,main,.player':'.defs,.sky,#ambience,#petalField,main,.player';
  for(const el of $$(layers)){
    const clone=el.cloneNode(false);
    for(const child of el.children)if(child.tagName!=='AUDIO')clone.append(child.cloneNode(true));
    copy.append(clone);
  }
  const originals=$$(back?'main canvas,.player canvas':'#ambience,main canvas,.player canvas');
  copy.querySelectorAll('canvas').forEach((canvas,i)=>{
    const original=originals[i];
    if(original.width&&original.height&&!original.hidden)canvas.getContext('2d').drawImage(original,0,0);
  });
  if(!back){
    const moving='#petalField i,#backgroundClock .hand,#lionHeart>div,#archive .aura,#archive .wings,#archive .tome i';
    const originals=$$(moving);
    copy.querySelectorAll(moving).forEach((el,i)=>{
      const pose=getComputedStyle(originals[i]);
      el.style.transform=pose.transform;
      el.style.opacity=pose.opacity;
    });
  }
  root.append(copy);
  return copy;
}
function closeBook(){
  if(!bookScene)return;
  cancelAnimationFrame(bookScene.raf);
  bookScene.copy?.remove();
  bookScene.ink?.remove();
  bookScene=null;
  greeting.pause();
  turn.hidden=true;
  mixMusic(1);
  if(library.open)library.close();
  if(theme==='echidna')$('#natsukiHead').focus({preventScroll:true});
}
function positionFold(p){
  // The right corner lifts first. Reflect the lifted area across the
  // line x = top + slope*y, shortening it as the page bows toward us.
  const w=turn.clientWidth||innerWidth,h=turn.clientHeight||innerHeight;
  const curl=Math.sin(Math.PI*p),middle=w*(1-p);
  const slope=Math.min(.34,.49*w/h)*curl*Math.cos(2.35*p);
  const top=middle-slope*h/2,bottom=middle+slope*h/2;
  const bend=1-.28*curl,m=(1+bend)/(1+slope*slope);
  const upper=top+'px 0',lower=bottom+'px 100%';
  oldPage.style.clipPath='polygon(0 0,'+upper+','+lower+',0 100%)';
  paper.style.clipPath='polygon('+upper+',100% 0,100% 100%,'+lower+')';
  const matrix=[1-m,m*slope,m*slope,1-m*slope*slope,m*top,-m*top*slope];
  paper.style.transform='matrix('+matrix.join(',')+')';
  const normal=Math.hypot(1,slope);
  paper.style.setProperty('--angle',(Math.PI/2-Math.atan(slope))+'rad');
  paper.style.setProperty('--fold',Math.max(top,bottom)/normal+'px');
  paper.style.setProperty('--radius',Math.max(8,Math.min(w*.25,295)*curl)+'px');
  crease.style.transform='translateX('+middle+'px) skewX('+Math.atan(slope)+'rad)';
  crease.style.opacity=Math.min(1,curl*5);
}
function foldPage(s,now){
  const progress=unit((now-s.turnStart)/(s.subtle?380:1580));
  const p=ease(0,1,progress);
  if(s.subtle)oldPage.style.opacity=1-p;
  else positionFold(p);
  mixMusic(ease(0,.84,progress));
  if(progress===1)closeBook();
  else s.raf=requestAnimationFrame(t=>foldPage(s,t));
}
function turnPage(){
  const s=bookScene;
  if(!s||!library.open||s.copy)return;
  cancelAnimationFrame(s.raf);
  greeting.pause();
  s.copy=capturePage(pageRoot);
  if(!s.subtle)s.ink=capturePage(inkRoot,true);
  $('#greeting').hidden=true;
  paper.hidden=crease.hidden=s.subtle;
  oldPage.style.opacity=1;
  oldPage.style.clipPath='none';
  turn.hidden=false;
  mixMusic(0);
  if($('main').dataset.view)mode('');
  setProfile('echidna');
  s.turnStart=performance.now();
  foldPage(s,s.turnStart);
}
function narrate(now){
  const s=bookScene;
  if(!s||!library.open||s.copy)return;
  const t=s.silent?(now-s.start)/1000:greeting.currentTime;
  if(t>s.time){s.last=now;s.time=t}
  else if(!s.silent&&now-s.last>1800){
    greeting.pause();s.start=now-1000*t;s.silent=true;
  }
  if(greeting.ended||t>=greetingLength){turnPage();return}
  const blush=t>=blushAt;
  const words=blush?'Hope you enjoy my style.':'Well… it looks like you found me.';
  if(greetingLine.textContent!==words)greetingLine.textContent=words;
  const fade=blush?ease(blushAt,blushAt+.14,t):1-ease(2.36,blushAt,t);
  greetingLine.style.opacity=fade*ease(0,.16,t);
  const step=Math.floor((blush?t-blushAt:t)*30);
  const key=step+(blush?115:0);
  if(key!==s.frame&&paintEchidna(witch,blush,step))s.frame=key;
  const out=ease(4.07,4.42,t);
  $('#greeting').style.opacity=1-out;
  if(!s.subtle)witch.style.transform='scale('+(.935+.065*ease(0,.46,t)+.022*ease(2.45,2.9,t))+')';
  mixMusic((1-.9*ease(0,.18,t))*(1-out));
  s.raf=requestAnimationFrame(narrate);
}
function enterLibrary(){
  if(bookScene||scene||frostScene||$('dialog[open]'))return;
  endReaction();
  stopSoundtrack();
  preparePage();
  loadEchidna();
  if(theme!=='echidna'){
    for(const name of ['echidna-profile.png',profiles.echidna.icon,'witch-book.svg','witch-aura.svg','witch-mark.svg','stress-relief.jpg','tea-sip.webp'])sheet(name);
    warmTrack(echidnaTrack);
  }
  const now=performance.now();
  const s=bookScene={start:now,last:now,time:0,subtle:reduce};
  greeting.currentTime=0;
  witch.style.transform='';
  $('#greeting').hidden=false;
  library.showModal();
  greeting.play()?.catch(()=>{if(bookScene===s)s.silent=true});
  narrate(now);
}
greeting.addEventListener('ended',turnPage);
library.onclose=()=>{if(!library.open)closeBook()};

// Reuse the right-side hit target and canvas, including the small-screen layout.
let regStart=0,regRaf=0,regAngry=false,regPrevious=-1;
function leaveRegulus(){
  cancelAnimationFrame(regRaf);
  intro.pause();reply.pause();
  // Restore a ducked reply without undoing the fade during a page turn.
  if(regAngry)mixMusic(1);
  regAngry=false;
  regPrevious=-1;
  regStart=0;
  $('#natsuki').classList.remove('speaking');
  $('#natsuki [role=status]').textContent='';
}
function reactRegulus(){
  if(regAngry||frost.open||theme!=='regulus')return;
  regAngry=true;regStart=performance.now();regPrevious=-1;
  reply.currentTime=0;
  mixMusic(.18);
  reply.play()?.catch(()=>{});
  $('#natsuki [role=status]').textContent='No touching, bitch!';
  $('#natsuki').classList.add('speaking');
  drawRegulus();
}
function drawRegulus(){
  cancelAnimationFrame(regRaf);
  if(theme!=='regulus'||frost.open)return;
  const now=performance.now();
  if(!regStart)regStart=now;
  let step=Math.floor((now-regStart)*.03);
  const canvas=$('#natsuki canvas'),ctx=canvas.getContext('2d');
  if(regAngry){
    mixMusic(.18+.82*ease(57,72,step));
    if(step>=89)$('#natsuki').classList.remove('speaking');
    if(step>=100){
      regAngry=false;
      regStart=now;
      regPrevious=-1;
      $('#natsuki [role=status]').textContent='';
      step=0;
    }
  }
  if(step!==regPrevious){
    // Return through the reversed expression change, then ping-pong through
    // the normal take without cutting back to the start of his head movement.
    const index=regAngry?(step<92?Math.round(step*99/91):99-step):Math.abs(114-step%228);
    const ready=regFrame(ctx,regAngry,index);
    canvas.classList.toggle('waiting',!ready);
    canvas.classList.toggle('angry',regAngry);
    if(ready)regPrevious=step;
    else ctx.clearRect(0,0,360,360);
  }
  if(regAngry||(enabled&&!document.hidden&&!$('#natsuki').hidden)||regPrevious===-1){
    regRaf=requestAnimationFrame(drawRegulus);
  }
}

// The MP3 is the clock for the profile reaction. A stalled voice holds its
// frame, and the 'ended' event returns control to the idle animation.
function setupVoicedFigure(figure,canvas,speech,name,voice,paint,text,duration){
  let idleStart=null,line=null,raf,previous;
  function draw(){
    cancelAnimationFrame(raf);
    if(theme!==name||figure.hidden||document.hidden)return;
    const now=performance.now();
    idleStart??=now;
    let seconds=(now-idleStart)/1000;
    if(line)seconds=line.fallback?(now-line.start)/1000:voice.currentTime;
    const step=Math.floor(seconds*30);
    if(previous!==step&&paint(canvas,!!line,step))previous=step;
    if(line||enabled)raf=requestAnimationFrame(draw);
  }
  function finish(){
    if(!line)return;
    clearTimeout(line.timer);
    line=null;
    voice.pause();
    figure.classList.remove('speaking');
    speech.textContent='';
    mixMusic(1);
    idleStart=null;
    previous=undefined;
    draw();
  }
  function fallback(){
    if(!line||line.fallback)return;
    // Keep the caption readable even when audio is blocked by the browser.
    line.fallback=true;
    line.start=performance.now()-voice.currentTime*1000;
    line.timer=setTimeout(finish,Math.max(0,duration-voice.currentTime*1000));
  }
  voice.addEventListener('ended',finish);
  voice.addEventListener('error',fallback);
  function react(){
    if(line)return;
    if(name==='diavolo')stopSoundtrack();
    const current=line={};
    previous=undefined;
    voice.currentTime=0;
    mixMusic(.18);
    speech.textContent=text;
    figure.classList.add('speaking');
    voice.play()?.catch(()=>{if(line===current)fallback()});
    draw();
  }
  function leave(){
    if(idleStart===null&&!line)return;
    finish();
    cancelAnimationFrame(raf);
    idleStart=null;
    previous=undefined;
    canvas.classList.remove('waiting','angry','blush');
  }
  return {draw,react,leave,finish,reacting:()=>!!line};
}

// The 30 fps clip changes expression at frame 119. The red flash belongs
// to the first frame of the reaction, never to the repeating idle motion.
function setupNatsuki(){
  const figure=$('#natsuki'),head=$('#natsukiHead'),speech=$('#natsuki [role=status]');
  const canvas=figure.querySelector('canvas'),ctx=canvas.getContext('2d');
  const voiced={
    diavolo:setupVoicedFigure(figure,canvas,speech,'diavolo',diavoloReply,paintDiavolo,'don’t touch me you impudent wrench',3448),
    echidna:setupVoicedFigure(figure,canvas,speech,'echidna',echidnaReply,paintEchidna,'Don’t worry, I’m not mad at you.',2168)
  };
  const idle=new Image(),mad=new Image();
  const columns=11,size=canvas.width,fps=30,madFrames=96;
  // Reverse between the two settled poses to avoid the cut at the loop seam.
  const first=3,last=117,range=last-first;
  let started=performance.now(),angry=false,raf,previous;
  function paint(sheet,index){
    ctx.drawImage(sheet,index%columns*size,Math.floor(index/columns)*size,size,size,0,0,size,size);
  }
  function reset(now){
    angry=false;
    started=now;
    previous=undefined;
    figure.classList.remove('speaking');
    speech.textContent='';
  }
  function draw(){
    const now=performance.now();
    let step=Math.floor((now-started)*fps/1000);
    if(angry&&step>=madFrames){
      reset(now);
      step=0;
    }
    if(step!==previous){
      previous=step;
      ctx.clearRect(0,0,size,size);
      if(!angry){
        paint(idle,last-Math.abs(step%(2*range)-range));
      }else{
        // Settle back into the first idle pose over the last 0.2 seconds.
        const blend=Math.max(0,1-(madFrames-step)/6);
        if(step>=madFrames-6)figure.classList.remove('speaking');
        ctx.save();
        ctx.globalAlpha=1-blend;
        paint(mad,step);
        if(blend){
          ctx.globalCompositeOperation='lighter';
          ctx.globalAlpha=blend;
          paint(idle,first);
        }
        ctx.restore();
      }
    }
    if(enabled||angry)raf=requestAnimationFrame(draw);
  }
  function refreshFigure(){
    cancelAnimationFrame(raf);
    figure.hidden=!$('.listening').hidden;
    for(const [name,actor] of Object.entries(voiced))if(name!==theme)actor.leave();
    if(voiced[theme]){
      if(angry)reset(performance.now());
      previous=undefined;
      head.disabled=false;
      label(head,'Tap '+profiles[theme].portrait);
      voiced[theme].draw();
      return;
    }
    if(frost.open)return;
    if(theme==='regulus'){
      head.disabled=false;
      label(head,'Tap Regulus Corneas');
      drawRegulus();
      return;
    }
    label(head,'Tap Natsuki’s head');
    if(idle.complete&&!idle.naturalWidth)figure.hidden=true;
    if(figure.hidden||document.hidden){
      reset(performance.now());
      return;
    }
    if(!idle.complete||!idle.naturalWidth)return;
    head.disabled=!mad.complete||!mad.naturalWidth;
    draw();
  }
  function endReaction(){
    // Cancel the outgoing line before playing another character's entrance.
    if(voiced[theme])voiced[theme].finish();
    else if(theme==='regulus')leaveRegulus();
    else if(angry)reset(performance.now());
    refreshFigure();
  }
  head.onclick=()=>{
    if(figure.hidden||frostScene||scene||bookScene||$('dialog[open]'))return;
    if(theme==='regulus'){reactRegulus();return}
    loadRegulus();
    // A second tap during the reaction opens the frost scene. The same
    // click path handles a mouse, touchscreen, and keyboard activation.
    const reacting=voiced[theme]?.reacting()??(angry&&performance.now()-started<madFrames*1000/fps);
    if(reacting){enterRegulus();return}
    if(voiced[theme]){voiced[theme].react();return}
    angry=true;
    previous=undefined;
    started=performance.now();
    speech.textContent="Don't touch me loser";
    figure.classList.add('speaking');
    refreshFigure();
  };
  idle.onload=mad.onload=refreshFigure;
  idle.onerror=()=>{if(theme==='natsuki'){cancelAnimationFrame(raf);figure.hidden=true}};
  idle.src='natsuki-idle.webp?v=2';
  mad.src='natsuki-mad.webp?v=2';
  mad.decode?.().catch(()=>{});
  return {refreshFigure,endReaction};
}

// Pointer and heart effects.
// Stars are painted once. Each petal has a compositor-friendly transform track.
const sky=$('#ambience'),field=$('#petalField'),front=$('#trails');
const bg=sky.getContext('2d'),fg=front.getContext('2d');
let w=0,h=0,wisps=[],last=0,loopId=0;
const settings=['petals','stars','trail','showSticker'];
// Start every theme with motion on. Changes in fx apply until the next page load.
let enabled=true;
const {refreshFigure:refreshNatsuki,endReaction}=setupNatsuki();
const petalSpeed=$('#petalSpeed'),petalToggle=$('#petals');
const flakes=[],glints=[];
petalSpeed.value='1.65'; // Fast
petalSpeed.onchange=()=>{
  enabled=petalToggle.checked=true;
  refresh();
};
for(const opt of settings){
  const input=$('#'+opt);
  const remember=opt==='stars'||opt==='showSticker';
  input.checked=remember?read(opt,true):true;
  input.onchange=()=>{
    if(remember)save(opt,input.checked);
    if(opt!=='showSticker'&&input.checked)enabled=true;
    refresh();
  };
}
// Player stickers use the original artwork in its native coordinates.
// The head pivots at the neck, leaving the seated pose on the player rim.
function setupSeat(){
  const seat=$('.player .seat'),canvas=seat.querySelector('canvas'),ctx=canvas.getContext('2d');
  if(!ctx||typeof Path2D==='undefined')return ()=>{};
  // Each eye has a clipping outline, two corners and a vertical travel distance.
  const poses={
    natsuki:{
      img:$('#natsukiSeat'),neck:[141,194],
      body:new Path2D('M116 205L125 191H165L182 206H288V343H0V207Z'),
      head:new Path2D('M0 0H288V202H177L164 191Q140 198 123 195L117 202H0Z'),
      eyes:[
        [new Path2D('M88 136Q106 126 122 134L122 162L100 163Q92 153 88 136'),89,141,121,141,19],
        [new Path2D('M154 137L175 127L186 130L188 134L186 161L155 161Z'),155,141,188,139,19]
      ],
      skin:'#fdf7e8',lash:'#361629'
    },
    diavolo:{
      img:$('#diavoloSeat'),neck:[119,142],
      body:new Path2D('M0 199H82L93 188L70 164L90 146L106 140H155L163 165L171 178L181 205H225V321H0Z'),
      head:new Path2D('M0 0H225V199H178L164 178L145 188L160 170Q143 178 120 181L143 164Q121 168 108 166L129 155L122 140Q109 145 101 142L107 169L102 195L83 202H0Z'),
      hand:new Path2D('M65 157L76 148L86 149L94 157L107 166L108 180L101 194L84 188L80 178L68 173Z'),
      eyes:[
        [new Path2D('M78 111Q89 107 98 115L90 127L81 122Z'),78,116,97,115,9],
        [new Path2D('M111 110Q116 106 119 95Q133 84 141 94L140 108L125 117Z'),111,109,140,95,13]
      ],
      skin:'#f5d9bf',lash:'#341629'
    }
  };
  function layer(img,shape){
    ctx.save();ctx.clip(shape);ctx.drawImage(img,0,0);ctx.restore();
  }
  function eyelids(pose,amount){
    if(!amount)return;
    for(const [mask,x,y,x2,y2,depth] of pose.eyes){
      ctx.save();ctx.clip(mask);
      if(pose===poses.diavolo){
        const shade=ctx.createLinearGradient(x,y-depth*.5,x2,y2+depth*2);
        shade.addColorStop(0,'#b57966');
        shade.addColorStop(.48,pose.skin);
        shade.addColorStop(1,'#eda982');
        ctx.fillStyle=shade;
      }else ctx.fillStyle=pose.skin;
      // The upper lid sweeps down while the lower lid rises to meet it.
      const a=depth*.55*amount,b=depth*(1.3-.75*amount);
      const mid=(x+x2)/2,curve=(y+y2)/2+depth*(1.6*amount-.65);
      ctx.beginPath();ctx.moveTo(x-4,y+a);ctx.quadraticCurveTo(mid,curve,x2+3,y2+a);
      ctx.lineTo(x2+4,y2-22);ctx.lineTo(x-4,y-22);ctx.fill();
      ctx.beginPath();ctx.moveTo(x-4,y+b);ctx.quadraticCurveTo(mid,curve+4*depth*(1-amount),x2+4,y2+b);
      ctx.lineTo(x2+4,y2+26);ctx.lineTo(x-4,y+26);ctx.fill();
      ctx.fillStyle=pose.lash;
      ctx.beginPath();ctx.moveTo(x,y+a-1);
      ctx.quadraticCurveTo(mid,curve-3,x2,y2+a-1);
      ctx.quadraticCurveTo(mid,curve+4.5,x,y+a-1);ctx.fill();
      ctx.restore();
    }
  }
  function draw(pose,nod,blink){
    const [x,y]=pose.neck;
    const angle=pose===poses.diavolo?-.065:.047;
    const dip=pose===poses.diavolo?7:9;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(nod===0&&blink===0){ctx.drawImage(pose.img,0,0);return}
    layer(pose.img,pose.body);
    ctx.save();
    ctx.translate(x,y+dip*nod);ctx.rotate(nod*angle);ctx.translate(-x,-y);
    layer(pose.img,pose.head);
    eyelids(pose,blink);
    ctx.restore();
    if(pose.hand)layer(pose.img,pose.hand);
  }

  // At rest only a timer for the next blink is needed. Wait for
  // actual playback so loading, failed play requests and voice clips stay still.
  let pose,song,rate=0,phase=0,strength=0,previous,nextBlink,raf,timer;
  function tick(now){
    const dt=Math.min(80,Math.max(0,now-previous));
    previous=now;
    const speed=song===audio&&!audio.paused&&!audio.ended?rate:0;
    if(speed){
      strength=Math.min(1,strength+dt/180);
      phase=(phase+dt*speed/2150)%1;
    }else{
      strength=Math.max(0,strength-dt/190);
      if(!strength)phase=0;
    }
    const nod=(1-Math.cos(2*Math.PI*phase))*.5*strength;
    if(now>=nextBlink+215)nextBlink=now+random(3100,5700);
    const elapsed=now-nextBlink;
    const blink=ease(0,76,elapsed)*(1-ease(106,215,elapsed));
    draw(pose,nod,blink);
    if(speed||strength||elapsed>=0)raf=requestAnimationFrame(tick);
    else timer=setTimeout(()=>{raf=requestAnimationFrame(tick)},-elapsed);
  }
  function sync(newRate=rate){
    rate=newRate;
    clearTimeout(timer);cancelAnimationFrame(raf);
    const next=poses[theme];
    const active=next&&next.img.naturalWidth&&enabled&&!document.hidden&&!frost.open&&!$('.player').hidden;
    canvas.hidden=!active;
    seat.classList.toggle('ready',!!active);
    if(!active){pose=null;return}
    const now=performance.now();
    if(next!==pose){
      pose=next;
      canvas.width=pose.img.naturalWidth;
      canvas.height=pose.img.naturalHeight;
      previous=now;strength=phase=0;
      nextBlink=now+random(1800,3600);
    }
    tick(now);
  }
  for(const {img} of Object.values(poses))img.addEventListener('load',()=>sync());
  for(const {audio:track} of [natsukiTrack,diavoloTrack]){
    track.addEventListener('playing',()=>{
      if(audio===track&&!track.paused){song=track;sync()}
    });
    for(const event of ['pause','waiting','ended','emptied','error']){
      track.addEventListener(event,()=>{if(song===track){song=null;sync()}});
    }
  }
  return sync;
}
const refreshSeat=setupSeat();

// Build the large background clock once. Keep the entrance clock and favicon static assets.
function createBackgroundClock(){
  const backdrop=$('.sky');
  const numerals=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
  const hours=numerals.map((numeral,i)=>`
    <g transform="rotate(${i*30} 300 300)">
      <path d="M300 20v12M298 20l2-7 2 7Z" stroke-width="2"/>
      <path d="M300 33l4 6-4 6-4-6Z" fill="#fff1bd"/>
      <path d="M300 82l2 10-2 12-2-12Z"/>
      <text x="300" y="71" fill="#ffdfa6" stroke="none">${numeral}</text>
    </g>`).join('');
  const rings=[[290,.8],[283,2],[253,.8],[220,1.7],[211,.6],[165,.7]]
    .map(([r,line])=>`<circle cx="300" cy="300" r="${r}" stroke-width="${line}"/>`).join('');
  backdrop.insertAdjacentHTML('beforeend',`
    <style>
      .crimson .sky::before{content:none}
      #backgroundClock{
        display:none;position:absolute;width:max(41rem,67vw);height:auto;aspect-ratio:1;
        top:-25%;right:-19%;opacity:.16;transform:rotate(12deg);
        mask-image:linear-gradient(215deg,#000 25%,#0009 60%,transparent 90%);
        stroke:#ffd18a;stroke-width:1;stroke-linejoin:miter;stroke-linecap:butt;
      }
      .crimson #backgroundClock{display:block}
      #backgroundClock .hand{transform-box:view-box;transform-origin:50% 50%}
    </style>
    <svg id="backgroundClock" viewBox="0 0 600 600" aria-hidden="true">
      <defs>
        <linearGradient id="handGold" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#ffaf5f"/><stop offset=".45" stop-color="#ffe6b4"/><stop offset="1" stop-color="#ff8c90"/>
        </linearGradient>
      </defs>
      ${rings}
      <circle cx="300" cy="300" r="272" pathLength="1200" stroke-dasharray="1.3 18.7" stroke-width="9"/>
      <g font-family="Georgia,serif" font-size="23" text-anchor="middle">${hours}</g>
      <g fill="url(#handGold)" stroke="none">
        <g class="hand long"><path d="M300 88l6 77-4 17v155l-2 16-2-16V182l-4-17Z" transform="rotate(53 300 300)"/></g>
        <g class="hand short"><path d="M300 149l8 30-5 27v120l-3 24-3-24V206l-5-27Z" transform="rotate(-55 300 300)"/></g>
        <circle cx="300" cy="300" r="8"/>
      </g>
      <circle cx="300" cy="300" r="15"/>
    </svg>`);
  // With the shared Fast multiplier, one turn takes 10 seconds and 120 seconds.
  return $$('#backgroundClock .hand').map(hand=>hand.animate?.(
    [{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],
    {duration:16500*(hand.classList.contains('short')?12:1),iterations:Infinity,easing:'linear'}
  ));
}
let clockHands,iceMotions,bookMotions;
function startBookMotions(){
  return [
    $('#archive .aura').animate?.([{transform:'rotate(0deg)'},{transform:'rotate(-360deg)'}],
      {duration:180000,iterations:Infinity}),
    $('#archive .wings').animate?.([
      {transform:'translate(-50%,25%) rotate(-17deg) scaleX(.8)'},
      {transform:'translate(20%,-10%) rotate(10deg) scaleX(1)'},
      {transform:'translate(90%,25%) rotate(18deg) scaleX(.7)'}
    ],{duration:9200,direction:'alternate',easing:'ease-in-out',iterations:Infinity}),
    ...$$('#archive .tome i').map((page,i)=>page.animate?.([
      {transform:'rotateY(0)',opacity:0},
      {transform:'rotateY(-35deg)',opacity:.54,offset:.18},
      {transform:'rotateY(-142deg)',opacity:.52,offset:.54},
      {transform:'rotateY(-180deg)',opacity:0,offset:.72},
      {transform:'rotateY(-180deg)',opacity:0}
    ],{duration:10000,delay:-i*3220,iterations:Infinity,easing:'ease-in-out'}))
  ];
}
function startIceMotions(){
  const spin=(element,direction,duration)=>element.animate?.(
    [{transform:'rotate(0deg)'},{transform:'rotate('+direction+'turn)'}],
    {duration,iterations:Infinity,easing:'linear'});
  return [
    spin($('#lionHeart .orbit'),1,165000),spin($('#lionHeart .inner'),-1,99000),
    $('#lionHeart .crystal').animate?.(
      [{transform:'scale(.965)',opacity:.28},{transform:'scale(1.02)',opacity:.46}],
      {duration:4900,iterations:Infinity,direction:'alternate',easing:'ease-in-out'})
  ];
}
function setMotionRate(motion,rate){
  if(!motion)return;
  if(!rate){motion.pause();return}
  if(motion.updatePlaybackRate)motion.updatePlaybackRate(rate);
  else motion.playbackRate=rate;
  if(motion.playState!=='running')motion.play();
}
function refresh(){
  refreshNatsuki();
  $('#effects').setAttribute('aria-pressed',String(enabled));
  $('.sticker').hidden=!$('#showSticker').checked;
  sky.hidden=!enabled||!$('#stars').checked;
  for(const dot of glints)dot.hidden=sky.hidden;
  const visible=enabled&&petalToggle.checked;
  const rate=visible&&!document.hidden&&!frost.open?Number(petalSpeed.value):0;
  refreshSeat(rate);
  for(const {node,motion} of flakes){
    node.hidden=!visible;
    setMotionRate(motion,rate);
  }
  if(theme==='regulus'&&!iceMotions)iceMotions=startIceMotions();
  for(const m of iceMotions||[])setMotionRate(m,theme==='regulus'?rate:0);
  if(theme==='diavolo'&&!clockHands)clockHands=createBackgroundClock();
  for(const hand of clockHands||[])setMotionRate(hand,theme==='diavolo'?rate:0);
  if(theme==='echidna'&&!bookMotions)bookMotions=startBookMotions();
  for(const motion of bookMotions||[])setMotionRate(motion,theme==='echidna'?rate:0);
  if(!enabled||!$('#trail').checked){
    wisps=wisps.filter(p=>p.heart);
    if(!wisps.length)fg.clearRect(0,0,w,h);
  }
}
$('#effects').onclick=()=>{
  enabled=!enabled;
  if(enabled&&!settings.slice(0,3).some(k=>$('#'+k).checked)){
    $('#stars').checked=true;save('stars',true);
  }
  refresh();
};
const random=(lo,hi)=>lo+Math.random()*(hi-lo);
function star(c,x,y,r){
  c.beginPath();c.moveTo(x,y-r*1.25);
  c.quadraticCurveTo(x+r*.12,y-r*.12,x+r,y);
  c.quadraticCurveTo(x+r*.12,y+r*.12,x,y+r*1.25);
  c.quadraticCurveTo(x-r*.12,y+r*.12,x-r,y);
  c.quadraticCurveTo(x-r*.12,y-r*.12,x,y-r*1.25);c.fill();
}
function seedStars(){
  bg.save();
  bg.clearRect(0,0,w,h);
  bg.fillStyle=theme==='echidna'?'#ffffff':theme==='regulus'?'#d2f5ff':theme==='natsuki'?'#fff0f9':'#ffe6b4';
  bg.shadowColor='#fff1f6';bg.shadowBlur=5;
  const count=Math.round(Math.min(280,Math.max(70,w*h/6400)));
  while(glints.length)glints.pop().remove();
  for(let i=0;i<count;i++){
    const x=random(0,w),y=random(0,h);
    if(i%10===0){
      const dot=document.createElement('i'),r=random(6,14);
      dot.className='twinkle';
      Object.assign(dot.style,{left:x+'px',top:y+'px',width:r+'px',height:r*1.3+'px',
        animationDuration:random(1.7,4)+'s',animationDelay:random(-6,0)+'s'});
      glints.push(dot);field.append(dot);
    }else{
      bg.globalAlpha=random(.2,.85);
      bg.beginPath();bg.arc(x,y,random(.5,1.7),0,7);bg.fill();
    }
  }
  bg.restore();
}
function makePetal(progress){
  const node=document.createElement('i');
  const depth=Math.random(),size=10+depth*20,phase=random(0,Math.PI*2);
  const seconds=random(.92,1.08)*(20-depth*10.8);
  const origin=random(0,1),sway=random(17,46),drift=random(-85,42);
  const speed=random(.78,1.24),turn=random(1.05,1.9),tilt=random(-1.2,1.2);
  const spin=random(-.24,.24);
  Object.assign(node.style,{width:size+'px',height:size*2/3+'px',opacity:.42+depth*.47});
  field.append(node);
  // A shared, slow breeze and independent tumbling. Every wrap is offscreen.
  function keyframes(){
    const steps=Math.ceil(seconds*7);
    return Array.from({length:steps+1},(_,i)=>{
      const u=i/steps,t=u*seconds,wave=Math.sin(t*speed+phase);
      const x=origin*w+drift*(u-.5)+sway*wave+18*Math.sin(t*.52+phase*.3);
      const y=-36+(h+72)*u+5*Math.sin(t*1.65+phase);
      const angle=tilt+.74*wave+t*spin+.14*Math.sin(2.1*t+phase);
      const fold=.63+.36*Math.cos(t*turn+phase);
      return {transform:'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) rotate('+angle.toFixed(4)+'rad) scaleY('+fold.toFixed(4)+')'};
    });
  }
  const frames=keyframes();
  const motion=node.animate?.(frames,{duration:seconds*1000,iterations:Infinity,easing:'linear'});
  if(motion)motion.currentTime=seconds*1000*progress;
  else node.style.transform=frames[Math.floor(progress*frames.length)].transform;
  return {node,motion,keyframes};
}
function size(){
  const ratio=Math.min(devicePixelRatio||1,2);
  w=innerWidth;h=innerHeight;
  for(const c of [sky,front]){
    c.width=Math.floor(w*ratio);c.height=Math.floor(h*ratio);
    c.getContext('2d').setTransform(ratio,0,0,ratio,0,0);
  }
  seedStars();
  const count=Math.round(Math.max(23,Math.min(78,w*h/22500)));
  while(flakes.length>count){
    const p=flakes.pop();p.motion?.cancel();p.node.remove();
  }
  for(const p of flakes)p.motion?.effect.setKeyframes(p.keyframes());
  const add=count-flakes.length;
  for(let i=0;i<add;i++)flakes.push(makePetal((i+Math.random())/add));
  refresh();
}
const heart=new Path2D('M0 1C-2-.38-.68-1.52 0-.57 .68-1.52 2-.38 0 1Z');
function render(now){
  cancelAnimationFrame(loopId);
  const dt=Math.min(.06,Math.max(0,(now-last)/1000));
  last=now;
  fg.clearRect(0,0,w,h);
  wisps=wisps.filter(p=>now<p.end);
  for(const p of wisps){
    const fade=Math.min(1,(p.end-now)/p.life);
    p.x+=p.vx*dt;p.y+=p.vy*dt;
    fg.save();fg.globalAlpha=fade;fg.fillStyle=p.color;
    if(p.heart&&theme!=='diavolo'&&theme!=='echidna'){
      fg.translate(p.x,p.y);fg.rotate(p.vx/200);fg.scale(p.r,p.r);fg.fill(heart);
    }else star(fg,p.x,p.y,p.r*fade);
    fg.restore();
  }
  if(wisps.length)loopId=requestAnimationFrame(render);
}
function burst(el){
  const b=el.getBoundingClientRect();
  if(reduce){toast(theme==='diavolo'||theme==='echidna'?'✦':'♡');return}
  const palette=theme==='echidna'?['#bcbcbc','#fff']:theme==='regulus'?['#9ddaFF','#fff']:theme==='diavolo'?['#ffe4a8','#ffb350']:['#ff86b3','#ffe6f2'];
  for(let i=0;i<13;i++){
    const life=random(650,1350);
    wisps.push({heart:true,x:b.x+b.width/2,y:b.y+b.height/2,r:random(3,10),vx:random(-120,120),vy:random(-190,-55),life,end:performance.now()+life,color:palette[i%2]});
  }
  render(performance.now());
}
$('#heart').onclick=e=>burst(e.currentTarget);
for(const event of ['pointerenter','focus']){
  $('.sticker').addEventListener(event,loadEchidna);
}
$('.sticker').onclick=enterLibrary;
let moved=0;
addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||!enabled||!$('#trail').checked||e.timeStamp-moved<30||$('dialog[open]'))return;
  moved=e.timeStamp;
  wisps.push({x:e.clientX,y:e.clientY,r:random(2,7),vx:random(-14,14),vy:random(15,44),life:440,end:performance.now()+440,color:theme==='echidna'?'#e9fff6':theme==='regulus'?(Math.random()<.5?'#8ddaff':'#fff'):theme==='diavolo'?'#ffce82':Math.random()<.5?'#ffb2cd':'#fff7ff'});
  if(wisps.length===1)render(performance.now());
});
size();
let resizeTimer;
addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(size,130);
});
document.addEventListener('visibilitychange',refresh);
