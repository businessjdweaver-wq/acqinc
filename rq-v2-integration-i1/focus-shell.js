// Player shell only. Reuse existing handlers and task persistence.
(() => {
  const byId = id => document.getElementById(id);
  const dock = byId('viewNav'), toggle = byId('quickToggle');
  const sheet = byId('moreSheet'), more = byId('shellMore');
  const fan = byId('quickActions'), shade = document.createElement('div');
  shade.id = 'fanShade';
  const hint = document.createElement('output');
  hint.id = 'fanHint';
  fan.querySelector('svg')?.remove();
  const paths = {
    plannerTab:'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4',
    focusTab:'M12 2a10 10 0 1 0 .01 0 M12 7a5 5 0 1 0 .01 0 M12 12h.1',
    manageTab:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
    playTab:'M5 6h14l3 12-2 2-5-4H9l-5 4-2-2z M6 11h4m-2-2v4m7-2h.1m2-2h.1',
    stashOpen:'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4',
    cameraQuick:'M2 7h5l2-3h6l2 3h5v13H2z M12 10a4 4 0 1 0 .01 0',
    textQuick:'M4 7V4h16v3M12 4v16M9 20h6',
    dayplannerQuick:'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4',
    kudosRail:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z'
  };
  function icon(id) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
  }
  for(const id of ['plannerTab','focusTab','manageTab','playTab']) {
    byId(id).insertAdjacentHTML('afterbegin',icon(id));
  }
  // Positions in CSS pixels relative to the lower-left toggle.
  const slots = [
    ['stashOpen', 4, 70, 'Add task'],
    ['cameraQuick', 62, 35, 'Camera snapshot'],
    ['textQuick', 3, 134, 'Text snapshot'],
    ['dayplannerQuick', 71, 105, 'Dayplanner'],
    ['kudosRail', 127, 55, 'Record kudos']
  ];
  for(const [id,x,y,label] of slots) {
    const button = byId(id);
    button.innerHTML = icon(id);
    button.title = label;
    button.setAttribute('aria-label',label);
    button.style.left = x+'px';
    button.style.bottom = y+'px';
  }
  // Keep the full photo/file chooser accessible independently of quick entry.
  const chooser = byId('stashOpen').onclick;
  const photo = document.createElement('button');
  photo.textContent = 'Add photograph or file';
  photo.onclick = chooser;
  sheet.append(photo);
  byId('stashOpen').onclick = () => {
    chooser();
    byId('stashChooseText').click();
    byId('stashDestination').value = 'inbox';
    byId('stashTitle').focus();
  };
  byId('cameraQuick').onclick = () => {chooser(); byId('stashChooseCamera').click()};
  byId('textQuick').onclick = () => {chooser(); byId('stashChooseText').click()};
  for(const id of ['undo','passiveRail','dailyRail','battleRail','settingsOpen','tutorialQuick']) {
    const button = byId(id);
    const badge = button.querySelector('span');
    button.replaceChildren(button.title);
    if(badge) button.append(' ',badge);
    sheet.append(button);
  }
  sheet.addEventListener('click',event=>{
    if(event.target.closest('button')) sheet.close();
  },true);
  more.onclick = () => sheet.showModal();
  const date = () => {
    byId('focusDate').textContent = new Date().toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
  };
  date();
  document.addEventListener('visibilitychange',date);
  setInterval(date,60000);
  dock.prepend(toggle);
  dock.append(shade,fan,hint);
  const buttons = slots.map(([id])=>byId(id));
  let gesture = null, selected = null, blocked = [];
  function highlight(button) {
    selected?.classList.remove('aimed');
    selected = button;
    selected?.classList.add('aimed');
    hint.textContent = selected?.title || '';
  }
  function show(open) {
    highlight(null);
    dock.classList.toggle('fan-open',open);
    toggle.textContent = open ? '×' : '+';
    toggle.setAttribute('aria-expanded',String(open));
    toggle.title = open ? 'Close quick actions' : 'Open quick actions';
    toggle.setAttribute('aria-label',toggle.title);
    fan.setAttribute('aria-hidden',String(!open));
    fan.hidden = shade.hidden = !open;
    if(open && !blocked.length) {
      blocked = [...document.body.children,...dock.children].filter(node=>
        ![dock,toggle,fan,hint,shade].includes(node) && !node.inert &&
        !node.matches('script,style,link,dialog'));
      blocked.forEach(node=>node.inert=true);
    } else if(!open) {
      blocked.forEach(node=>node.inert=false);
      blocked = [];
      gesture = null;
    }
  }
  window.rqFan = show;
  show(false);
  shade.onclick = () => show(false);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !fan.hidden){show(false);toggle.focus()}
  });
  fan.addEventListener('click',e=>{
    if(e.target.closest('button')) {show(false);toggle.focus({preventScroll:true})}
  },true);
  fan.onfocusin = e=>highlight(e.target.closest('button'));
  toggle.onkeydown = e=>{
    if(e.key==='ArrowUp') {e.preventDefault();show(true);buttons[0].focus()}
  };
  toggle.oncontextmenu = e=>e.preventDefault();
  toggle.onclick = e=>{if(!e.detail)show(fan.hidden)};
  toggle.onpointerdown = e=>{
    if(!e.isPrimary || e.button!==0)return;
    e.preventDefault();
    gesture = {id:e.pointerId,x:e.clientX,y:e.clientY,wasOpen:!fan.hidden};
    toggle.setPointerCapture(e.pointerId);
    show(true);
  };
  function aim(e) {
    if(!gesture || gesture.id!==e.pointerId)return;
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10)gesture.moved=true;
    highlight(buttons.find(button=>{
      const r=button.getBoundingClientRect();
      return Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<=r.width/2;
    }));
  }
  toggle.onpointermove = aim;
  toggle.onpointerup = e=>{
    if(!gesture || gesture.id!==e.pointerId)return;
    aim(e);
    const {moved,wasOpen} = gesture;
    gesture = null;
    if(moved && selected) selected.click();
    else show(!moved && !wasOpen);
  };
  toggle.onlostpointercapture = toggle.onpointercancel = e=>{
    if(gesture?.id===e.pointerId)show(false);
  };
  window.addEventListener('blur',()=>show(false));
  byId('queue').addEventListener('toggle',()=>{
    if(byId('queue').open)byId('focus').classList.remove('large-clock');
  });
  // Only direct child replacements can change the primary task. Timer ticks
  // and edits to the same task must leave its illustration in place.
  const primary = byId('primary');
  const scenes = ["mira","lark","sable","bran","tobin","nessa"];
  let remaining = [], lastTask;
  function updateScene() {
    const id = primary.querySelector('.task')?.dataset.id;
    if (!id || id === lastTask) return;
    lastTask = id;
    if (!remaining.length) remaining = scenes.slice();
    const choices = remaining.filter(name => name !== primary.dataset.scene);
    const next = choices[Math.floor(Math.random() * choices.length)];
    primary.dataset.scene = next;
    remaining.splice(remaining.indexOf(next), 1);
  }
  new MutationObserver(updateScene).observe(primary, {childList:true});
  updateScene();

  function sync(){
    const current = byId('dayplannerDialog').open ? 'planner' : ['focus','manage','play'].find(id=>!byId(id).hidden);
    document.body.dataset.screen = current || 'focus';
    document.querySelector('.rq-shell-title h1').textContent = current==='focus'?'Focus':'Relentless Quest';
    for(const id of ['planner','focus','manage','play'])byId(id+'Tab').setAttribute('aria-current',String(id===current));
  }
  const observer = new MutationObserver(sync);
  for(const id of ['focus','manage','play'])observer.observe(byId(id),{attributes:true,attributeFilter:['hidden']});
  observer.observe(byId('dayplannerDialog'),{attributes:true,attributeFilter:['open']});
  sync();
})();
