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
const soundtrack=$('#soundtrack');
const natsukiTrack={
  audio:$('#music'),title:$('#title').textContent,artist:$('.artist').textContent,
  cover:$('.cover img').getAttribute('src'),url:$('#title').href,duration:+seek.max
};
const diavoloTrack={
  audio:$('#diavoloMusic'),title:'Black Hole Sun',artist:'Soundgarden',duration:320.16,
  cover:'black-hole-sun.jpg',url:'https://open.spotify.com/track/2EoOZnxNgtmZaD8uUmz2nD'
};
let audio=natsukiTrack.audio;
let dragging=false,pendingSeek=null;
const songFile=diavoloTrack.audio.src;
let songBuffer=null;
// A complete local source can seek even on hosts that ignore Range requests.
// Start fetching on the first club tap, while the introduction plays.
function prepareSong(){
  const next=diavoloTrack.audio;
  if(location.protocol==='file:'||!window.fetch||!URL.createObjectURL)return;
  songBuffer??=fetch(songFile).then(response=>{
    if(!response.ok)throw Error('Song download failed');
    return response.blob();
  }).then(blob=>{
    if(!blob.size)throw Error('Empty song');
    return URL.createObjectURL(blob);
  }).catch(()=>{songBuffer=null;return songFile});
  songBuffer.then(url=>{
    // The direct file may already be playing. Never restart it.
    if(audio!==next&&next.src!==url)next.src=url;
  });
}
diavoloTrack.audio.addEventListener('error',()=>{
  // Fall back to the indexed MP3 if this browser disallows blob media.
  const next=diavoloTrack.audio;
  if(!next.src.startsWith('blob:'))return;
  URL.revokeObjectURL(next.src);
  next.src=songFile;
  songBuffer=null;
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
  volume.style.setProperty('--thumb','hsl(334 100% '+(100-v*.31)+'%)');
  volume.setAttribute('aria-valuetext',v+'%');
  audio.volume=v/100;
  audio.muted=v===0;
  soundtrack.volume=v/100;
  soundtrack.muted=v===0;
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
  if(audio===diavoloTrack.audio&&songBuffer&&audio.src===songFile&&
     (!ranges.length||ranges.end(ranges.length-1)<target)){
    request.waiting=true;
    const url=await songBuffer;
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
  const start=track===diavoloTrack||!audio.paused;
  const loop=audio.loop;
  dragging=false;
  pendingSeek=null;
  audio.pause();
  audio=track.audio;
  audio.loop=loop;
  audio.volume=+volume.value/100;
  audio.muted=+volume.value===0;
  if(track===diavoloTrack)audio.currentTime=0;
  $('#title').textContent=$('.listening h2').textContent=track.title;
  $('.artist').textContent=$('.listening p').textContent=track.artist;
  $('#title').href=$('.cover').href=track.url;
  $('.cover img').src=$('.vinyl img').src=track.cover;
  $('.vinyl img').alt=track.title+' cover';
  seek.max=track.duration;
  reflectTime();
  reflectPlaying();
  if(start)playSong();
}
play.onclick=togglePlay;
for(const track of [natsukiTrack,diavoloTrack]){
  for(const ev of ['play','pause','ended','error'])track.audio.addEventListener(ev,reflectPlaying);
  for(const ev of ['timeupdate','loadedmetadata','durationchange','seeked'])track.audio.addEventListener(ev,syncPosition);
}
reflectTime();
const art=$('#art'),panel=$('#panel'),reaction=$('#reaction'),reactionGif=$('#reactionGif');
art.setAttribute('aria-label','Natsuki dunking a basketball');
$('#portrait').onclick=()=>art.showModal();
const club=$('#club'),caption=$('#reactionCaption');
const warning=caption.textContent;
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
  dio:{
    title:'ramen ⋆ DIO',colour:'#0a201d',icon:'world.svg',portrait:'DIO',
    character:'DIO · The World',series:"JoJo's Bizarre Adventure",sticker:'DIO',
    falling:'stars',speed:'Star',track:natsukiTrack
  }
};
function setProfile(name){
  const profile=profiles[name],home=name==='natsuki',crimson=name==='diavolo';
  theme=name;
  switchTrack(profile.track);
  document.body.classList.toggle('crimson',crimson);
  document.body.classList.toggle('dio',name==='dio');
  seedStars();
  refresh();
  document.title=profile.title;
  $('meta[name=theme-color]').content=profile.colour;
  $('link[rel=icon]').href=profile.icon;
  $('.avatar').setAttribute('aria-label',profile.portrait);
  art.setAttribute('aria-label',profile.portrait);
  $('#club img').hidden=!home;
  $('.diavolo-icon').hidden=!crimson;
  $('.dio-icon').hidden=name!=='dio';
  $('#character').textContent=profile.character;
  $('#series').textContent=profile.series;
  label(club,home?'Show Natsuki’s reaction':'Return to Natsuki');
  club.setAttribute('aria-haspopup',home?'dialog':'false');
  icon($('#heart'),crimson?'frog':'heart');
  label($('#heart'),crimson?'Frog sparkles':'Send a heart');
  icon($('.sticker'),home?'heart':'spark');
  label($('.sticker'),profile.sticker+' sticker');
  $('.chibi').setAttribute('aria-label',profile.sticker+' chibi sticker');
  $('#stickerLabel').textContent=profile.sticker+' sticker';
  $('#fallingLabel').textContent='Falling '+profile.falling;
  $('#speedLabel').textContent=profile.speed+' speed';
  if(!reduce&&name!=='dio'){
    for(const el of $$('.card,.player,.sticker')){
      el.animate?.([{opacity:.44,transform:'translateY(7px)'},{opacity:1}],{duration:600,easing:'ease-out'});
    }
  }
}

// Two GIF loops, then Diavolo at 4.270 s. Retain 70% of the previous
// 4.260 s hold. The new audio mix has the voice at 6.562 s and VFX at 7.252 s.
const cut=2*16*.12, entrance=cut+.43, erase=entrance+4.26*.70;
const frameDuration=1001/24000,impactFrame=11,impact=impactFrame*frameDuration;
let scene=null;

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
  if(theme!=='natsuki'){stopSoundtrack();setProfile('natsuki');return}
  if(scene||reaction.open)return;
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
  const next=diavoloTrack.audio;
  prepareSong();
  next.preload=songBuffer?'metadata':'auto';
  next.muted=true;
  next.play()?.catch(()=>{});
  next.pause();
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
  refreshNatsuki();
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

// Keep the hidden head-tap route separate from the two-loop club scene.
const timeStop=$('#timeStop');
function enterDio(trigger){
  if(timeStop.open||scene||theme!=='natsuki')return;
  const reveal=()=>{
    setProfile('dio');
    if($('.profile').hidden)mode('');
  };
  if(!enabled){
    reveal();
    club.focus({preventScroll:true});
    return;
  }
  const box=trigger.getBoundingClientRect();
  timeStop.style.setProperty('--x',(box.left+box.width/2)+'px');
  timeStop.style.setProperty('--y',(box.top+box.height/2)+'px');
  timeStop.showModal();
  refresh();
  // Change the underlying page while the gold wave covers it. Escape
  // before the reveal cancels just this transition, leaving music intact.
  const swap=setTimeout(()=>{if(timeStop.open)reveal()},reduce?140:760);
  const finish=setTimeout(()=>timeStop.close(),reduce?340:1350);
  timeStop.onclose=()=>{
    clearTimeout(swap);
    clearTimeout(finish);
    refresh();
    if(theme==='dio')club.focus({preventScroll:true});
  };
}

// The 30 fps clip changes expression at frame 119. The red flash belongs
// to the first frame of the reaction, never to the repeating idle motion.
function setupNatsuki(){
  const figure=$('#natsuki'),head=$('#natsukiHead'),speech=$('#natsuki [role=status]');
  const canvas=figure.querySelector('canvas'),ctx=canvas.getContext('2d');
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
    figure.hidden=theme!=='natsuki'||!$('.listening').hidden;
    if(timeStop.open&&!figure.hidden)return;
    if(figure.hidden||document.hidden){
      reset(performance.now());
      return;
    }
    if(!idle.complete||!idle.naturalWidth)return;
    head.disabled=!mad.complete||!mad.naturalWidth;
    draw();
  }
  head.onclick=()=>{
    if(figure.hidden||timeStop.open||scene)return;
    // Check elapsed time too, in case the last frame was delayed.
    if(angry&&performance.now()-started<madFrames*1000/fps){
      reset(performance.now());
      enterDio(head);
      return;
    }
    angry=true;
    previous=undefined;
    started=performance.now();
    speech.textContent="Don't touch me loser";
    figure.classList.add('speaking');
    refreshFigure();
  };
  idle.onload=mad.onload=refreshFigure;
  idle.onerror=()=>{cancelAnimationFrame(raf);figure.remove()};
  idle.src='natsuki-idle.webp?v=2';
  mad.src='natsuki-mad.webp?v=2';
  mad.decode?.().catch(()=>{});
  return refreshFigure;
}

// Pointer and heart effects.
// Stars are painted once. Each petal has a compositor-friendly transform track.
const sky=$('#ambience'),field=$('#petalField'),front=$('#trails');
const bg=sky.getContext('2d'),fg=front.getContext('2d');
let w=0,h=0,wisps=[],last=0,loopId=0;
const settings=['petals','stars','trail','showSticker'];
// Start every theme with motion on. Changes in fx apply until the next page load.
let enabled=true;
const refreshNatsuki=setupNatsuki();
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
let clockHands;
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
  const rate=visible&&!document.hidden&&!timeStop.open?Number(petalSpeed.value):0;
  for(const {node,motion} of flakes){
    node.hidden=!visible;
    setMotionRate(motion,rate);
  }
  if(theme==='diavolo'&&!clockHands)clockHands=createBackgroundClock();
  for(const hand of clockHands||[])setMotionRate(hand,theme==='diavolo'?rate:0);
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
  bg.fillStyle=theme==='natsuki'?'#fff0f9':'#ffe6b4';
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
    if(p.heart&&theme!=='diavolo'){
      fg.translate(p.x,p.y);fg.rotate(p.vx/200);fg.scale(p.r,p.r);fg.fill(heart);
    }else star(fg,p.x,p.y,p.r*fade);
    fg.restore();
  }
  if(wisps.length)loopId=requestAnimationFrame(render);
}
function burst(el){
  const b=el.getBoundingClientRect();
  if(reduce){toast(theme==='diavolo'?'✦':'♡');return}
  const palette=theme==='dio'?['#73ffb9','#ffe391']:theme==='diavolo'?['#ffe4a8','#ffb350']:['#ff86b3','#ffe6f2'];
  for(let i=0;i<13;i++){
    const life=random(650,1350);
    wisps.push({heart:true,x:b.x+b.width/2,y:b.y+b.height/2,r:random(3,10),vx:random(-120,120),vy:random(-190,-55),life,end:performance.now()+life,color:palette[i%2]});
  }
  render(performance.now());
}
$('#heart').onclick=e=>burst(e.currentTarget);
$('.sticker').onclick=e=>burst(e.currentTarget);
let moved=0;
addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||!enabled||!$('#trail').checked||e.timeStamp-moved<30||$('dialog[open]'))return;
  moved=e.timeStamp;
  wisps.push({x:e.clientX,y:e.clientY,r:random(2,7),vx:random(-14,14),vy:random(15,44),life:440,end:performance.now()+440,color:theme==='dio'?(Math.random()<.5?'#72ffc4':'#ffe28b'):theme==='diavolo'?'#ffce82':Math.random()<.5?'#ffb2cd':'#fff7ff'});
  if(wisps.length===1)render(performance.now());
});
size();
let resizeTimer;
addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(size,130);
});
document.addEventListener('visibilitychange',refresh);
