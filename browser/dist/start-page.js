import {t,onLanguageChange,translateTree} from './i18n.js?v=123';
import {defaultPhysicsFor} from './physics-settings.js?v=115';
import {renderThreeAnnouncement,loadThreeAnnouncement} from './announcement.js?v=115';
import {CURRENT_RULE,ruleFor,valueFor} from './merge-rules.js?v=115';
import {BOTTLES} from './bottles.js?v=115';
import {BOTTLE_UNLOCK_ORDER} from './bottle-access.js?v=115';
import {radiusFor} from './engine.js?v=115';
import {RoomClient} from './room-client.js?v=115';
import {isLabBottle,LAB_BOTTLE_ID} from './lab.js?v=122';
const colors=['#eaaa8c','#e6c87f','#afc4a0','#9abfcb','#b6abca','#d9a3b7','#80b6a6','#d8ab71','#9faed0','#d5c788','#c395c6','#e49e7d'];
const $=id=>document.getElementById(id);
const blobCaption='<span class="blob-caption" aria-hidden="true">•ᴗ•</span>';
const setPrimaryLabel=(id,label)=>{$(id).innerHTML=`${t(label)} ${blobCaption}`;};
export function createStartPage(hooks){
  let rule=CURRENT_RULE;
  let mode='classic',bottleId=hooks.initialBottle,room=null,connected=false,matchKey='',page='home',busy=false,readyBottle=null,choosingRoomBottle=false;
  let menuStatus='';
  const labMode=()=>mode==='heated-lab';
  const bottleRule=()=>labMode()?'two':rule.id;
  const bottleAvailable=id=>labMode()?isLabBottle(id):hooks.canChooseBottle(id,bottleRule());
  function setMenuStatus(message){menuStatus=message;$('menu-status').textContent=t(message);}
  const client=new RoomClient({
    getProgress:r=>hooks.getProgress(r),
    onStatus:(state,message)=>{
      connected=state==='connected';setMenuStatus(message);
      $('match-connection').textContent=t(connected?'Connected':state==='connecting'?'Connecting…':'Reconnecting…');
      if(room){hooks.updateMatch(room,connected);renderRoom();}
    },
    onRoom:(r,online)=>{
      if(!r)return;
      if((r.mergeMode??'two')!==rule.id)switchMergeMode(r.mergeMode??'two',r.code);
      room=r;connected=online;bottleId=r.bottleId;hooks.selectBottle?.(bottleId,'multiplayer');
      hooks.updateMatch(r,online);renderRoom();
      const key=`${r.code}:${r.round}`;
      if(r.phase==='playing'&&key!==matchKey){matchKey=key;setPage('game');hooks.enterMatch(r,online);}
      if($('opponent-dialog').open)drawOpponent();
    }
  });
  function setPage(next){
    if(next==='home')hooks.selectBottle?.(bottleId,'classic');
    if(page==='game'&&next!=='game')hooks.suspend();page=next;
    $('start-page').classList.toggle('hidden',next==='game');$('game-layout').classList.toggle('hidden',next!=='game');
    $('mode-home').classList.toggle('hidden',next!=='home');$('mode-setup').classList.toggle('hidden',next!=='setup');
    renderMergeMode(next==='game'&&labMode()?ruleFor('two'):rule);
    document.body.dataset.page=next==='game'?'game':'menu';document.body.dataset.mode=mode;
    hooks.onPage(next==='game'?'game':'menu');
    if(next==='game'){
      requestAnimationFrame(hooks.onShown);$('match-bar').classList.toggle('hidden',mode!=='multiplayer');
    }
    else window.scrollTo({top:0});
  }
  function renderBottles(){
    if(!room&&!bottleAvailable(bottleId)){bottleId=labMode()?LAB_BOTTLE_ID:'classic';readyBottle=null;hooks.selectBottle?.(bottleId,mode);}
    const start=$('classic-actions');
    for(const button of document.querySelectorAll('[data-bottle]')){
      const allowed=!labMode()||isLabBottle(button.dataset.bottle);
      button.classList.toggle('hidden',!allowed);
      const locked=!bottleAvailable(button.dataset.bottle);
      const ready=!room&&readyBottle===button.dataset.bottle;
      button.setAttribute('aria-pressed',String(button.dataset.bottle===bottleId));
      button.disabled=locked||busy||!!room&&(!connected||room.you!==0||!['lobby','finished'].includes(room.phase));
      button.dataset.locked=String(locked);
      let lock=button.querySelector('.bottle-lock');
      if(!lock){lock=document.createElement('small');lock.className='bottle-lock';lock.id='bottle-lock-'+button.dataset.bottle;button.append(lock);}
      const previous=BOTTLE_UNLOCK_ORDER[BOTTLE_UNLOCK_ORDER.indexOf(button.dataset.bottle)-1];
      lock.textContent=previous?t('Locked · reach {value} in {bottle}',{value:ruleFor(bottleRule()).milestone,bottle:t(BOTTLES[previous].name)}):'';
      lock.classList.toggle('hidden',!locked);
      button.dataset.ready=String(ready);
      if(ready){
        button.id='classic-play';button.setAttribute('aria-label',t(`Start game · ${BOTTLES[bottleId].name}`));
        button.setAttribute('aria-describedby','classic-save-note');button.append(start);
      }else{
        if(button.id==='classic-play')button.removeAttribute('id');
        button.removeAttribute('aria-label');
        if(locked)button.setAttribute('aria-describedby',lock.id);else button.removeAttribute('aria-describedby');
      }
    }
    start.classList.toggle('hidden',!readyBottle||!!room);
    start.querySelector('strong').textContent=t(busy?'Connecting…':'Start game');
    if(readyBottle){
      start.querySelector('.bottle-start-name').textContent=t(BOTTLES[readyBottle].name);
      $('classic-save-note').textContent=t(mode==='multiplayer'?'Create a room and invite a friend':(labMode()?hooks.heatedLabStatus(readyBottle):hooks.classicStatus(readyBottle))?'Continue your saved pile':'A fresh little pile');
    }
    $('bottle-options').classList.toggle('hidden',!!room&&!choosingRoomBottle);
    const next=labMode()?null:hooks.nextBottleUnlock(bottleRule());
    $('bottle-unlock-note').classList.toggle('hidden',!next);
    $('bottle-unlock-note').textContent=next?t('Merge {value} in {bottle} to unlock {next}.',{value:next.value,bottle:t(BOTTLES[next.from].name),next:t(BOTTLES[next.to].name)}):'';
    $('multiplayer-name').classList.toggle('hidden',mode!=='multiplayer'||!!room);
  }
  function renderSetupText(){
    $('mode-title').textContent=t(labMode()?'Heated Lab':mode==='multiplayer'?'Multiplayer':rule.id==='three'?'Three Combine':'Classic');
    $('mode-eyebrow').classList.toggle('hidden',!labMode());$('mode-eyebrow').textContent=t('Two Combine');
    $('mode-description').textContent=t(mode==='multiplayer'?'Choose a bottle, tap Start game, or join with a code.':'Choose a bottle, then tap Start game.');
    $('mode-back').textContent=t(room?(room.phase==='playing'?'← Leave room · forfeit match':'← Leave room'):'← Back');
  }
  function showSetup(selected){
    mode=selected;
    $('heated-rules-slot').append($('heated-rules'));
    $('heated-rules-slot').classList.toggle('hidden',!labMode());
    readyBottle=null;choosingRoomBottle=false;setMenuStatus('');hooks.selectBottle?.(bottleId,mode);
    $('mode-setup').dataset.stage='bottles';renderSetupText();
    $('multiplayer-setup').classList.toggle('hidden',mode!=='multiplayer');
    $('room-forms').classList.toggle('hidden',!!room);$('room-lobby').classList.toggle('hidden',!room);
    $('mode-back').textContent=t(room?(room.phase==='playing'?'← Leave room · forfeit match':'← Leave room'):'← Back');
    renderBottles();setPage('setup');
  }
  function renderRoom(){
    renderBottles();$('room-forms').classList.toggle('hidden',!!room);$('room-lobby').classList.toggle('hidden',!room);
    if(!room)return;
    $('room-code-display').textContent=room.code;
    const playing=room.phase==='playing',finished=room.phase==='finished',closed=room.phase==='closed';
    $('mode-back').textContent=t(playing?'← Leave room · forfeit match':'← Leave room');
    $('room-instruction').textContent=t(closed?'The host closed this room.':playing?'Your match is in progress.':finished?'A lovely little match. Ready for another?':room.players.length<2?'Share this code with a friend. They can join from Multiplayer.':'Both players are here. The host can start when you’re ready.');
    $('room-players').replaceChildren(...room.players.map((p,i)=>{
      const card=document.createElement('div'),name=document.createElement('strong'),score=document.createElement('b'),status=document.createElement('span');
      card.className='room-player';name.dataset.i18nSkip='';name.textContent=`${p.name}${i===room.you?t(' · you'):''}${i===0?t(' · host'):''}`;score.textContent=t(p.score.toLocaleString());
      status.textContent=t(p.status==='forfeit'?'Forfeited':p.status==='finished'?'Round complete':!p.connected?'Disconnected':p.paused?'Paused':playing?'Playing':'Ready');
      card.append(name,score,status);return card;
    }));
    if(room.players.length<2){const waiting=document.createElement('div');waiting.className='room-player room-player-waiting';waiting.textContent=t('A little room for your friend…');$('room-players').append(waiting);}
    $('room-start').classList.toggle('hidden',room.you!==0||playing||closed);$('room-start').disabled=!connected||room.players.length!==2||!room.players.every(p=>p.connected);
    setPrimaryLabel('room-start',finished?'Play again':'Start game');
    $('room-change-bottle').classList.toggle('hidden',room.you!==0||playing||closed);
    $('room-change-bottle').disabled=!connected;
    $('room-enter').classList.toggle('hidden',!playing);$('room-enter').disabled=!connected;
    $('room-leave').textContent=t(playing?'Leave room · forfeit match':'Leave room');
    $('room-result').classList.toggle('hidden',!finished);$('room-result').textContent=t(finished?resultTitle(room):'');
    const me=room.players[room.you],other=room.players[1-room.you];
    $('match-you').textContent=t(me?.score.toLocaleString()??'0');$('match-opponent').textContent=t(other?.score.toLocaleString()??'0');
    $('match-opponent-name').textContent=other?.name??t('Opponent');
    $('match-finish').disabled=!connected||!playing||me?.status!=='playing';
    $('match-connection').textContent=t(!connected?'Reconnecting…':other&&!other.connected?'Friend disconnected':me?.status==='finished'?'Round finished':other?.status==='finished'?'Friend finished':'Live match');
  }
  async function run(action){
    if(busy)return;busy=true;for(const id of ['room-create','room-join','room-rejoin'])$(id).disabled=true;renderBottles();
    setMenuStatus('Connecting…');
    try{await action();if(room){mode='multiplayer';showSetup(mode);renderRoom();}}catch(error){setMenuStatus(error.message||'Could not connect. Please try again.');}
    finally{busy=false;for(const id of ['room-create','room-join','room-rejoin'])$(id).disabled=false;renderBottles();}
  }
  function drawOpponent(){
    if(!room)return;const other=room.players[1-room.you];if(!other)return;
    const canvas=$('opponent-canvas'),ctx=canvas.getContext('2d'),g=BOTTLES[room.bottleId];
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,360,420);g.drawBottleBack(ctx);
    ctx.save();ctx.beginPath();g.bottleOutline.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.clip();
    for(const b of other.blobs){ctx.fillStyle=colors[b.level];ctx.beginPath();ctx.ellipse(b.x,b.y,radiusFor(b.level,defaultPhysicsFor(room.bottleId).blobSize,room.mergeMode??'two')*1.05,radiusFor(b.level,defaultPhysicsFor(room.bottleId).blobSize,room.mergeMode??'two')*.95,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#424d3d';ctx.font=`700 ${Math.min(24,radiusFor(b.level,defaultPhysicsFor(room.bottleId).blobSize,room.mergeMode??'two')*.55)}px sans-serif`;ctx.textAlign='center';ctx.fillText(valueFor(b.level,room.mergeMode??'two'),b.x,b.y+4);}
    ctx.restore();g.drawBottleFront(ctx);$('opponent-title').textContent=t(`${other.name}’s bottle`);
  }
  const modeCopy=[...document.querySelectorAll('#mode-home>.menu-footnote,.left-notes>p,.menu-friends span,#mode-classic h2,#mode-classic p,#guide .guide-row p')].map(element=>({element,html:element.innerHTML}));
  function renderMergeMode(displayRule=rule){
    for(const {element,html} of modeCopy)element.innerHTML=html;
    renderThreeAnnouncement($('three-announcement'),displayRule.id,null);
    if(displayRule.id==='three')void loadThreeAnnouncement().then(notice=>renderThreeAnnouncement($('three-announcement'),displayRule.id,notice));
    $('merge-rule-badge').classList.toggle('hidden',displayRule.id!=='three');
    for(const button of document.querySelectorAll('[data-merge-mode]'))button.setAttribute('aria-pressed',String(button.dataset.mergeMode===displayRule.id));
    if(displayRule.id==='three'){
      $('merge-rule-badge').classList.remove('hidden');
      document.querySelector('#mode-home>.menu-footnote').textContent=t('Three Combine progress is saved separately.');
      document.querySelector('.left-notes>p').innerHTML='Bring three matching friends together.<br>Grow 1 → 3 → 9 → 27.<br>See where the pile takes you.';
      document.querySelectorAll('.menu-friends span').forEach((el,i)=>el.textContent=t(3**i));
      $('mode-classic').querySelector('h2').textContent=t('Three Combine');
      $('mode-classic').querySelector('p').textContent=t('Merge three matching blobs.');
      document.querySelector('#guide .guide-row p').textContent=t('Three ready blobs wait in a row. Tap 1, 2 or 3 to select one. Lift and move a blob to rearrange the row. Three identical ready blobs combine automatically into one next-level blob. A pair stays separate. Incoming values are 1, 3 and 9; merged values can grow to 177,147. Pull down and release to shoot from the selected slot.');
      document.querySelectorAll('#guide .guide-row p')[2].textContent=t('Three touching blobs of the same value combine: 1 + 1 + 1 makes 3, then three 3s make 9, and three 9s make 27. A connected chain of three counts, even if the two ends do not touch. Two matching blobs wait for a third. Your target is 2,187; keep going up to 177,147.');
    }
    for(const {element} of modeCopy)translateTree(element);
  }
  function switchMergeMode(next,roomCode=null){
    const state=hooks.switchMergeMode(next);
    readyBottle=null;
    rule=ruleFor(next);bottleId=state.bottleId;hooks.selectBottle?.(bottleId,page==='home'?'classic':mode);
    if(!roomCode)$('room-name').value=state.profile.name==='A squishy friend'?'':state.profile.name.slice(0,24);
    const url=new URL(location.href);url.searchParams.set('merge',rule.id);
    if(roomCode)url.searchParams.set('room',roomCode);else url.searchParams.delete('room');
    history.replaceState(null,'',url);
    renderMergeMode();renderBottles();
  }
  for(const button of document.querySelectorAll('[data-merge-mode]'))button.onclick=()=>{
    if(!room&&!busy&&button.dataset.mergeMode!==rule.id)switchMergeMode(button.dataset.mergeMode);
  };
  renderMergeMode();
  $('mode-classic').onclick=()=>showSetup('classic');$('mode-multiplayer').onclick=()=>showSetup('multiplayer');
  $('mode-heated-lab').onclick=()=>showSetup('heated-lab');
  function requestHome(){
    if(page!=='game'){if(room)showSetup('multiplayer');else setPage('home');return;}
    $('home-copy').textContent=t(mode==='multiplayer'?'You’ll go home and forfeit this match. Your personal best stays.':'You’ll go home. This round will not be saved. Your personal best stays.');
    $('home-dialog').showModal();
  }
  async function confirmHome(){
    $('home-dialog').close();
    if(mode==='multiplayer'&&room)await leave('home');
    else {hooks.abandonRound();setPage('home');}
  }
  for(const link of document.querySelectorAll('.wordmark'))link.onclick=event=>{event.preventDefault();requestHome();};
  $('game-home').onclick=requestHome;$('confirm-home').onclick=()=>{void confirmHome();};
  $('mode-back').onclick=()=>{if(room){void leave();return;}setPage('home');};
  $('menu-achievements').onclick=()=>$('achievements').click();
  for(const button of document.querySelectorAll('[data-bottle]'))button.onclick=()=>{
    if(busy||button.disabled||!bottleAvailable(button.dataset.bottle))return;
    if(room){choosingRoomBottle=false;client.send({type:'bottle',bottleId:button.dataset.bottle});renderBottles();return;}
    if(readyBottle===button.dataset.bottle){
      if(mode==='multiplayer'){void run(()=>client.create($('room-name').value,bottleId,rule.id));return;}
      setPage('game');if(labMode())hooks.enterHeatedLab(bottleId);else hooks.enterClassic(bottleId);return;
    }
    bottleId=button.dataset.bottle;readyBottle=bottleId;hooks.selectBottle?.(bottleId,mode);renderBottles();
  };
  $('room-change-bottle').onclick=()=>{choosingRoomBottle=!choosingRoomBottle;renderBottles();};
  $('room-create').onclick=()=>{if(bottleAvailable(bottleId))void run(()=>client.create($('room-name').value,bottleId,rule.id));};
  $('room-join-form').onsubmit=event=>{event.preventDefault();void run(()=>client.join($('room-name').value,$('room-code-input').value));};
  $('room-code-input').oninput=event=>{event.target.value=event.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'');};
  $('room-start').onclick=()=>client.send({type:'start'});
  $('room-copy').onclick=async()=>{try{await navigator.clipboard.writeText(room.code);setMenuStatus('Room code copied. Send it to your friend.');}catch{setMenuStatus(`Share this room code: ${room.code}`);}};
  $('room-enter').onclick=()=>{setPage('game');hooks.enterMatch(room,connected);};
  async function leave(next='setup'){
    hooks.suspend();try{await client.leave();}catch{/* Server treats a lost connection with the normal grace period. */}
    room=null;connected=false;matchKey='';$('room-forms').classList.remove('hidden');$('room-lobby').classList.add('hidden');
    hooks.abandonRound();
    if(next==='home')setPage('home');else showSetup('multiplayer');
  }
  $('room-leave').onclick=()=>{void leave();};
  $('match-finish').onclick=()=>hooks.finishRound();
  $('match-opponent-view').onclick=()=>{hooks.cancelAim();drawOpponent();$('opponent-dialog').showModal();};
  $('room-name').addEventListener('focus',()=>$('room-name').select());
  $('room-name').value=hooks.profile.name==='A squishy friend'?'':hooks.profile.name.slice(0,24);
  onLanguageChange(()=>{
    renderMergeMode(page==='game'&&labMode()?ruleFor('two'):rule);renderSetupText();renderBottles();if(room)renderRoom();$('menu-status').textContent=t(menuStatus);
    if($('opponent-dialog').open)drawOpponent();
    try{const code=localStorage.getItem('squish-pocket-last-room');if(code)$('room-rejoin').textContent=t(`Rejoin room ${code}`);}catch{}
  });
  try{const code=localStorage.getItem('squish-pocket-last-room');if(code){$('room-rejoin').classList.remove('hidden');$('room-rejoin').textContent=t(`Rejoin room ${code}`);$('room-rejoin').onclick=()=>run(()=>client.open(code));}}catch{}
  for(const button of document.querySelectorAll('[data-bottle]')){const ctx=button.querySelector('canvas').getContext('2d');ctx.scale(.5,.5);BOTTLES[button.dataset.bottle].drawBottleBack(ctx);BOTTLES[button.dataset.bottle].drawBottleFront(ctx);}
  if(new URL(location.href).searchParams.has('teststate')){setPage('game');hooks.showSavedState?.();}
  else {setPage('home');const code=new URL(location.href).searchParams.get('room');if(code)void run(()=>client.open(code));}
  return {client,showRoom:()=>showSetup('multiplayer'),publish:()=>client.publish(),resultTitle};
}
export function resultTitle(room){
  if(room.winner===null)return 'A lovely little tie.';
  if(room.winner===room.you)return room.reason==='forfeit'?'You win · your friend left.':'You win! A lovely little pile.';
  return room.reason==='forfeit'?'Match ended · you left the round.':`${room.players[room.winner].name} wins this one.`;
}
