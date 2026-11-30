"use strict";
// A Início do clube e a tela da Seleção precisam mostrar o MESMO próximo jogo da seleção (amistosos + eliminatórias).
const test=require("node:test");
const assert=require("node:assert/strict");
const E=require("../src/domain/engine.js");
const CN=E.CoachNational;

test("próximo jogo da seleção é o mesmo na Central e na tela da Seleção (inclui eliminatórias)", {timeout:0},()=>{
  const s=E.create({mode:"coach",catalogVersion:"fc27_v1"},4242);
  s.clubId=null;E.join(s,"gf_fc27_5",90000);s.reputation=95;
  const code="FRA";
  CN.init(s).offers.push({code,name:"França",received:s.day,expires:s.day+99999});
  CN.acceptOffer(s,E,code);
  let seenQualifier=false,checked=0;
  for(let i=0;i<700;i++){
    if(E.NationalCallups?.blocker?.(s)){try{E.NationalCallups.acknowledge(s,E.NationalCallups.blocker(s).id);}catch(e){}}
    E.advance(s,1);
    const nx=E.nextCommitment(s),ov=CN.overview(s,E),f=ov.fixtures[0];
    if(!nx||!nx.national||!f)continue;
    checked++;
    assert.equal(f.day,nx.date,`dia ${s.day}: mesma data`);
    assert.equal(f.opponent,nx.opponent,`dia ${s.day}: mesmo adversário`);
    assert.equal(f.home,nx.ownHome,`dia ${s.day}: mesmo mando`);
    if(/Rodada/.test(nx.stage||""))seenQualifier=true;
  }
  assert.ok(checked>10,"checou vários jogos");
  assert.ok(seenQualifier,"a lista da Seleção passou por jogos de eliminatórias");
});
