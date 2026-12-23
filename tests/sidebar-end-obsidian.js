// Native Obsidian fixture only; verify the stop action through its actual button.
// Simulated session state; no API, microphone or real vault content.
(async()=>{
  if(app.vault.getName()!=="obsidian-books-test") throw Error("Fixture only");
  const duo=app.plugins.getPlugin("fjg-file-focus-duo"), w=app.workspace;
  const type="fjg-file-focus-duo-vault-voice-sidebar";
  const assert=(ok,msg)=>{if(!ok)throw Error(msg)}, wait=(ms=180)=>new Promise(r=>setTimeout(r,ms));
  await duo.openVaultVoiceSidebar(); await wait(500);
  const leaf=w.getLeavesOfType(type)[0], root=leaf.view.contentEl,panel=leaf.view.panel;
  const end=root.querySelector(".fjg-vault-sidebar-end"),header=root.querySelector(".fjg-vault-sidebar-session-header");
  try {
    assert(end?.textContent==="End conversation", "Missing persistent End conversation button");
    assert(header.contains(end) && !end.closest(".fjg-vault-live-controls"), "End remains hidden in collapsible controls");
    assert(root.querySelector(".fjg-vault-live-controls").hidden && end.disabled,"Initial state must be idle with controls closed");
    let endCalls=0;
    panel.session={active:true,isTextOnly:true,end(){endCalls++;this.active=false;panel.setState("ending","Ending conversation");panel.setState("ended","Conversation ended.");},dispose(){}};
    panel.setState("connecting","Connecting");
    assert(!end.disabled,"Cannot end while connecting");
    panel.setState("connected","Connected");
    assert(!end.disabled && root.querySelector(".fjg-vault-sidebar-session-status").textContent==="Conversation active","Connected state unavailable");
    panel.addAnswer({status:"supported",answer:"Synthetic answer ".repeat(450),sources:[]});
    root.scrollTop=root.scrollHeight; await wait();
    assert(root.scrollTop>30,"Test did not scroll");
    const b=end.getBoundingClientRect(), r=root.getBoundingClientRect();
    assert(b.top>=r.top-1 && b.bottom<=r.bottom-10, "End button was scrolled out of view");
    const target=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    assert(target===end || end.contains(target),"End button was covered: "+JSON.stringify({target:target?.outerHTML?.slice(0,350),button:b.toJSON(),root:r.toJSON(),header:header.getBoundingClientRect().toJSON(),scroll:root.scrollTop}));
    end.click();await wait();
    assert(endCalls===1 && end.disabled,"End action did not stop the active session exactly once");
    assert(root.querySelector(".fjg-vault-sidebar-session-status").textContent==="Conversation ended","Ended state missing");
    assert(root.querySelector(".fjg-vault-answer-card")?.textContent.includes("Synthetic answer"),"Ending cleared the conversation");
    assert(!panel.sendButton.disabled,"Cannot start next conversation by typing");
    return "PASS "+(document.body.classList.contains("is-mobile")?"mobile":"desktop")+": persistent, hittable End conversation after scrolling; connecting and connected enabled; ended disabled, retained answer, ready for next send";
  }finally{panel?.close(true);leaf.detach();await duo.openVaultVoiceSidebar(false);}
})().catch(e=>"FAIL "+e.stack)
