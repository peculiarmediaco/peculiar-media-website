'use strict';
(() => {
const $ = id => document.getElementById(id);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi,n));
const fmt = f => f >= 1000 ? (f/1000).toLocaleString('en-US',{maximumFractionDigits:2})+' kHz' : f+' Hz';
const random = a => a[Math.floor(Math.random()*a.length)];
const shuffle = a => {a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const modes = {
 beginner:{seconds:3,sets:[[100,400,1600],[125,500,2000],[250,1000,4000],[160,630,2500],[200,800,3150],[315,1250,5000],[400,1600,6300]]},
 intermediate:{seconds:2,sets:[[125,250,500],[250,500,1000],[500,1000,2000],[1000,2000,4000],[160,315,630],[630,1250,2500],[1600,3150,6300]]},
 advanced:{seconds:1,sets:[[160,200,250],[315,400,500],[500,630,800],[800,1000,1250],[1250,1600,2000],[2000,2500,3150],[3150,4000,5000]]},
 legendary:{seconds:.5}
};
let context, master, active=null, token=0, scopeFrame=0, noiseBuffers={};
const Context=window.AudioContext||window.webkitAudioContext;
const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
function audioError(e){$('audio-error').hidden=false;$('audio-error').textContent='Audio could not start. Try a current browser and tap Play again.';console.warn(e);}
function setVolume(){const v=+$('volume').value/100;$('volume-value').textContent=Math.round(v*100)+'%';if(master)master.gain.setTargetAtTime(v*.12,context.currentTime,.025);}
$('volume').addEventListener('input',setVolume);
async function ready(){
 if(!Context)throw Error('Web Audio unavailable');
 if(!context){context=new Context();master=context.createGain();master.gain.value=+$('volume').value/100*.12;master.connect(context.destination);}
 if(context.state!=='running')await context.resume();
 if(context.state!=='running')throw Error('Audio context suspended');
 $('audio-error').hidden=true;
}
function uiStopped(){
 cancelAnimationFrame(scopeFrame);$('trace').setAttribute('d','M0 80 H400');
 for(const id of ['signal-state','eq-state']){$(id).classList.remove('playing');$(id).innerHTML='<i class="lamp"></i> STANDBY';}
 $('play-tone').textContent='▷ PLAY TEST TONE';$('play-eq').textContent='▷ PLAY SIGNAL';
}
function stop(){
 token++; const old=active;active=null;uiStopped();
 if(old&&context){const t=context.currentTime;if(old.fade.gain.cancelAndHoldAtTime)old.fade.gain.cancelAndHoldAtTime(t);else old.fade.gain.cancelScheduledValues(t);old.fade.gain.setTargetAtTime(0,t,.008);for(const src of old.sources){try{src.stop(t+.06);}catch{}}setTimeout(()=>{for(const n of old.nodes)try{n.disconnect();}catch{}},100);}
}
$('stop-all').addEventListener('click',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
window.addEventListener('pagehide',stop);
function makePlayback(kind,sources,nodes,fade){
 const entry={kind,sources,nodes,fade};active=entry;
 const id=kind==='tone'?'signal-state':'eq-state';$(id).classList.add('playing');$(id).innerHTML='<i class="lamp"></i> SIGNAL';
 return entry;
}
function scope(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function draw(t){if(active?.kind!=='tone')return;let d='';for(let x=0;x<=400;x+=3){const y=80+41*Math.sin(x/400*Math.PI*8-(reduced?0:t/160));d+=(x?'L':'M')+x+' '+y.toFixed(2)+' ';}$('trace').setAttribute('d',d);if(!reduced)scopeFrame=requestAnimationFrame(draw);}
 draw(performance.now());
}
const legendaryMin=60,legendaryMax=8000,legendaryTolerance=.15;
const legendaryFrequency=position=>Math.round(legendaryMin*Math.pow(legendaryMax/legendaryMin,clamp(position,0,1000)/1000));
const legendaryError=(guess,target)=>(guess-target)/target;
function readLegendary(){
 const guess=legendaryFrequency(+$('legendary-slider').value);
 $('legendary-value').textContent=guess.toLocaleString('en-US')+' Hz';
 $('legendary-slider').setAttribute('aria-valuetext',guess.toLocaleString('en-US')+' Hz');
 return guess;
}
let difficulty='beginner',questions=[],index=0,score=0,answered=false,heard=false,finished=false;
function best(){try{const v=localStorage.getItem('pmc-ear-best-'+difficulty);return v===null?'—':v+'/10';}catch{return '—';}}
function saveBest(){try{const key='pmc-ear-best-'+difficulty;localStorage.setItem(key,String(Math.max(score,Number(localStorage.getItem(key)||0))));}catch{}}
function round(){
 stop();difficulty=$('difficulty').value;index=0;score=0;finished=false;questions=[];
 for(let i=0;i<10;i++){if(difficulty==='legendary'){let correct;do{correct=legendaryFrequency(Math.random()*1000);}while(questions.some(q=>q.correct===correct));questions.push({correct,options:[]});}else{const options=random(modes[difficulty].sets);const correct=random(options.filter(f=>f!==questions.at(-1)?.correct));questions.push({correct,options:shuffle(options)});}}
 show();
}
function show(){
 answered=false;heard=false;$('question-count').textContent=String(index+1).padStart(2,'0')+' / 10';$('score').textContent=score;$('best').textContent=best();$('scope-freq').textContent='???';$('prompt').textContent='What frequency do you hear?';$('feedback').textContent='Play the tone when you’re ready.';$('next').disabled=true;$('next').textContent=index===9?'Finish round →':'Next question →';$('play-tone').disabled=false;
 const legendary=difficulty==='legendary';
 $('answers').hidden=legendary;$('legendary-controls').hidden=!legendary;
 $('legendary-slider').value='500';readLegendary();$('legendary-slider').disabled=true;$('legendary-submit').disabled=true;
 $('legendary-submit').classList.remove('correct');$('legendary-submit').classList.remove('wrong');$('legendary-submit').textContent='SUBMIT ANSWER';$('feedback').classList.remove('legendary-result');
 $('answers').replaceChildren();for(const f of questions[index].options){const b=document.createElement('button');b.className='answer';b.type='button';b.textContent=fmt(f);b.disabled=true;b.dataset.frequency=f;b.addEventListener('click',()=>answer(f));$('answers').append(b);}
}
async function playTone(){
 if(finished)return;if(active?.kind==='tone'){stop();return;}
 stop();const ticket=token;
 try{await ready();if(ticket!==token)return;
 const t=context.currentTime,d=modes[difficulty].seconds,osc=context.createOscillator(),fade=context.createGain();osc.type='sine';osc.frequency.value=questions[index].correct;fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(.50,t+.045);fade.gain.setValueAtTime(.50,t+d-.055);fade.gain.linearRampToValueAtTime(0,t+d);osc.connect(fade).connect(master);
 const entry=makePlayback('tone',[osc],[osc,fade],fade);osc.onended=()=>{if(active===entry){active=null;uiStopped();}osc.disconnect();fade.disconnect();};osc.start(t);osc.stop(t+d+.005);$('play-tone').textContent='■ STOP TONE';scope();heard=true;if(!answered){for(const b of $('answers').children)b.disabled=false;if(difficulty==='legendary'){$('legendary-slider').disabled=false;$('legendary-submit').disabled=false;}}
 }catch(e){stop();audioError(e);}
}
function answer(f){
 if(answered||!heard||finished)return;answered=true;stop();const correct=questions[index].correct,legendary=difficulty==='legendary',error=legendaryError(f,correct),ok=legendary?Math.abs(f-correct)<=correct*legendaryTolerance+1e-9:f===correct;if(ok)score++;
 $('score').textContent=score;$('scope-freq').textContent=legendary?correct.toLocaleString('en-US')+' Hz':fmt(correct);
 if(legendary){
  $('legendary-slider').disabled=true;$('legendary-submit').disabled=true;
  $('legendary-submit').classList.add(ok?'correct':'wrong');$('legendary-submit').textContent=ok?'✓ CORRECT':'✕ INCORRECT';
  $('feedback').classList.add('legendary-result');
  const pct=(Math.abs(error)*100).toFixed(1),direction=error>0?'high':error<0?'low':'';
  $('feedback').textContent=(ok?'Correct! ':'Not quite. ')+'Target: '+correct.toLocaleString('en-US')+' Hz. Your guess: '+f.toLocaleString('en-US')+' Hz — '+(direction?pct+'% too '+direction:'exact match')+'.';
 }else $('feedback').textContent=ok?'Correct! That was '+fmt(correct)+'.':'Not quite. That was '+fmt(correct)+'.';
 for(const b of $('answers').children){b.disabled=true;if(+b.dataset.frequency===correct)b.classList.add('correct');else if(+b.dataset.frequency===f)b.classList.add('wrong');}
 $('next').disabled=false;$('next').focus();
}
$('legendary-slider').addEventListener('input',readLegendary);$('legendary-submit').addEventListener('click',()=>{if(difficulty==='legendary')answer(readLegendary());});
$('play-tone').addEventListener('click',playTone);$('difficulty').addEventListener('change',round);$('restart').addEventListener('click',round);
$('next').addEventListener('click',()=>{if(!answered)return;stop();if(index===9){finished=true;saveBest();$('best').textContent=best();$('prompt').textContent='Round complete — '+score+'/10';$('feedback').classList.remove('legendary-result');$('feedback').textContent='Keep listening. Every round is a new set of questions.';$('answers').replaceChildren();$('legendary-controls').hidden=true;$('next').disabled=true;$('play-tone').disabled=true;$('restart').focus();return;}index++;show();$('play-tone').focus();});
round();
// EQ: actual Web Audio biquad response, computed independently of the live audio context.
const configs={frequency:{label:'FREQ.',unit:'Hz',min:20,max:18000,initial:500,step:1,log:true},gain:{label:'GAIN',unit:'dB',min:-12,max:12,initial:0,step:.1},q:{label:'Q',unit:'Q',min:.3,max:8,initial:1.4,step:.01,log:true}};
let values={frequency:500,gain:0,q:1.4},bypassed=false,graphFilter,graphContext;const knobs={};let raf=0;
function ratio(k,v){const c=configs[k];return c.log?Math.log(v/c.min)/Math.log(c.max/c.min):(v-c.min)/(c.max-c.min);}
function fromRatio(k,r){const c=configs[k];r=clamp(r,0,1);return c.log?c.min*Math.pow(c.max/c.min,r):c.min+(c.max-c.min)*r;}
function display(k,v){return k==='frequency'?Math.round(v).toString():v.toFixed(k==='gain'?1:2);}
function controlEnabled(k){const type=$('filter').value;return k==='frequency'||(k==='gain'?['peaking','lowshelf','highshelf'].includes(type):['peaking','lowpass','highpass'].includes(type));}
function knobGraphic(k){
 let ticks='',ridges='';
 for(let j=0;j<=10;j++){const a=(-135+j*27)*Math.PI/180,s=Math.sin(a),c=Math.cos(a),r=j%5===0?46:48;ticks+='<path d="M'+(60+43*s)+' '+(58-43*c)+' L'+(60+r*s)+' '+(58-r*c)+'" stroke-width="'+(j%5===0?1.8:1.05)+'"/>';}
 for(let j=0;j<36;j++){const a=j*Math.PI/18,s=Math.sin(a),c=Math.cos(a);ridges+='<path d="M'+(60+29*s)+' '+(58-29*c)+' L'+(60+35*s)+' '+(58-35*c)+'" stroke-width="1.8"/>';}
 return '<svg viewBox="0 0 120 119" aria-hidden="true"><defs><linearGradient id="rim-'+k+'" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="var(--knob-rim-light)"/><stop offset=".45" stop-color="var(--knob-rim-mid)"/><stop offset="1" stop-color="var(--knob-rim-dark)"/></linearGradient><radialGradient id="face-'+k+'" cx=".32" cy=".25" r=".78"><stop stop-color="var(--knob-face-light)"/><stop offset=".78" stop-color="var(--knob-face-mid)"/><stop offset="1" stop-color="var(--knob-face-dark)"/></radialGradient></defs><g stroke="currentColor" fill="none" stroke-linecap="round">'+ticks+'</g><circle cx="60" cy="61" r="37" fill="#14130f" opacity=".25"/><circle cx="60" cy="58" r="36" fill="url(#rim-'+k+')" stroke="#1a1916" stroke-width="1.5"/><g class="needle"><g stroke="#121310" opacity=".8" stroke-linecap="round">'+ridges+'</g><circle cx="60" cy="58" r="29" fill="url(#face-'+k+')" stroke="#131411" stroke-width="1.3"/><circle cx="60" cy="58" r="26.8" fill="none" stroke="#e7ddc3" stroke-opacity=".18" stroke-width=".7"/><path d="M59.1 32 L60.9 32 L61.4 44 L58.6 44 Z" fill="var(--knob-pointer)" stroke="var(--knob-pointer)" stroke-width="1.3" stroke-linejoin="round"/></g></svg>';
}
for(const [k,c] of Object.entries(configs)){
 const wrapper=document.createElement('div');wrapper.className='knob-unit';wrapper.innerHTML='<label for="num-'+k+'">'+c.label+'</label><div class="knob" role="slider" tabindex="0" aria-label="'+(k==='q'?'Q bandwidth':k==='gain'?'Gain':'Frequency')+'" aria-valuemin="'+c.min+'" aria-valuemax="'+c.max+'">'+knobGraphic(k)+'</div><input class="knob-num" id="num-'+k+'" type="number" aria-label="'+c.label+' exact value" min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" inputmode="decimal"><span class="unit">'+c.unit+'</span>';
 $('knob-bank').append(wrapper);const knob=wrapper.querySelector('.knob'),input=wrapper.querySelector('input'),needle=wrapper.querySelector('.needle');knobs[k]={knob,input,needle};
 let drag=null;
 knob.addEventListener('pointerdown',e=>{if(!controlEnabled(k)||e.button!==0)return;e.preventDefault();knob.focus();knob.setPointerCapture(e.pointerId);drag={id:e.pointerId,y:e.clientY,r:ratio(k,values[k])};});
 knob.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const delta=drag.y-e.clientY;drag.y=e.clientY;drag.r=clamp(drag.r+delta/(e.shiftKey?1300:150),0,1);setValue(k,fromRatio(k,drag.r));});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])knob.addEventListener(event,()=>{drag=null;});
 knob.addEventListener('dblclick',()=>{if(controlEnabled(k))setValue(k,c.initial);});
 knob.addEventListener('wheel',e=>{if(document.activeElement!==knob||!controlEnabled(k))return;e.preventDefault();setValue(k,fromRatio(k,ratio(k,values[k])-Math.sign(e.deltaY)*(e.shiftKey?.005:.025)));},{passive:false});
 knob.addEventListener('keydown',e=>{if(!controlEnabled(k))return;const dir=['ArrowUp','ArrowRight'].includes(e.key)?1:['ArrowDown','ArrowLeft'].includes(e.key)?-1:0;if(dir){e.preventDefault();setValue(k,fromRatio(k,ratio(k,values[k])+dir*(e.shiftKey?.005:.025)));}else if(e.key==='Home'||e.key==='End'){e.preventDefault();setValue(k,e.key==='Home'?c.min:c.max);}});
 input.addEventListener('change',()=>{if(input.value.trim()&&Number.isFinite(+input.value))setValue(k,+input.value);else syncKnobs();});
}
function syncKnobs(){for(const [k,{knob,input,needle}] of Object.entries(knobs)){const v=values[k],enabled=controlEnabled(k);needle.setAttribute('transform','rotate('+(-135+270*ratio(k,v))+' 60 58)');knob.setAttribute('aria-valuenow',v);knob.setAttribute('aria-valuetext',display(k,v)+' '+configs[k].unit);knob.setAttribute('aria-disabled',String(!enabled));knob.tabIndex=enabled?0:-1;input.disabled=!enabled;input.value=display(k,v);}}
function setValue(k,v){const c=configs[k];values[k]=clamp(Math.round(clamp(v,c.min,c.max)/c.step)*c.step,c.min,c.max);syncKnobs();updateEQ();}
const ns='http://www.w3.org/2000/svg',left=46,right=549,top=15,bottom=235;
const X=f=>left+(right-left)*Math.log10(f/20)/3;
const Y=db=>top+(bottom-top)*(24-clamp(db,-36,24))/60;
function svgEl(tag,attrs,text){const el=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>el.setAttribute(k,v));if(text!==undefined)el.textContent=text;return el;}
for(const db of [24,12,6,0,-6,-12,-24,-36]){$('graph-grid').append(svgEl('line',{x1:left,x2:right,y1:Y(db),y2:Y(db),stroke:'currentColor',opacity:db===0?.6:.22,'stroke-dasharray':db===0?'':'3 4'}),svgEl('text',{x:left-8,y:Y(db)+4,'text-anchor':'end',fill:'currentColor','font-size':12,'font-family':'monospace'},db>0?'+'+db:db));}
for(const f of [20,50,100,200,500,1000,2000,5000,10000,20000]){$('graph-grid').append(svgEl('line',{x1:X(f),x2:X(f),y1:top,y2:bottom,stroke:'currentColor',opacity:.23}),svgEl('text',{x:X(f),y:bottom+17,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor','font-size':12,'font-family':'monospace'},f>=1000?f/1000+'k':f));}
function setFilter(node,live){const type=$('filter').value;node.type=type;const set=(param,v)=>live?param.setTargetAtTime(v,context.currentTime,.018):param.value=v;set(node.frequency,Math.min(values.frequency,(live?context.sampleRate:graphContext.sampleRate)*.49));set(node.gain,values.gain);set(node.Q,['lowpass','highpass'].includes(type)?20*Math.log10(values.q):values.q);}
function drawEQ(){
 try{
 if(!graphFilter){graphContext=new Offline(1,1,context?.sampleRate||48000);graphFilter=graphContext.createBiquadFilter();}
 setFilter(graphFilter,false);
 const freqs=Float32Array.from({length:450},(_,i)=>20*Math.pow(1000,i/449)),mag=new Float32Array(freqs.length),phase=new Float32Array(freqs.length);graphFilter.getFrequencyResponse(freqs,mag,phase);
 let d='';for(let i=0;i<freqs.length;i++){const db=bypassed?0:20*Math.log10(Math.max(1e-8,mag[i]));if(Number.isFinite(db))d+=(d?'L':'M')+X(freqs[i]).toFixed(2)+' '+Y(db).toFixed(2)+' ';}
 $('eq-line').setAttribute('d',d);const markerMag=new Float32Array(1);graphFilter.getFrequencyResponse(new Float32Array([values.frequency]),markerMag,new Float32Array(1));$('eq-marker').setAttribute('cx',X(values.frequency));$('eq-marker').setAttribute('cy',Y(bypassed?0:20*Math.log10(Math.max(1e-8,markerMag[0]))));$('eq-marker').style.display=bypassed?'none':'';
 $('eq-graph').setAttribute('aria-label',bypassed?'EQ bypassed, flat response':$('filter').selectedOptions[0].text+' filter at '+fmt(values.frequency)+', gain '+display('gain',values.gain)+' dB, Q '+display('q',values.q));
 }catch(e){$('graph-desc').textContent='The response graph is unavailable in this browser.';}
}
function updateEQ(){
 cancelAnimationFrame(raf);raf=requestAnimationFrame(drawEQ);
 if(active?.kind==='eq'){setFilter(active.filter,true);const t=context.currentTime;active.dry.gain.setTargetAtTime(bypassed?1:0,t,.014);active.wet.gain.setTargetAtTime(bypassed?0:1,t,.014);}
 $('filter-status').textContent=bypassed?'BYPASSED':'FILTER ACTIVE';$('bypass').setAttribute('aria-checked',String(bypassed));
}
function bufferFor(type){
 if(noiseBuffers[type])return noiseBuffers[type];const sr=context.sampleRate,len=sr*8,b=context.createBuffer(1,len,sr),a=b.getChannelData(0);let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0,peak=0;
 for(let i=0;i<len;i++){let v;if(type==='white')v=Math.random()*2-1;else if(type==='pink'){const w=Math.random()*2-1;b0=.99886*b0+w*.0555179;b1=.99332*b1+w*.0750759;b2=.969*b2+w*.153852;b3=.8665*b3+w*.3104856;b4=.55*b4+w*.5329522;b5=-.7616*b5-w*.016898;v=b0+b1+b2+b3+b4+b5+b6+w*.5362;b6=w*.115926;}else{v=0;for(let h=1;h<=24;h++)v+=Math.sin(2*Math.PI*110*h*i/sr)/h;}
 a[i]=v;peak=Math.max(peak,Math.abs(v));}
 // Normalize to a modest peak and fade loop edges (harmonic loop is also periodic).
 for(let i=0;i<len;i++)a[i]*=.22/peak*Math.min(1,i/128,(len-1-i)/128);
 noiseBuffers[type]=b;return b;
}
async function playEQ(){
 if(active?.kind==='eq'){stop();return;}
 stop();const ticket=token;
 try{await ready();if(ticket!==token)return;
 if(graphContext?.sampleRate!==context.sampleRate){graphFilter=null;drawEQ();}
 const src=context.createBufferSource(),filter=context.createBiquadFilter(),dry=context.createGain(),wet=context.createGain(),fade=context.createGain();src.buffer=bufferFor($('source').value);src.loop=true;setFilter(filter,true);dry.gain.value=bypassed?1:0;wet.gain.value=bypassed?0:1;fade.gain.value=0;src.connect(dry).connect(fade);src.connect(filter).connect(wet).connect(fade);fade.connect(master);
 const entry=makePlayback('eq',[src],[src,filter,dry,wet,fade],fade);Object.assign(entry,{filter,dry,wet});const t=context.currentTime;fade.gain.setValueAtTime(0,t);fade.gain.linearRampToValueAtTime(1,t+.055);src.start(t);$('play-eq').textContent='■ STOP SIGNAL';
 }catch(e){stop();audioError(e);}
}
$('filter').addEventListener('change',()=>{syncKnobs();updateEQ();});$('source').addEventListener('change',()=>{if(active?.kind==='eq'){stop();playEQ();}});
$('bypass').addEventListener('click',()=>{bypassed=!bypassed;updateEQ();});
$('reset-eq').addEventListener('click',()=>{values={frequency:500,gain:0,q:1.4};$('filter').value='peaking';bypassed=false;syncKnobs();updateEQ();});
$('play-eq').addEventListener('click',playEQ);syncKnobs();updateEQ();
// A hash-addressable application launcher; keep the running tools in one document.
const routes={'#frequency':'quiz','#eq-playground':'eq'};
function showRoute(moveFocus=false){
 stop();
 const target=routes[window.location.hash]||null;
 $('launcher').hidden=!!target;$('lab-intro').hidden=!!target;
 $('back-bar').hidden=!target;$('lab-safety').hidden=!target;$('lab-note').hidden=!target;
 $('quiz').hidden=target!=='quiz';$('eq').hidden=target!=='eq';
 if(moveFocus){window.scrollTo(0,0);if(target)$('back-link').focus({preventScroll:true});else $('lab-intro').querySelector('h1').focus?.({preventScroll:true});}
}
$('lab-intro').querySelector('h1').setAttribute('tabindex','-1');
window.addEventListener('hashchange',()=>showRoute(true));
showRoute();
})();
