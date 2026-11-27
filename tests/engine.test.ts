import test from 'node:test';import assert from 'node:assert/strict';
import {applyIntent,applyEvent,replay,availablePatrols,patrolChoices,legalGuardSteps,guardCanFinish,isNoviceVisible} from '../src/lib/game/engine.ts';
import {board} from '../src/lib/game/board.ts';
import {publicGame} from '../src/lib/game/projection.ts';
import type {RoomState,Intent,GameEvent,GuardId} from '../src/lib/game/model.ts';
export function game(count=2,seed=123):RoomState {
 let s=applyIntent(null,'host',{type:'create',capacity:count,mode:'personal'});
 s=applyIntent(s,'host',{type:'join',name:'Guard',role:'guard',character:0});
 for(let i=0;i<count-(count===8?2:1);i++)s=applyIntent(s,`novice${i}`,{type:'join',name:`Novice ${i}`,role:'novice',character:i});
 if(count===8)s=applyIntent(s,'guard2',{type:'join',name:'Prioress',role:'guard',character:0});
 for(const p of s.seats)s=applyIntent(s,p.uid,{type:'ready',ready:true});
 return applyIntent(s,'host',{type:'start',seed});
}
function noise(s:RoomState){while(s.phase==='novice-hearing'||s.novices.some(n=>n.noiseBeforeNextMove)){const n=s.novices.find(n=>n.noiseBeforeNextMove)||s.novices.find(n=>!n.rolled)!;s=applyIntent(s,n.uid,{type:'novice-roll',value:1,noiseSeed:123});s=applyIntent(s,n.uid,{type:'resolve-roll'});}return s;}
function choosePatrols(s:RoomState){for(const g of s.guards)s=applyIntent(s,g.uid,{type:'patrol',guard:g.id,card:availablePatrols(s,g)[0]});return s;}
test('versioned setup deals unique wishes and all eight blessing cards for 2, 7 and 8 players',()=>{
 for(const count of [2,7,8]){const s=game(count);assert.deepEqual(s,game(count));assert.equal(s.guards.length,2);assert.equal(s.novices.length,count-(count===8?2:1));assert.equal(new Set(s.novices.map(n=>n.wish)).size,s.novices.length);assert.equal(s.guards[1].uid,count===8?'guard2':'host');assert.equal(s.phase,'patrols');}
 assert.throws(()=>applyIntent(game(),'wrong',{type:'patrol',guard:'abbess',card:1}),/belongs/);
});
test('first round has two simultaneous movements with the same selected card',()=>{
 let s=choosePatrols(game(3));s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[1]});assert.equal(s.phase,'novices');assert.equal(publicGame(s).novices[0].speed,'Still');
 s=applyIntent(s,'novice1',{type:'novice-move',speed:'Still',route:[2]});s=noise(s);assert.equal(s.segment,2);assert.equal(s.phase,'novices');
 assert.throws(()=>applyIntent(s,'novice0',{type:'novice-move',speed:'Run',route:[1,21]}),/same movement/);
 for(const n of s.novices)s=applyIntent(s,n.uid,{type:'novice-move',speed:'Still',route:[n.dot]});s=noise(s);assert.equal(s.phase,'guards');
});
test('movement rejects disconnected steps and locked doors, enforces speed, and keeps private facts off public views',()=>{
 const s=choosePatrols(game());assert.throws(()=>applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[1,72]}),/adjacent/);
 assert.throws(()=>applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[1,21]}),/movement card/);
 const n=s.novices[0];n.dot=122;n.key=false;s.round=2;
 assert.throws(()=>applyIntent(s,n.uid,{type:'novice-move',speed:'Sneak',route:[122,121]}),/key/);
 const p=publicGame(s).novices[0];for(const field of ['wish','key','item','log','blessingState'])assert.equal(field in p,false);assert.equal('seed' in publicGame(s),false);
});
test('published hearing example emits only the guard-adjacent direction, and distance/reroll blessings act before resolution',()=>{
 let s=choosePatrols(game());s.round=2;s.phase='novice-hearing';s.guards[0].dot=23;s.guards[0].lastSpeed='Walk';s.guards[1].lastSpeed='Run';s.novices[0].dot=72;s.novices[0].speed='Walk';s.novices[0].blessing={kind:'distance',used:false,revealRound:null};
 s=applyIntent(s,'novice0',{type:'novice-roll',value:6,noiseSeed:123});const heard=applyIntent(s,'novice0',{type:'resolve-roll'});assert.deepEqual(heard.clues.map(c=>[c.at,c.toward]),[[23,43]]);
 s=applyIntent(s,'novice0',{type:'blessing',entity:'novice0'});s=applyIntent(s,'novice0',{type:'resolve-roll'});assert.equal(s.clues.length,0);
 s.phase='guard-hearing';s.guards[0].speed='Walk';s.guards[0].rolled=false;s.guards[0].blessing={kind:'reroll',used:false,revealRound:null};s=applyIntent(s,'host',{type:'guard-roll',guard:'abbess',value:1,noiseSeed:123});s=applyIntent(s,'host',{type:'blessing',entity:'abbess',value:6});assert.equal(s.pending?.value,6);assert.equal(s.guards[0].blessing.used,true);
});
test('False Noise is one ordinary clue and remains unidentified until next hearing phase',()=>{
 let s=choosePatrols(game());s.round=2;s.phase='guard-hearing';s.guards[0].dot=23;s.guards.forEach(g=>g.rolled=true);s.novices[0].blessing={kind:'false-noise',used:false,revealRound:null};
 s=applyIntent(s,'novice0',{type:'blessing',entity:'novice0',guard:'abbess',toward:43});assert.equal(s.clues.length,1);assert.equal(publicGame(s).novices[0].blessing,null);assert.equal(publicGame(s).messages.at(-1),'A noise was heard.');
 assert.throws(()=>applyIntent(s,'novice0',{type:'blessing',entity:'novice0',guard:'abbess',toward:22}),/already/);
 s=applyIntent(s,'host',{type:'advance'});assert.equal(publicGame(s).novices[0].blessing,null);s.phase='guard-hearing';assert.equal(publicGame(s).novices[0].blessing,'false-noise');
});
test('sight, automatic capture, retained keys, lost wish and protected shortest-path recovery',()=>{
 let s=choosePatrols(game());s.phase='guards';s.round=2;s.guards[0].dot=18;s.guards[0].facing='East';s.guards[0].free=true;const n=s.novices[0];n.dot=19;n.character=3;n.key=true;n.item=true;
 assert.equal(isNoviceVisible(s,n),true);s=applyIntent(s,'host',{type:'guard-step',guard:'abbess',dot:19});assert.equal(s.captures,1);assert.equal(s.novices[0].caught,true);assert.equal(s.novices[0].key,true);assert.equal(s.novices[0].item,false);
 s.guards[0].dot=23;s.guards[1].dot=97;s.phase='novices';s.novices[0].submitted=false;s.novices[0].dot=18;
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[18,4]});assert.equal(s.novices[0].dot,4);assert.equal(s.novices[0].caught,true);assert.equal(s.novices[0].immuneRound,0);
});
test('novice victory is resolved at the simultaneous barrier with capture-count tie break',()=>{
 let s=choosePatrols(game(3));s.round=3;s.segment=1;s.guards.forEach(g=>g.dot=147);
 s.novices.forEach(n=>{n.key=true;n.item=true;n.dot=n.character===0?21:20;});s.novices[0].captures=1;
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[21,1]});assert.equal(s.phase,'novices');s=applyIntent(s,'novice1',{type:'novice-move',speed:'Sneak',route:[20,2]});assert.equal(s.phase,'ended');assert.deepEqual(s.winners,['novice1']);
});
for(const count of [2,7,8])test(`complete ${count}-player game reaches round 15 and can rematch`,()=>{
 let s=choosePatrols(game(count));let safety=0;
 while(s.phase!=='ended'&&safety++<2000){
  if(s.phase==='novices'){for(const n of s.novices.filter(n=>!n.submitted))s=applyIntent(s,n.uid,{type:'novice-move',speed:'Still',route:[n.dot]});}
  else if(s.phase==='novice-hearing'){if(s.pending)s=applyIntent(s,s.pending.roller,{type:'resolve-roll'});else{const n=s.novices.find(n=>!n.rolled)!;s=applyIntent(s,n.uid,{type:'novice-roll',value:1,noiseSeed:123});}}
  else if(s.phase==='guards'){
   const g=s.guards.find(g=>!g.finished)!;
   if(guardCanFinish(g)){s=applyIntent(s,g.uid,{type:'guard-finish',guard:g.id});continue;}
   const options=legalGuardSteps(s,g);if(options.length)s=applyIntent(s,g.uid,{type:'guard-step',guard:g.id,dot:options[0]});else s=applyIntent(s,g.uid,{type:'patrol',guard:g.id,card:availablePatrols(s,g)[0]});
  }else if(s.phase==='guard-hearing'){
   if(s.pending){const g=s.guards.find(g=>g.id===s.pending!.roller)!;s=applyIntent(s,g.uid,{type:'resolve-roll'});}else{const g=s.guards.find(g=>!g.rolled);s=g?applyIntent(s,g.uid,{type:'guard-roll',guard:g.id,value:1,noiseSeed:123}):applyIntent(s,'host',{type:'advance'});}
  }else throw Error(s.phase);
 }
 assert.ok(safety<2000);assert.equal(s.round,15);assert.equal(s.winnerTeam,'guards');const rematch=applyIntent(s,'host',{type:'rematch',seed:567});assert.equal(rematch.phase,'patrols');assert.equal(rematch.epoch,2);assert.equal(rematch.captures,0);
});
test('replay is immutable, detects holes/versions, and diagnoses illegal attributed inputs without partial changes',()=>{
 const events:GameEvent[]=[{version:1,id:'create-0001',actor:'host',sequence:1,intent:{type:'create',capacity:2,mode:'personal'}},{version:1,id:'join-00001',actor:'alice',sequence:2,intent:{type:'join',name:'Alice',role:'novice',character:0}},{version:1,id:'bad-start1',actor:'alice',sequence:3,intent:{type:'start',seed:1}}];
 const original=structuredClone(events),result=replay(events);assert.deepEqual(events,original);assert.equal(result.state?.phase,'lobby');assert.equal(result.state?.revision,3);assert.equal(result.diagnostics.length,1);
 assert.throws(()=>replay([events[0],{...events[1],sequence:3}]),/gap/);assert.throws(()=>replay([{...events[0],version:4} as unknown as GameEvent]),/version/);
});
test('first-turn undo preserves history and can repeat both moves across a simultaneous barrier',()=>{
 let s=choosePatrols(game(3));s=applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[1,21]});
 s=applyIntent(s,'novice0',{type:'novice-undo'});assert.equal(s.novices[0].dot,1);assert.equal(s.novices[0].firstSpeed,null);
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[1]});s=applyIntent(s,'novice1',{type:'novice-move',speed:'Still',route:[2]});s=noise(s);assert.equal(s.segment,2);
 s=applyIntent(s,'novice0',{type:'novice-undo'});s=applyIntent(s,'novice1',{type:'novice-move',speed:'Still',route:[2]});
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[1,21]});assert.equal(s.novices[0].submitted,false);assert.equal(s.phase,'novices');assert.equal(s.novices[0].noiseBeforeNextMove,true);assert.throws(()=>applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[21,20]}),/noise check/);s=noise(s);
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Sneak',route:[21,20]});s=noise(s);assert.equal(s.phase,'guards');
 const otherRolls=s.messages.filter(m=>m.startsWith('Margaret rolled')).length;s=applyIntent(s,'novice0',{type:'novice-undo'});assert.equal(s.novices[0].dot,1);assert.equal(s.novices[1].log.length,2);
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[1]});s=noise(s);s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[1]});
 s=noise(s);assert.equal(s.messages.filter(m=>m.startsWith('Margaret rolled')).length,otherRolls);s=applyIntent(s,'host',{type:'guard-speed',guard:'abbess',speed:'Walk'});assert.throws(()=>applyIntent(s,'novice0',{type:'novice-undo'}),/first turn/);
 s.round=2;assert.throws(()=>applyIntent(s,'novice0',{type:'novice-undo'}),/first turn/);
});
test('unseen recovery keeps the novice at the end of her walk, and legacy events keep their original replay',()=>{
 let s=choosePatrols(game());s.round=2;s.novices[0].dot=43;s.novices[0].caught=true;s.novices[0].character=3;s.guards.forEach(g=>{g.dot=147;g.facing='North';});
 const intent:Intent={type:'novice-move',speed:'Walk',route:[43,23,22,21]};
 const now=applyIntent(s,'novice0',intent);assert.equal(now.novices[0].dot,21);assert.equal(now.novices[0].caught,true);assert.equal(now.novices[0].immuneRound,0);
 const old=applyEvent(s,{version:1,id:'legacy-recovery',sequence:s.revision+1,actor:'novice0',intent});assert.equal(old.novices[0].dot,4);
 const modern=applyEvent(s,{version:2,id:'modern-recovery',sequence:s.revision+1,actor:'novice0',intent});assert.equal(modern.novices[0].dot,21);
});
test('patrol paths and committed speeds are public without exposing novice paths',()=>{
 let s=choosePatrols(game(3));const projected=publicGame(s);assert.deepEqual(projected.guards[0].path,s.guards[0].patrol!.path);assert.match(projected.messages.join('\n'),/chose .* patrol(?: \(reverse\))?: .*→/);
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[1]});assert.equal(publicGame(s).novices[0].speed,'Still');assert.match(s.messages.at(-1)!,/Anne Marie chose Still/);assert.equal('log' in publicGame(s).novices[0],false);
});
test('recovery allows the remaining walking steps to turn freely immediately after losing sight',()=>{
 let s=choosePatrols(game());s.round=2;s.novices[0].dot=43;s.novices[0].caught=true;s.novices[0].character=3;s.guards.forEach(g=>{g.dot=147;g.facing='North';});
 const next=applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[43,23,43,42]});assert.equal(next.novices[0].dot,42);assert.equal(next.novices[0].caught,true);
});
test('every ordinary novice rolls even at zero range or with two running guards, including both first movements',()=>{
 let s=choosePatrols(game());s.novices[0].dot=147;for(const g of s.guards){g.dot=26;g.lastSpeed='Run';}
 for(let segment=1;segment<=2;segment++){s=applyIntent(s,'novice0',{type:'novice-move',speed:'Still',route:[147]});assert.equal(s.phase,'novice-hearing');assert.equal(s.novices[0].rolled,false);s=applyIntent(s,'novice0',{type:'novice-roll',value:1,noiseSeed:123});assert.equal(s.pending?.value,1);s=applyIntent(s,'novice0',{type:'resolve-roll'});assert.equal(s.clues.length,0);}
 assert.equal(s.phase,'guards');
});
test('one random shortest direction is automatic, varied across seeds and stable through replay',()=>{
 const choices=new Set<number>();for(const seed of [1,123,0x12345678,0x87654321,0xabcdef01]){
  let s=choosePatrols(game());s.round=2;s.phase='guard-hearing';s.guards[0].dot=7;s.guards[0].speed='Walk';s.guards[0].rolled=false;s.guards[1].speed='Run';s.guards[1].rolled=true;s.novices[0].dot=12;s.novices[0].speed='Run';
  s=applyIntent(s,'host',{type:'guard-roll',guard:'abbess',value:6,noiseSeed:seed});const event:GameEvent={version:3,id:'resolve-random-1',sequence:s.revision+1,actor:'host',intent:{type:'resolve-roll'}};
  const a=applyEvent(s,event),b=applyEvent(structuredClone(s),structuredClone(event));assert.deepEqual(a,b);assert.equal(a.clues.length,1);assert.ok([8,14].includes(a.clues[0].toward));choices.add(a.clues[0].toward);
  const old=applyEvent(s,{...event,version:2});assert.equal(old.clues.length,2);
 }assert.equal(choices.size,2);
});
test('unseen walking recovery lasts through noise and guard movement and ends at the following turn',()=>{
 let s=choosePatrols(game());s.round=2;s.phase='novices';s.guards.forEach(g=>{g.dot=147;g.facing='North';});s.novices[0].dot=43;s.novices[0].character=3;s.novices[0].caught=true;
 s=applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[43,23,43,42]});assert.equal(s.novices[0].dot,42);assert.equal(s.novices[0].caught,true);assert.equal(s.phase,'guards');assert.equal(s.novices[0].recovery?.completed,true);
 s.phase='guard-hearing';s.guards[0].dot=43;s.guards[0].speed='Walk';s.guards[0].rolled=false;s=applyIntent(s,'host',{type:'guard-roll',guard:'abbess',value:6,noiseSeed:123});s=applyIntent(s,'host',{type:'resolve-roll'});assert.equal(s.clues.length,0);
 s.phase='guards';s.guards[0].dot=43;s.guards[0].free=true;s.guards[0].finished=false;s.guards[0].steps=0;s=applyIntent(s,'host',{type:'guard-step',guard:'abbess',dot:42});assert.equal(s.captures,0);assert.equal(s.novices[0].caught,true);
 s.phase='guard-hearing';s.guards.forEach(g=>{g.dot=147;g.facing='North';g.rolled=true;});s=applyIntent(s,'host',{type:'advance'});assert.equal(s.round,3);assert.equal(s.novices[0].caught,false);assert.equal(s.novices[0].dot,42);
});
test('choosing another speed ends recovery protection and still requires a noise check',()=>{
 for(const speed of ['Sneak','Still','Run'] as const){let s=choosePatrols(game());s.round=2;s.guards.forEach(g=>{g.dot=147;g.facing='North';g.lastSpeed='Run';});s.novices[0].dot=43;s.novices[0].caught=true;
  s=applyIntent(s,'novice0',{type:'novice-move',speed,route:speed==='Still'?[43]:[43,23]});assert.equal(s.novices[0].caught,false);assert.equal(s.phase,'novice-hearing');assert.equal(s.novices[0].rolled,false);
 }
});
test('a visible detour makes a walking novice fair game; shortest return remains protected',()=>{
 let s=choosePatrols(game());s.round=2;s.guards[0].dot=18;s.guards[0].facing='East';s.guards[1].dot=147;s.guards[1].facing='North';s.novices[0].dot=19;s.novices[0].character=3;s.novices[0].caught=true;assert.equal(isNoviceVisible(s,s.novices[0]),true);
 const detour=applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[19,20,21,22]});assert.equal(detour.novices[0].caught,false);assert.equal(detour.phase,'novice-hearing');
 const returning=applyIntent(s,'novice0',{type:'novice-move',speed:'Walk',route:[19,18,4]});assert.equal(returning.novices[0].dot,4);assert.equal(returning.novices[0].caught,false);
 s.guards[0].dot=20;s.guards[0].facing='West';s.captures=1;s.novices[0].captures=1;s.novices[0].immuneRound=2;const recaught=applyIntent(s,'novice0',{type:'novice-move',speed:'Run',route:[19,20]});assert.equal(recaught.captures,2);assert.equal(recaught.winnerTeam,'guards');
});

test('flat patrol options orient fresh routes from the current endpoint',()=>{
 let s=game();const g=s.guards[0],choices=patrolChoices(s,g);assert.ok(choices.length>0);assert.ok(choices.every(c=>c.reverse&&c.label.endsWith('(reverse)')));assert.ok(choices.every(c=>!c.label.includes('About')));
 const choice=choices.find(c=>c.route===1)!;s=applyIntent(s,'host',{type:'patrol',guard:g.id,card:choice.card});assert.deepEqual(s.guards[0].patrol!.path,[...board.guardRoutes[1].path].reverse());
});
test('flat patrol options deduplicate turn cards and apply the displayed direction',()=>{
 let s=choosePatrols(game());s.phase='guards';let g=s.guards[0];const path=[...board.guardRoutes[0].path];g.patrol={card:0,path,index:path.length-1};g.dot=84;g.free=false;g.finished=false;g.steps=0;s.availablePatrols=s.availablePatrols.filter(card=>card!==0);
 const choices=patrolChoices(s,g),reverse=choices.find(c=>c.route===0)!;assert.equal(choices.filter(c=>c.route===0).length,1);assert.equal(reverse.reverse,true);assert.equal(reverse.card,14);assert.match(reverse.label,/\(reverse\)$/);assert.ok(choices.some(c=>c.route===3&&!c.reverse));assert.ok(choices.every(c=>!c.label.includes('About')));
 s=applyIntent(s,'host',{type:'patrol',guard:g.id,card:reverse.card});g=s.guards[0];assert.deepEqual(g.patrol!.path,[...path].reverse());assert.deepEqual(legalGuardSteps(s,g),[85]);assert.match(s.messages.at(-1)!,/blue patrol \(reverse\)/);assert.ok(!s.availablePatrols.includes(14));assert.equal(patrolChoices(s,g).some(c=>c.route===0),false);
 g.dot=122;g.patrol!.index=g.patrol!.path.length-1;const normal=patrolChoices(s,g).find(c=>c.route===0)!;assert.equal(normal.reverse,false);assert.ok(!normal.label.includes('(reverse)'));assert.equal(normal.card,15);
 s=applyIntent(s,'host',{type:'patrol',guard:g.id,card:normal.card});assert.deepEqual(s.guards[0].patrol!.path,path);assert.ok(!s.availablePatrols.includes(15));
});
