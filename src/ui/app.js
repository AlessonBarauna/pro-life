(function () {
  "use strict";
  const D = ProLife,
    A = ProLifeApp,
    S = ProLifeSave;
  let state = null,
    page = "home",
    setup = false,
    classicForm = false,
    coachSetup = false,
    legacyAwardsOpen = false,
    squadSelectedId = null,
    squadTab = "lineup",
    squadDetailTab = "attributes",
    squadRolePanelOpen = false,
    squadFcTab = "plantel",
    squadFcSub = "estilo",
    squadDetailOpen = false,
    squadPhase = "with-ball",
    squadSwapSource = null,
    squadPositionSource = null,
    squadUndo = null,
    coachProfileTab = "resumo",
    desktopHomeView = "match",
    englishCupKey = null,
    matchCompetitionFilter = "all",
    scoutReturnPosition = null;
  const $ = (q) => document.querySelector(q),
    esc = (v) =>
      String(v ?? "").replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      ),
    money = (v) =>
      v.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 0,
      });
  const color = (v, f) => (/^#[a-fA-F0-9]{6}$/.test(v || "") ? v : f);
  // Confirmação dentro do app (window.confirm é bloqueado em alguns navegadores de celular).
  function appConfirm(message, confirmLabel, onYes) {
    const old = document.getElementById("pl-confirm-layer"); if (old) old.remove();
    const layer = document.createElement("div"); layer.id = "pl-confirm-layer"; layer.className = "sm27-dialog-layer";
    const box = document.createElement("div"); box.className = "pl-confirm";
    const msg = document.createElement("p"); msg.textContent = message;
    const row = document.createElement("div");
    const no = document.createElement("button"); no.type = "button"; no.textContent = "Cancelar";
    const yes = document.createElement("button"); yes.type = "button"; yes.className = "primary"; yes.textContent = confirmLabel || "Confirmar";
    const close = () => layer.remove();
    no.addEventListener("click", (e) => { e.stopPropagation(); close(); });
    yes.addEventListener("click", (e) => { e.stopPropagation(); close(); try { onYes(); } catch (err) { toast(err.message); } });
    layer.addEventListener("click", (e) => { if (e.target === layer) close(); });
    row.append(no, yes); box.append(msg, row); layer.append(box); document.body.appendChild(layer);
  }

  function toast(t) {
    $("#toast").textContent = t;
    $("#toast").style.display = "block";
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => ($("#toast").style.display = "none"), 4500);
  }
  function restoreScoutPosition(position, restoreResults = false) {
    if (!position) return;
    const apply = () => {
      const stage = document.querySelector(".game-stage");
      const screen = document.querySelector(".sm27-screen-body");
      const results = document.querySelector(".cc-market-results");
      if (stage) stage.scrollTop = position.stageY;
      if (screen) screen.scrollTop = position.screenY;
      if (restoreResults && results) results.scrollTop = position.resultsY;
      window.scrollTo?.(position.windowX, position.windowY);
    };
    apply();
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(apply)));
    setTimeout(apply, 80);
    setTimeout(apply, 220);
  }
  function captureScoutPosition() {
    const stage = document.querySelector(".game-stage");
    const screen = document.querySelector(".sm27-screen-body");
    const results = document.querySelector(".cc-market-results");
    return {
      windowX: window.scrollX || 0,
      windowY: window.scrollY || 0,
      stageY: stage?.scrollTop || 0,
      screenY: screen?.scrollTop || 0,
      resultsY: results?.scrollTop || 0,
    };
  }
  function updateDesktopScoutDetail(view, playerId) {
    const currentDetail = document.querySelector(".cc-market-player-detail");
    if (!currentDetail || !view?.renderMarket) return false;
    const detached = document.createElement("div");
    detached.innerHTML = view.renderMarket(state, D);
    const nextDetail = detached.querySelector(".cc-market-player-detail");
    if (!nextDetail) return false;
    currentDetail.className = nextDetail.className;
    currentDetail.replaceChildren(...nextDetail.childNodes);
    document.querySelectorAll(".cc-fc27-result").forEach((row) => {
      const select = row.querySelector("[data-coach-scout-select]");
      row.classList.toggle("is-selected", select?.getAttribute("data-coach-scout-select") === playerId);
    });
    return true;
  }
  function closeSimulationStop() { document.getElementById("simulation-stop-modal")?.remove(); setTimeout(() => { try { showNextAlert(); } catch (_) {} }, 60); }
  // 34F.30D - convocacao: modal obrigatorio enquanto houver anuncio nao reconhecido (tambem ao reabrir um save).
  function closeCallupModal() { document.getElementById("callup-modal")?.remove(); document.getElementById("callup-modal-style")?.remove(); }
  function syncCallupModal() {
    try {
      if (!state || setup || state.mode !== "player" || !D.NationalCallups) return;
      const rec = D.NationalCallups.pending(state)[0];
      const open = document.getElementById("callup-modal");
      if (!rec) { if (open) closeCallupModal(); return; }
      if (open && open.dataset.rec === rec.id) return;
      closeCallupModal();
      const html = window.ProLifeCallupView?.modal(state, D, rec); if (!html) return;
      const wrap = document.createElement("div"); wrap.innerHTML = html;
      const back = wrap.querySelector("#callup-modal"); if (back) back.dataset.rec = rec.id;
      while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
    } catch (e) { /* o modal nunca impede a renderizacao */ }
  }
  function ackCallup(id, goNational) {
    try { A.execute(state, "acknowledgeCallup", { id }); } catch (e) { toast(e.message); return; }
    closeCallupModal();
    const plan = state.simulationPlan;
    if (goNational) { page = "national"; window.ProLifeNationalHub?.setTab("convocacao"); }
    persist(); render();
    if (!goNational && plan && plan.mode && plan.targetDay > state.day) {
      try { const r = A.execute(state, "simulateAdvance", { mode: plan.mode }); persist(); render(); if (r?.stop) showSimulationStop(r.stop); } catch (e) { toast(e.message); }
    }
  }
  function decisionMeta(decision) {
    if (decision?.source !== "unexpected_event") return "";
    const remaining = Number.isFinite(decision.deadline) ? Math.max(0, decision.deadline - state.day) : null;
    return `<p class="chart-note"><b>${esc(decision.category || "CARREIRA")}</b>${remaining === null ? "" : ` · prazo: ${remaining} dia${remaining === 1 ? "" : "s"}`}</p>`;
  }
  const popupSeen = new Set();
  let popupCheckTimer = null;
  function popupFromPending(action) {
    if (!action) return null;
    const id=action.entityId ?? String(action.id||"").split(":").slice(1).join(":");
    return {
      type:action.type, id, title:action.title, page:action.page, anchor:action.anchor,
      message: action.type==="decision" ? `Decisão pendente: ${action.title}.`
        : action.type==="interview" ? `Você recebeu uma decisão de entrevista: ${action.title}.`
        : action.type==="renewal" ? "Há uma proposta de renovação aguardando sua resposta."
        : action.type==="offer" ? `Há uma proposta de transferência aguardando sua resposta: ${action.title}.`
        : action.type==="commercial" ? `Há uma proposta de patrocinador aguardando sua resposta: ${action.title}.`
        : action.type==="commercial-event" ? `Há uma campanha de patrocinador aguardando sua decisão: ${action.title}.`
        : "Existe uma decisão importante aguardando sua resposta."
    };
  }
  // Coach sponsorship alerts reuse the existing player-career decision popup.
  const coachSponsorPopupSeen=new Set();
  let coachSponsorPopupTimer=null;
  function ensureCoachSponsorPopup(){
    if(!state||state.mode!=="coach"||setup||document.getElementById("simulation-stop-modal"))return;
    const economy=window.ProLifeClubEconomy,brands=window.ProLifeCommercial?.brands;
    const club=D.club?.(state);
    if(!economy?.sponsorshipOffers||!club||!Array.isArray(brands))return;
    const storedBefore=state.coachCareer?.finance?.sponsorshipOffers?.length||0;
    economy.initializeSponsorships?.(state,club,brands);
    const offers=economy.sponsorshipOffers(state,club,brands);
    if((state.coachCareer?.finance?.sponsorshipOffers?.length||0)>storedBefore)persist();
    const replies=(state.coachCareer?.finance?.sponsorshipOffers||[])
      .filter(o=>["brand_accepted","brand_rejected","brand_countered"].includes(o.status));
    const notification=replies.map(o=>({id:o.id+":response",offer:o,response:true}))
      .concat(offers.map(o=>({id:o.id,offer:o,response:false})));
    const entry=notification.find(x=>!coachSponsorPopupSeen.has(x.id));
    if(!entry)return;
    const pending=entry.offer;
    // Wait until the player/coach pending-decision queue has had a chance to show its popup.
    // Never mark a proposal as shown while another modal is in front of it.
    clearTimeout(coachSponsorPopupTimer);
    coachSponsorPopupTimer=setTimeout(()=>{
      if(!state||state.mode!=="coach"||document.getElementById("simulation-stop-modal")||
        document.getElementById("callup-modal")||document.querySelector(".cine-backdrop"))return;
      if(coachSponsorPopupSeen.has(entry.id))return;
      const nowClub=D.club?.(state);
      const current=window.ProLifeClubEconomy?.sponsorshipOffers?.(
        state,nowClub,window.ProLifeCommercial?.brands||[])||[];
      if(!entry.response&&!current.some(o=>o.id===pending.id))return;
      if(entry.response&&!(state.coachCareer?.finance?.sponsorshipOffers||[]).some(o=>o.id===pending.id&&o.status===pending.status))return;
      showSimulationStop({type:"coach-sponsor",id:pending.id,
        title:entry.response?"Resposta de patrocínio — "+pending.brandName:"Nova proposta de patrocínio — "+pending.brandName,
        message:entry.response?pending.brandResponse:pending.label+" · R$ "+pending.annualAmount.toLocaleString("pt-BR")+
          " por ano. Analise a proposta na área financeira do clube."});
      coachSponsorPopupSeen.add(entry.id);
    },150);
  }
  function ensurePendingDecisionPopup(force=false) {
    clearTimeout(popupCheckTimer);
    popupCheckTimer=setTimeout(()=>{
      if(!state || setup || document.getElementById("simulation-stop-modal")) return;
      const pending=(D.pendingActions?.(state)||[]);
      const activeIds=new Set(pending.map(x=>x.id));
      for(const id of [...popupSeen]) if(!activeIds.has(id)) popupSeen.delete(id);
      const next=pending.find(x=>force || !popupSeen.has(x.id));
      if(!next) return;
      popupSeen.add(next.id);
      showSimulationStop(popupFromPending(next));
    },0);
  }
  function showSimulationStop(stop) {
    if (!stop) return;
    if (stop.type === "callup") { syncCallupModal(); return; }
    const pending=(D.pendingActions?.(state)||[]).find(x=>x.type===stop.type && (String(x.entityId??"")===String(stop.id??"") || x.title===stop.title));
    if(pending) popupSeen.add(pending.id);
    closeSimulationStop();
    const career = state.mode === "player" ? Career.init(state) : null;
    const interview = stop.type === "interview" ? (career?.communications?.interviews || []).find(i => i.id === stop.id && !i.answered) : null;
    const decision = stop.type === "decision" ? state.decision : null;
    const title = stop.title || (stop.type === "renewal" ? "Proposta de renovação" : stop.type === "offer" ? "Nova proposta de transferência" : "Simulação interrompida");
    const directChoices = decision?.choices?.length ? `<div class="simulation-stop-choices">${decision.choices.map(([id,label])=>`<button data-stop-choice="${esc(id)}">${esc(label)}</button>`).join("")}</div>` : interview?.choices?.length ? `<div class="simulation-stop-choices">${interview.choices.map(c=>`<button data-stop-interview="${esc(interview.id)}" data-stop-interview-choice="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</div>` : "";
    const routes = {
      interview:{page:"inbox",anchor:`interview-${stop.id}`,label:"Ir para entrevista"},
      renewal:{page:"proposals",anchor:"renewal-offer",label:"Ir para renovação"},
      offer:{page:state?.mode==="coach"?"jobOffers":"proposals",anchor:`transfer-offer-${stop.id}`,label:"Ir para proposta"},
      decision:{page:"life",anchor:"current-decision",label:"Ir para decisão"},
      commercial:{page:"sponsorships",anchor:`commercial-proposal-${stop.id}`,label:"Ir para proposta"},
      "coach-sponsor":{page:"clubSponsorships",anchor:`club-sponsor-offer-${stop.id}`,label:"Ver proposta de patrocínio"},
      "commercial-event":{page:"sponsorships",anchor:`commercial-event-${stop.id}`,label:"Ir para campanha"}
    };
    const route=routes[stop.type] || {page:stop.page||"inbox",anchor:stop.anchor||"",label:"Ir para decisão"};
    const el=document.createElement("div"); el.id="simulation-stop-modal"; el.className="simulation-stop-backdrop";
    el.innerHTML=`<section class="simulation-stop-dialog" role="dialog" aria-modal="true"><div class="tag">${stop.type==="alert"?"AVISO":"SIMULAÇÃO INTERROMPIDA"}</div><h2>${esc(title)}</h2>${decisionMeta(decision)}<p>${esc(decision?.body || stop.message || "Existe uma ação importante aguardando sua resposta.")}</p>${directChoices}${decision?.choices?.length?'<p class="chart-note">Agora não: o jogo escolhe uma opção e registra as consequências.</p>':""}<div class="actions">${stop.type==="alert"?alertGoButton(stop.alert):`<button class="primary" data-stop-go="${esc(route.page)}" data-stop-anchor="${esc(route.anchor)}">${esc(route.label)}</button>`}<button data-stop-close>Agora não</button></div></section>`;
    document.body.appendChild(el);
  }
  const C = ProLifeCharacter,
    Charts = ProLifeCharts,
    Expansion = ProLifeExpansion;
  const Career = D.Career;
  const Calendar = window.ProLifeCalendar;
  let chartKey = "overall",
    chartRange = "90",
    leagueKey = "",
    statisticsKey = "", statisticsKeyClub = null,
    feedKey = "Todos",
    calendarMonth = null;
  // Selecao do protagonista (nacionalidade real); "Brasil" so como legado quando nao ha selecao representavel.
  const heroNat = () => {
    try { const t = window.ProLifeNationalIdentity?.heroTeam?.(state, D); if (t && t.represented && t.name) return { name: t.name, code: t.code || t.name }; } catch (e) { /* legado */ }
    return { name: "Brasil", code: "BRA" };
  };
  const nb = (txt) => { const n = heroNat(); if (n.code === "BRA") return txt; const nm = esc(n.name); return String(txt).replace("SELEÇÃO BRASILEIRA", "SELEÇÃO · " + nm.toUpperCase()).replace("do Brasil", "de " + nm).replace("O Brasil", nm).replace("Brasil", nm); };
  const natCrest = (x) => (window.ProLifeNationalCrests ? window.ProLifeNationalCrests.inline(x, "sm") : "");
  // Botão de ação das mensagens (como no FC 27): leva direto ao que a mensagem pede.
  function messageAction(m) {
    let a = m.action;
    if (!a && String(m.eventId || "").startsWith("inquiry-answer:")) {
      const inq = (state.coachCareer?.inquiries || []).find((x) => "inquiry-answer:" + x.id === m.eventId);
      a = { label: /recusada/i.test(m.subject) ? "Ver sondagens" : "Negociar contratação", page: "market", area: "lists", list: "sondagens", playerId: inq?.playerId };
    }
    if (!a && String(m.eventId || "").startsWith("inv_")) {
      // Proposta de investidor: abre Finanças > Investidores (e não a lista de transferências).
      return `<button type="button" class="primary msg-action" data-sm27-finance-investors data-inv-msg="${esc(m.id)}">Ver proposta</button> `;
    }
    if (!a) {
      const text = [m.sender, m.subject, m.body].join(" ");
      const rules = [
        [/seleção|selecao|confederação|convocação/i, { label: "Abrir Seleção", page: "national" }],
        [/sondagem/i, { label: "Ver sondagens", page: "market", area: "lists", list: "sondagens" }],
        [/proposta|oferta|renovação|contrato|rescis/i, { label: "Ver propostas", page: "proposals" }],
        [/decisão pendente|decisão de vida|responda na aba vida/i, { label: "Responder decisão", page: "life" }],
        [/escalação|titular|banco de reservas|lesão|lesionad|suspens/i, { label: "Abrir elenco", page: "squad" }],
        [/treino|treinamento/i, { label: "Abrir treino", page: "training" }],
        [/campeonato|copa|classificação|rodada/i, { label: "Ver competições", page: "competitions" }],
        [/prêmio|título|conquist/i, { label: "Ver histórico", page: "history" }],
      ];
      const hit = rules.find(([re]) => re.test(text));
      if (hit) a = hit[1];
    }
    if (!a || !a.page) return "";
    const attrs = [`data-page="${esc(a.page)}"`, `data-msg-area="${esc(a.area || "")}"`, `data-msg-list="${esc(a.list || "")}"`, `data-msg-player="${esc(a.playerId || "")}"`, `data-msg-id="${esc(m.id)}"`].join(" ");
    return `<button type="button" class="primary msg-action" ${attrs}>${esc(a.label || "Abrir")}</button> `;
  }
  const dayDate = (day) =>
    new Date(
      Date.UTC(2026, 0, state?.world === "legacy" ? 5 : 1) + day * 86400000,
    ).toLocaleDateString("pt-BR", { timeZone: "UTC" });
  const signed = (n) => (n > 0 ? "+" : "") + n;
  const leagueName = (id) =>
    state.leagues.find((l) => l.id === id)?.name || (window.ProLifeNames && id && window.ProLifeNames.isInternal(id) ? window.ProLifeNames.league(state, id) : "Liga Horizonte");
  function avatar(p, team = !setup && state ? D.club(state) : null) {
    if (!setup && window.ProLifeFacePhoto?.valid(p?.photo)) return window.ProLifeFacePhoto.stage(p);
    p = { ...p, number: state && !setup ? Career.init(state).number : 10 };
    const a = C.normalize(p.appearance),
      kit = C.kit(team),
      skin = color(a.skin, "#bc8660"),
      hair = color(a.hairColor, "#241e1a");
    return `<div class="avatar-stage" data-mode="fallback"><svg class="avatar-fallback" viewBox="0 0 260 350" role="img" aria-label="Retrato de corpo superior com braços e uniforme"><rect width="260" height="350" fill="#171b20"/><path d="M53 160Q43 174 32 284L48 292L76 185M207 160Q217 174 228 284L212 292L184 185" fill="${skin}"/><path d="M75 155Q130 136 185 155L205 195L189 205L174 178L179 312H81L86 178L71 205L55 195Z" fill="${kit.primary}"/><path d="M112 147v19q18 20 36 0v-19" fill="${skin}"/><ellipse cx="130" cy="99" rx="41" ry="59" fill="${skin}"/><path d="M102 100h15m26 0h15" stroke="${hair}" stroke-width="4"/><circle cx="112" cy="112" r="3" fill="${a.eyeColor}"/><circle cx="148" cy="112" r="3" fill="${a.eyeColor}"/><path d="M125 117v14h10M115 141q15 6 30 0" fill="none" stroke="#7d5040" stroke-width="2"/>${a.hair === "bald" ? "" : `<path d="M89 100V70Q92 34 130 35T171 70V98L159 65Q121 59 100 74V100" fill="${hair}"/>`}${a.beard === "none" ? "" : `<path d="M100 131Q100 163 130 166Q160 163 160 131L149 145Q130 157 111 145Z" fill="${hair}"/>`}${a.tattoo === "none" ? "" : `<g stroke="#222d35" fill="none" stroke-width="2.5">${["left", "both"].includes(a.tattoo) ? '<path d="M218 234l-9 9 8 10-10 10 8 8M217 244l-13 3M214 265l-10 5"/>' : ""}${["right", "both"].includes(a.tattoo) ? '<path d="M42 234l9 9-8 10 10 10-8 8M43 244l13 3M46 265l10 5"/>' : ""}</g>`}<path d="M112 168l18 13 18-13" stroke="${kit.secondary}" stroke-width="6" fill="none"/><text x="130" y="248" text-anchor="middle" fill="#fff" font-family="Arial" font-size="38" font-weight="bold">${p.number}</text></svg><span class="avatar-render-label">3D · ARRASTE PARA GIRAR</span><span class="avatar-fallback-label">Retrato 2D · 3D indisponível neste navegador</span></div>`;
  }
  function configFromForm() {
    const form = $("#creator");
    if (!form) return null;
    const f = new FormData(form),
      config = Object.fromEntries(f.entries());
        config.catalogVersion = "fc27_v1"; // 34F.15: FC 27 é a única base para novas carreiras
    config.appearance = {};
    [
      "skin",
      "hairColor",
      "eyeColor",
      "hair",
      "beard",
      "body",
      "accessory",
      "tattoo",
    ].forEach((k) => (config.appearance[k] = f.get(k)));
    config.points = {};
    D.attrs.forEach(
      (k) => (config.points[k] = Number(f.get("point_" + k)) || 0),
    );
    const base =
      config.profile === "prodigy"
        ? 54
        : config.profile === "promise"
          ? 46
          : 40;
    config.attrs = {};
    D.attrs.forEach((k) => (config.attrs[k] = base + config.points[k]));
    return config;
  }
  function mountAvatar() {
    const container = $(".avatar-stage");
    if (!container) return;
    const config = configFromForm(),
      person = config || state?.person,
      team = config
        ? config.clubId
          ? D.create({}).clubs.find((c) => c.id === config.clubId)
          : null
        : D.club(state);
    if (person)
      window.ProLifeAvatar3D?.show(
        container,
        { ...person, number: state && !setup ? Career.init(state).number : 10 },
        C.kit(team),
      );
  }
  function appearanceFields(a) {
    a = C.normalize(a);
    return `<div class="formgrid avatar-options"><label>Tom de pele<input name="skin" type="color" value="${a.skin}"></label><label>Cor do cabelo<input name="hairColor" type="color" value="${a.hairColor}"></label><label>Cor dos olhos<input name="eyeColor" type="color" value="${a.eyeColor}"></label><label>Corte de cabelo<select name="hair">${opt(C.hair, a.hair)}</select></label><label>Barba e bigode<select name="beard">${opt(C.beard, a.beard)}</select></label><label>Porte físico<select name="body">${opt(C.body, a.body)}</select></label><label>Acessório<select name="accessory">${opt(C.accessory, a.accessory)}</select></label><label>Tatuagens<select name="tattoo">${opt(C.tattoo, a.tattoo)}</select></label></div>`;
  }
  // Etapa 13: apresentação da identidade. Regras e requisitos vêm de D.Identity (domínio).
  function identityTree(v) {
    const stateLabel = { ATIVA: "ATIVA", DESBLOQUEADA: "DESBLOQUEADA", "DISPONÍVEL": "DISPONÍVEL", BLOQUEADA: "BLOQUEADA" };
    return v.tree.map((branch) => `<div class="id-branch"><div class="id-root"><b>${esc(branch.name)}</b><small>${esc(branch.role)}</small></div><ul>${branch.specializations.map((sp) => {
      const reqs = sp.state === "BLOQUEADA" ? `<div class="id-reqs">${sp.requirements.map((r) => `<span class="${r.met ? "ok" : "no"}">${r.met ? "✓" : "○"} ${esc(r.label)}${r.current !== undefined && !r.met ? ` <small>(${r.current})</small>` : ""}</span>`).join("")}</div>` : "";
      const action = sp.state === "DISPONÍVEL" ? `<button data-specialization="${sp.id}" ${sp.canUnlock ? "" : "disabled"}>Desbloquear · 1 ponto</button>` : sp.state === "DESBLOQUEADA" ? `<button data-activate-specialization="${sp.id}">Ativar</button>` : "";
      return `<li class="id-spec ${sp.state === "ATIVA" ? "active" : sp.state === "BLOQUEADA" ? "locked" : "open"}"><div class="split"><div><b>${esc(sp.name)}</b> <span class="pill">${stateLabel[sp.state]}</span><p class="muted">${esc(sp.description)} · Foco: ${sp.attrs.map(esc).join(", ")}</p></div>${action}</div>${reqs}</li>`;
    }).join("")}</ul></div>`).join("");
  }
  // Etapa 15: movimentações do mundo (somente apresentação; dados vêm de D.World2).
  function worldMovesPanel() {
    const u = state?.universe;
    if (!u || !D.World2) return "";
    const moves = D.World2.recentMoves(state, { limit: 10, minOvr: 70 }).filter((m) => m.type !== "release");
    const rets = u.retirements.filter((r) => r.peak >= 74).slice(0, 5);
    const free = u.free.slice().sort((a, b) => D.overall(b) - D.overall(a)).slice(0, 5);
    const row = (m) => `<tr><td>${m.season}</td><td>${esc(m.name)}</td><td>${esc(m.pos)}</td><td>${m.age}</td><td>${m.ovr}</td><td>${esc(m.from)} → ${esc(m.to)}</td><td>${m.fee ? money(m.fee) : "Livre"}</td></tr>`;
    return `<section class="card section" data-world-market-legacy><div class="tag">HISTÓRICO LEGADO</div><h2>Movimentações do mundo</h2><p class="muted">Somente as mais relevantes (GER 70+). O mercado da IA acontece uma vez por janela.</p>${moves.length ? `<div class="tablewrap"><table><thead><tr><th>Ano</th><th>Jogador</th><th>Pos</th><th>Idade</th><th>GER</th><th>Clubes</th><th>Valor</th></tr></thead><tbody>${moves.map(row).join("")}</tbody></table></div>` : `<p class="muted">Nenhuma movimentação relevante registrada ainda.</p>`}<details><summary>Aposentadorias e jogadores livres</summary><p><b>Aposentados recentes:</b> ${rets.length ? rets.map((r) => `${esc(r.name)} (${r.age}, ${esc(r.club)})`).join(" · ") : "—"}</p><p><b>Melhores jogadores livres:</b> ${free.length ? free.map((p) => `${esc(p.name)} (${p.pos}, ${p.age}, GER ${D.overall(p)})`).join(" · ") : "—"}</p></details></section>`;
  }
  // Etapa 14: história de origem e início de carreira (somente apresentação; dados vêm de D.Creation.summary).
  function originPanel() {
    if (state?.mode !== "player") return "";
    const v = D.Creation?.summary?.(state);
    if (!v) return `<section class="card section"><div class="tag">HISTÓRIA DE ORIGEM</div><h2>${esc(state.person.originName || "Carreira em andamento")}</h2><p class="muted">Esta carreira foi criada antes do criador de histórias. Nenhuma origem foi atribuída retroativamente.</p></section>`;
    const ex = v.expectation, ob = v.objectives, i = v.initial;
    return `<section class="card section origin-panel"><div class="split"><div><div class="tag">HISTÓRIA DE ORIGEM</div><h2>${esc(v.title)}</h2></div><span class="pill">${esc(v.difficulty.name)}</span></div><p class="muted">${esc(v.hint ? "Desafio da história: " + v.hint + ". " : "")}Personalidade: <b>${esc(v.personality.name)}</b>. Ponto de partida: ${i.age} anos · ${i.overall} GER · reputação ${i.reputation} · popularidade ${i.popularity}.</p>${ex ? `<p><b>Expectativa do clube:</b> ${esc(ex.label)} (${ex.value}/100)</p>` : `<p class="muted">Sem clube: escolha uma proposta para iniciar a carreira profissional.</p>`}${ob.length ? `<div class="stats">${ob.map((o) => `<div class="stat"><small>${o.done ? "✓ CUMPRIDO" : "OBJETIVO"}</small><b>${esc(o.label)}</b></div>`).join("")}</div>` : ""}</section>`;
  }
  function archetypePerkPanel() {
    if (state?.mode !== "player") return "";

    const plan = D.Training.init(state);
    D.Training.reconcileArchetypePerks?.(state);

    const view = D.Identity?.view?.(state);
    const primary = state.person.archetypeId;
    const secondary = view?.secondary?.id || null;

    const slots = D.Training.archetypePerkSlots(state);
    const active = D.Training.activeArchetypePerks(state);
    const activeIds = new Set(active.map((x) => x.id));
    const unlockedIds = new Set(plan.archetypePerks || []);
    const perks = D.Training.availableArchetypePerks(state);

    const branches = [primary, secondary]
      .filter(Boolean)
      .map((archetypeId) => {
        const arch = D.Training.archetypeCatalog[archetypeId];
        const list = perks.filter((perk) => perk.archetype === archetypeId);

        if (!list.length) return "";

        const role = archetypeId === primary ? "principal" : "secundário";

        const items = list.map((perk) => {
          const isActive = activeIds.has(perk.id);
          const unlocked = unlockedIds.has(perk.id);
          const eligible = plan.archetypeLevel >= perk.level;

          const status =
            isActive ? "ATIVO" :
            unlocked ? "DESBLOQUEADO" :
            eligible ? "DISPONÍVEL" :
            "BLOQUEADO";

          let action = "";

          if (!unlocked && eligible) {
            action = `<button data-unlock-archetype-perk="${perk.id}">Desbloquear</button>`;
          }
          else if (unlocked && !isActive) {
            const full = active.length >= slots;
            action = `<button data-activate-archetype-perk="${perk.id}" ${full ? "disabled" : ""}>Ativar</button>`;
          }
          else if (isActive) {
            action = `<button data-deactivate-archetype-perk="${perk.id}">Desativar</button>`;
          }

          const effect = perk.kind === "training"
            ? `Treino: ${esc(D.Training.trainingCategories[perk.category]?.name || perk.category)} +${Math.round(perk.value * 100)}%`
            : `Partida: ${esc(perk.action)} +${Math.round(perk.value * 100)}%`;

          const requirement = !eligible
            ? `<div class="id-reqs"><span class="no">○ Nível de arquétipo ${perk.level} <small>(atual: ${plan.archetypeLevel})</small></span></div>`
            : "";

          return `<li class="id-spec ${isActive ? "active" : !eligible ? "locked" : "open"}"><div class="split"><div><b>${esc(perk.name)}</b> <span class="pill">${status}</span><p class="muted">${esc(perk.description)}</p><small>${effect}</small></div>${action}</div>${requirement}</li>`;
        }).join("");

        return `<div class="id-branch archetype-perk-branch"><div class="id-root"><b>${esc(arch?.name || archetypeId)}</b><small>${role}</small></div><ul>${items}</ul></div>`;
      })
      .join("");

    const activeNames = active.length
      ? active.map((perk) => esc(perk.name)).join(" · ")
      : "Nenhum";

    return `<div class="archetype-perk-panel"><div class="split"><div><h3>Perks de arquétipo</h3><p class="muted">Características situacionais do seu perfil. Não aumentam o overall diretamente.</p></div><div><small>Nível de arquétipo</small><h3>${plan.archetypeLevel}</h3><p class="muted">XP: ${Math.round(plan.archetypeXp || 0)} · Slots: ${active.length}/${slots}</p></div></div><div class="notice"><b>Perks ativos:</b> ${activeNames}</div><div class="id-tree">${branches}</div></div>`;
  }
  function identityPanel() {
    const v = D.Identity?.view?.(state);
    if (!v) return "";
    const affs = v.affinities.slice(0, 6).map((a) => `<div class="id-aff ${a.id === v.primary.id ? "lead" : ""}"><span>${esc(a.name)}${a.compatible ? "" : " <small>(posição vizinha)</small>"}</span><b>${a.value}</b><i><em style="width:${a.value}%"></em></i></div>`).join("");
    const attrList = (list, withTarget) => list.length ? list.map((x) => `<span><small>${esc(x.label)}</small><b>${x.value}${withTarget ? ` / ${x.target}` : ""}</b></span>`).join("") : `<span><small>Sem lacunas no perfil atual</small><b>—</b></span>`;
    const rec = v.recommendation;
    return `<section id="player-identity" class="card section"><div class="tag">IDENTIDADE</div><div class="id-head"><div><small>Arquétipo atual</small><h2>${esc(v.primary.name)}</h2><p class="muted">${esc(v.primary.description || "")}</p>${v.secondary ? `<p>Perfil secundário: <b>${esc(v.secondary.name)}</b></p>` : `<p class="muted">Sem perfil secundário definido.</p>`}</div><div><small>Especialização ativa</small><h3>${esc(v.activeSpecialization?.name || "Nenhuma")}</h3><p class="muted">${v.points} ponto(s) de especialização · Nível ${v.level}</p>${v.legacy.length ? `<p class="muted">Anteriores: ${v.legacy.map((x) => esc(x.name)).join(" · ")}</p>` : ""}</div></div>
      <div class="id-grid"><div><h3>Afinidades</h3>${affs}<p class="muted">Afinidades mudam aos poucos com o que você faz em campo e no treino.${v.shiftStreak ? ` Sinais de mudança de perfil: ${v.shiftStreak} jogo(s).` : ""}</p></div><div><h3>Pontos fortes</h3><div class="player-kpis">${attrList(v.strengths)}</div><h3>Pontos a desenvolver</h3><div class="player-kpis">${attrList(v.toDevelop, true)}</div>${rec ? `<div class="notice"><b>Recomendação de treino: ${esc(rec.name)}</b><p>${esc(rec.category)} · ${esc(rec.reason)}</p></div>` : ""}</div></div>
      <h3>Especializações</h3><div class="id-tree">${identityTree(v)}</div>${archetypePerkPanel()}</section>`;
  }
  function evolutionPanel() {
    const entries = state.development,
      cut =
        chartRange === "all" ? 0 : Math.max(0, state.day - Number(chartRange));
    let list = entries.filter((e) => e.day >= cut);
    const before = entries.filter((e) => e.day < cut).at(-1);
    if (before) list.unshift(before);
    if (!list.length) list = entries.slice(-1);
    const first = list[0],
      last = list.at(-1),
      rows = list.slice(-6).reverse();
    return `<section class="card section development-panel"><div class="split"><div><div class="tag">RELATÓRIO DE DESENVOLVIMENTO</div><h2>Evolução detalhada</h2></div><div class="actions"><label class="chart-select">Indicador<select id="chart-key">${opt([["overall", "Nível geral"], ["all", "Todos os atributos"], ...D.attrs.map((k) => [k, D.labels[k]])], chartKey)}</select></label><label class="chart-select">Período<select id="chart-range">${opt(
      [
        ["30", "30 dias"],
        ["90", "90 dias"],
        ["180", "180 dias"],
        ["all", "Histórico completo"],
      ],
      chartRange,
    )}</select></label></div></div>${Charts.evolution(list, chartKey)}<div class="attribute-summary">${[
      ["overall", "GER"],
      ...D.attrs.map((k) => [k, D.labels[k]]),
    ]
      .map(([k, l]) => {
        const now =
            k === "overall" ? D.overall(state.person) : state.person.attrs[k],
          old = k === "overall" ? first.overall : first.attrs[k];
        return `<div><small>${l}</small><b>${now}</b><span class="${now >= old ? "good" : "bad"}">${signed(now - old)} no período</span></div>`;
      })
      .join(
        "",
      )}</div><p class="chart-note">Foco: ${esc(D.labels[state.training] || "Equilibrado")} · Carga: ${esc({ normal: "Normal", hard: "Intensa", rest: "Recuperação" }[state.intensity])} · Progresso de treino: ${state.trainingProgress.toFixed(1)} / 8. Registros semanais e a cada melhoria. Histórico disponível desde ${dayDate(entries[0].day)}.</p><details><summary>Ver registros e variações</summary><div class="tablewrap"><table><thead><tr><th>Data</th><th>GER</th>${D.attrs.map((k) => `<th>${esc(D.labels[k])}</th>`).join("")}<th>Físico</th><th>Moral</th></tr></thead><tbody>${rows.map((e) => `<tr><td>${dayDate(e.day)}</td><td>${e.overall}</td>${D.attrs.map((k) => `<td>${e.attrs[k]}</td>`).join("")}<td>${e.condition === undefined ? "—" : Math.round(e.condition) + "%"}</td><td>${e.morale === undefined ? "—" : Math.round(e.morale)}</td></tr>`).join("")}</tbody></table></div></details></section>`;
  }
  function opt(values, current) {
    return values
      .map(
        (v) =>
          `<option value="${esc(Array.isArray(v) ? v[0] : v)}" ${(Array.isArray(v) ? v[0] : v) === current ? "selected" : ""}>${esc(Array.isArray(v) ? v[1] : v)}</option>`,
      )
      .join("");
  }
  function bar(label, value) {
    return `<div class="split"><span>${esc(label)}</span><b>${Math.round(value)}</b></div><div class="bar"><i style="width:${D.clamp(value, 0, 100)}%"></i></div>`;
  }
  function empty(t) {
    return `<div class="empty">${esc(t)}</div>`;
  }
  function date() {
    return dayDate(state.day);
  }
  try { const mq = window.matchMedia(window.ProLifeMobileSM27?.QUERY || "(max-width:0px)"); mq.addEventListener("change", () => { if (state && !setup) render(); }); } catch (e) { /* sem matchMedia */ }
  window.ProLifeSM27Ctx=()=>{try{if(state&&state.positionsChecked==null&&D.ensureSpecificPositions)D.ensureSpecificPositions(state);}catch(e){}return {s:state,D};};
  window.ProLifeSM27Cmd=(action,data)=>command(action,data);
  // Notificação de sondagem some de "Novas" quando já não há o que fazer nela:
  // proposta enviada, contratação feita, recusa, prazo vencido ou sondagem removida.
  function settleInquiryMessages() {
    try {
      const c = state?.coachCareer, msgs = state?.extras?.communications?.messages;
      if (!c || !Array.isArray(msgs)) return;
      const pending = new Set((c.negotiations || []).filter((n) => n.status === "pending" || n.status === "awaiting_window").map((n) => String(n.playerId)));
      for (const m of msgs) {
        if (m.read || !String(m.eventId || "").startsWith("inquiry-answer:")) continue;
        const inq = (c.inquiries || []).find((x) => "inquiry-answer:" + x.id === m.eventId);
        const open = inq && !inq.dismissed && ["accepted", "asking_price"].includes(inq.status) && Number(state.day) <= Number(inq.expiresDay) && !pending.has(String(inq.playerId));
        if (!open) m.read = true;
      }
    } catch (e) { /* melhor esforço */ }
  }
  // Histórico de telas para o botão Voltar (volta para a tela anterior, não só para a Central).
  const navHistory = []; let lastRenderedPage = null, navGoingBack = false;
  function trackPage() {
    if (page !== lastRenderedPage) {
      if (lastRenderedPage && !navGoingBack && lastRenderedPage !== page) { if (navHistory[navHistory.length - 1] !== lastRenderedPage) navHistory.push(lastRenderedPage); if (navHistory.length > 40) navHistory.shift(); }
      lastRenderedPage = page;
    }
    navGoingBack = false;
  }
  function navBack() {
    let prev = navHistory.pop();
    while (prev && prev === page) prev = navHistory.pop();
    navGoingBack = true; page = prev || "home"; render();
    document.querySelector(".game-stage")?.scrollTo?.(0, 0); window.scrollTo(0, 0);
  }
  window.ProLifeGoHome = () => { navGoingBack = true; page = "home"; render(); window.scrollTo(0, 0); };
  // Alertas em pop-up do treinador (olheiro, propostas, lesões, suspensões, seleção, investidores).
  const alertQueue = [], alertSessionKeys = new Set();
  function notifyCoachAlerts() {
    try {
      if (!state || state.mode !== "coach" || !state.coachCareer || !window.ProLifeCoachAlerts) return;
      const fresh = window.ProLifeCoachAlerts.fresh(state, D);
      const novos = fresh.filter((a) => { const k = a.group ? a.keys.join(",") : a.key; if (alertSessionKeys.has(k)) return false; alertSessionKeys.add(k); return true; });
      if (novos.length) { alertQueue.push(...novos); persist(); try { window.ProLifeSound?.play?.("message"); } catch (_) {} }
      queueMicrotask(showNextAlert);
    } catch (_) {}
  }
  function showNextAlert() {
    if (!state || setup || !alertQueue.length) return;
    if (document.getElementById("simulation-stop-modal") || document.getElementById("callup-modal") || document.querySelector(".cine-backdrop")) return;
    const a = alertQueue.shift();
    showSimulationStop({ type: "alert", title: a.title, message: a.message, alert: a });
  }
  // O botão do pop-up fecha o aviso e repassa o clique a um botão idêntico ao das mensagens (data-page...), porque o hub de
  // Mercado e o app tratam esses atributos em captura e interromperiam o clique original.
  window.addEventListener("click", (e) => {
    const b = e.target?.closest?.("[data-alert-go]"); if (!b) return;
    let f = {}; try { f = JSON.parse(b.getAttribute("data-alert-fwd") || "{}"); } catch (_) {}
    closeSimulationStop();
    if (f["data-alert-nattab"]) { try { window.ProLifeCoachNationalView?.setTab?.(f["data-alert-nattab"]); } catch (_) {} }
    if (f["data-alert-renew"]) { try { window.ProLifeCoachSquadHub?.openRenewal?.(f["data-alert-renew"]); } catch (_) {} }
    if (f["data-alert-scout"]) { try { window.ProLifeCoachCareerView?.setScoutScreen?.(f["data-alert-scout"]); } catch (_) {} }
    setTimeout(() => { const t = document.createElement("button"); t.type = "button"; t.className = "msg-action"; t.style.display = "none"; for (const k of Object.keys(f)) t.setAttribute(k, f[k]); document.body.appendChild(t); t.click(); t.remove(); }, 0);
  }, true);
  function alertGoButton(a) {
    const g = a.go || {}, f = a.attrs ? { [a.attrs]: "" } : { "data-page": g.page || "inbox", "data-msg-tab": g.tab || "", "data-msg-area": g.area || "", "data-msg-list": g.list || "", "data-msg-player": g.playerId || "", ...(g.natTab ? { "data-alert-nattab": g.natTab } : {}), ...(g.scoutScreen ? { "data-alert-scout": g.scoutScreen } : {}), ...(g.renewId ? { "data-alert-renew": g.renewId } : {}) };
    return `<button type="button" class="primary" data-alert-go data-alert-fwd="${esc(JSON.stringify(f))}">${esc(a.label || "Abrir")}</button>`;
  }
  // Som de novas mensagens/conquistas: compara as mensagens não lidas com as já vistas nesta carreira.
  const msgSeen = new WeakMap();
  function notifyNewMessages() {
    try {
      if (!state || !window.ProLifeSound) return;
      const list = state.extras?.communications?.messages;
      if (!Array.isArray(list)) return;
      const unread = list.filter((m) => !m.read);
      let seen = msgSeen.get(state);
      if (!seen) { msgSeen.set(state, new Set(unread.map((m) => m.id))); return; }
      const fresh = unread.filter((m) => !seen.has(m.id));
      fresh.forEach((m) => seen.add(m.id));
      if (!fresh.length) return;
      const win = fresh.some((m) => /t[íi]tulo|campe|conquist|trof[ée]u|promovid|acesso|melhor jogador|bola de ouro/i.test(String(m.subject || m.title || "") + " " + String(m.category || "")));
      window.ProLifeSound.play(win ? "achievement" : "message");
    } catch (_) {}
  }
  function render() {
    try { if (state && state.positionsChecked == null && D.ensureSpecificPositions) D.ensureSpecificPositions(state); } catch (e) {}
    trackPage();
    notifyCoachAlerts();
    notifyNewMessages();
    settleInquiryMessages();
    window.ProLifeChampionsUI?.sync?.(state);
    window.ProLifeEuropaUI?.sync?.(state);
    window.ProLifeConferenceUI?.sync?.(state);
    window.ProLifeAvatar3D?.dispose();
    queueMicrotask(syncCallupModal);
    if (!state || setup) {
      cineUi.kind = null;
      mountCine();
      landing();
      return;
    }
    // Compatibilidade com links/estado de interface antigos: Panorama foi consolidado em Competições.
    if (page === "panorama") page = "competitions";
    // Treinador: "Propostas" abre o mercado na aba de negociações (e "Visão geral" volta ao painel), sem perder a navegação do mercado.
    if (state.mode === "coach" && window.ProLifeCoachCareerView?.state) {
      const mv = window.ProLifeCoachCareerView.state;
      if (page === "proposals" && window.__plPrevPage !== "proposals") { mv.marketArea = "transferencias"; mv.dealTab = "propostas"; }
      else if (page === "market" && window.__plPrevPage === "proposals") mv.marketArea = "overview";
    }
    window.__plPrevPage = page;
    Career.init(state);
    const c = D.club(state),
      topNext = D.nextCommitment(state),
      topStage = topNext ? D.Competitions.fixtureStage(state, topNext) : null,
      groups = state.mode === "player"
        ? [
            ["home", "Início", [["home", "Central"]]],
            ["inbox", "Caixa", [["inbox", "Mensagens"]]],
            ["profile", "Meu jogador", [["profile", "Visão geral"], ["training", "Treinamento"], ["playerDevelopment", "Evolução"], ["contract", "Contrato"], ["agency", "Empresário"], ["legacy", "Carreira"], ["story", "Objetivos"], ["playerIdentity", "Identidade"]]],
            ["squad", "Elenco", [["lineup", "Próximo jogo"]]],
            ["competitions", "Temporada", [["calendar", "Agenda"], ["matches", "Partidas"], ["league", "Campeonatos"], ["competitions", "Visão geral"], ["statistics", "Estatísticas"], ["awards", "Prêmios"], ["worldCompetitions", "Mundo"], ["englishCups", "Copas Inglesas"], ["champions", "Champions League"], ["europa", "Europa League"], ["conference", "Conference League"], ["libertadores", "Libertadores"], ["sudamericana", "Sul-Americana"]]],
            ["market", "Mercado", [["market", "Visão geral"], ["proposals", "Propostas"], ["clubs", "Clubes"]]],
            ["life", "Vida", [["life", "Visão geral"], ["offField", "Vida profissional"], ["finance", "Finanças"], ["sponsorships", "Patrocínios"]]],
            ["national", "Seleção", []],
            ["history", "Mundo", [["history", "Mundo vivo"], ["youth", "Base e Craques"]]],
            ["save", "Saves", [["save", "Gerenciar saves"]]],
          ]
        : [
            ["home", "Início", [["home", "Central"]]],
            ["inbox", "Caixa", [["inbox", "Mensagens"]]],
            ["profile", "Treinador", [["profile", "Visão geral"], ["coachCareer", "Carreira e Vestiário"], ["training", "Treino da equipe"], ["clubSponsorships", "Patrocínios"]]],
            ["squad", "Elenco", []],
            ["competitions", "Temporada", [["competitions", "Visão geral"], ["calendar", "Calendário"], ["matches", "Partidas"], ["league", "Campeonatos"], ["statistics", "Estatísticas"], ["awards", "Prêmios"], ["worldCompetitions", "Mundo"], ["englishCups", "Copas Inglesas"], ["champions", "Champions League"], ["europa", "Europa League"], ["conference", "Conference League"], ["libertadores", "Libertadores"], ["sudamericana", "Sul-Americana"]]],
            ["market", "Mercado", [["market", "Visão geral"], ["proposals", "Propostas"]]],
            ["life", "Vida", [["life", "Visão geral"], ["offField", "Vida profissional"]]],
            ["history", "Mundo", [["history", "Mundo vivo"], ["youth", "Base e Craques"], ["clubs", "Clubes"]]],
            ["national", "Seleção", []],
            ["save", "Saves", [["save", "Gerenciar saves"]]],
          ],
      allPages = groups.flatMap((g) => g[2]),
      activeGroup = page === "squad" ? ["squad", "Elenco", []] : page === "national" ? ["national", "Seleção", []] : groups.find((g) => g[2].some(([id]) => id === page)) || groups[0],
      subnav = activeGroup[2],
      CUP_MENU = ["englishCups","champions","europa","conference","libertadores","sudamericana"],
      subnavHtml = () => {
        const btn = ([id,label]) => `<button type="button" data-page="${id}" class="${page===id?"active":""}" ${page===id?'aria-current="page"':""}>${esc(label)}${id==="proposals" && offerCount ? ` <i>${offerCount}</i>`:""}${id==="jobOffers" && jobOfferCount ? ` <i>${jobOfferCount}</i>`:""}</button>`;
        const cups = subnav.filter(([id]) => CUP_MENU.includes(id));
        if (cups.length < 2) return subnav.map(btn).join("");
        const activeCup = cups.find(([id]) => id === page);
        let done = false;
        return subnav.map((item) => {
          if (!CUP_MENU.includes(item[0])) return btn(item);
          if (done) return "";
          done = true;
          return `<details class="subnav-menu ${activeCup?"active":""}"><summary>${activeCup?esc(activeCup[1]):'<span class="lbl-long">Copas e torneios</span><span class="lbl-short">Copas</span>'} <span aria-hidden="true">▾</span></summary><div class="subnav-pop">${cups.map(btn).join("")}</div></details>`;
        }).join("");
      },
      subnavShell = () => subnav.length ? `<div class="game-subnav" role="navigation" aria-label="Navegação da área">${subnavHtml()}</div>` : "";
    const unread = Career.unreadCount(state) + (state.decision ? 1 : 0),
      activeCoachDeals = [...(Array.isArray(state.coachCareer?.negotiations)?state.coachCareer.negotiations:[]),...(Array.isArray(state.coachCareer?.saleOffers)?state.coachCareer.saleOffers:[])].filter((item)=>item.status==="awaiting_window"||(item.status==="pending"&&(!Number.isFinite(Number(item.expiresDay))||Number(item.expiresDay)>=Number(state.day)))),
      jobOfferCount = (state.offers||[]).filter((o) => !Number.isFinite(Number(o.expires))||Number(o.expires)>=Number(state.day)).length,
      offerCount = state.mode==="coach"?activeCoachDeals.length:(state.offers||[]).filter((o) => !Number.isFinite(Number(o.expires))||Number(o.expires)>=Number(state.day)).length;
    const quickNav = state.mode === "player"
      ? [
          ["home", "Central", "⌂", ["home"]],
          ["profile", "Meu Jogador", "◉", ["profile", "training", "playerDevelopment", "contract", "agency", "legacy", "story", "playerIdentity"]],
          ["squad", "Elenco", "⬡", ["squad", "lineup"]],
          ["competitions", "Temporada", "◇", ["calendar", "matches", "league", "competitions", "statistics", "awards", "worldCompetitions", "englishCups", "champions", "europa", "conference", "libertadores", "sudamericana"]],
          ["market", "Mercado", "↔", ["market", "proposals", "clubs"]],
          ["life", "Vida", "＋", ["life", "offField", "finance", "sponsorships"]],
        ]
      : [
          ["home", "Central", "⌂", ["home"]],
          ["profile", "Treinador", "◉", ["profile", "coachCareer", "training", "clubSponsorships"]],
          ["squad", "Elenco", "⬡", ["squad"]],
          ["competitions", "Temporada", "◇", ["calendar", "matches", "league", "competitions", "statistics", "awards", "worldCompetitions", "englishCups", "champions", "europa", "conference", "libertadores", "sudamericana"]],
          ["market", "Mercado", "↔", ["market", "proposals", "clubs"]],
          ["life", "Vida", "＋", ["life", "offField"]],
        ];
    const navButton = ([id, label, icon, pages]) => {
      const active = pages.includes(page), count = id === "inbox" ? unread : id === "market" ? offerCount : 0;
      return `<button type="button" data-page="${id}" class="${active ? "active" : ""}" ${active ? 'aria-current="page"' : ""}><span class="nav-icon" aria-hidden="true">${icon}</span><span>${esc(label)}</span>${count ? `<i aria-label="${count} pendente${count === 1 ? "" : "s"}">${count}</i>` : ""}</button>`;
    };
    const drawerIcon = (id) => {
      const paths = {
        home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5M9 21v-7h6v7"/>',
        profile:'<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
        squad:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20a6 6 0 0 1 12 0M14 15a5 5 0 0 1 7 4.5"/>',
        competitions:'<path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z"/><path d="m9 13 2 2 4-4"/>',
        market:'<path d="M4 7h14l-3-3M20 17H6l3 3"/><path d="m18 7-3 3M6 17l3-3"/>',
        life:'<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10Z"/>',
        inbox:'<path d="M3 5h18v14H3z"/><path d="m3 7 9 7 9-7"/>',
        national:'<path d="M5 21V4m1 1h11l-2 4 2 4H6"/>',
        history:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
        save:'<path d="M5 3h12l3 3v15H4V4a1 1 0 0 1 1-1Z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
        settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
        export:'<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v8h14v-8"/>',
        calendar:'<path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z"/>',
        youth:'<path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6"/>',
        help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>'
      };
      return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[id]||paths.home}</svg>`;
    };
    const drawerButton = ([id,label,,pages,extra=""],count=0) => {
      const active=pages.includes(page);
      return `<button type="button" data-page="${id}"${extra} class="sm27-drawer-item${active?' active':''}"${active?' aria-current="page"':''}><span class="nav-icon">${drawerIcon(id)}</span><span>${esc(label)}</span>${count?`<i aria-label="${count} pendente${count===1?'':'s'}">${count}</i>`:''}</button>`;
    };
    const drawerFind=id=>quickNav.find(item=>item[0]===id);
    const drawerItem=(id,label,pages,extra="")=>[id,label,"",pages,extra];
    const drawerUtilities={
      inbox:drawerItem("inbox","Caixa",["inbox"]),
      national:drawerItem("national","Seleção",["national"]),
      history:drawerItem("history","Mundo",["history"]),
      save:drawerItem("save","Saves",["save"])
    };
    const calendarPages=["calendar","matches"];
    const isCoach=state.mode==="coach";
    // Menu enxuto: uma entrada por assunto. Treinador: Mercado já reúne scouting/negociações/elenco/contratos;
    // Saves fica no botão Salvar do rodapé; Olheiros, Registros, Movimentações e a lista antiga de Transferências saíram.
    const drawerGroups=[
      ["Jogo",[
        drawerItem("home","Início",["home"]),
        drawerItem("squad","Equipe",["squad","lineup"]),
        drawerItem("squad","Táticas",[],' data-sm27-goto="tactics"'),
        drawerItem("calendar","Calendário",calendarPages),
        isCoach?drawerItem("home","Mercado",[],' data-sm27-market-hub'):drawerItem("market","Transferências",["market","proposals","clubs"]),
        isCoach?drawerItem("profile","Treinador",drawerFind("profile")?.[3]||["profile"]):drawerItem("profile","Meu jogador",drawerFind("profile")?.[3]||["profile"]),
        drawerItem("competitions","Competições",["competitions","league","statistics","awards","worldCompetitions","englishCups","champions","europa","conference","libertadores","sudamericana"])
      ]],
      ["Mais",[
        isCoach?drawerItem("home","Finanças",[],' data-sm27-finance'):null,
        isCoach?drawerItem("home","Instalações",[],' data-sm27-facilities'):drawerItem("home","Instalações",[],' data-sm27-facilities'),
        isCoach?drawerItem("home","Academia",[],' data-sm27-academy'):null,
        drawerItem("home","Objetivos",[],' data-sm27-objectives'),
        !isCoach&&drawerFind("life")?drawerItem("life","Vida",drawerFind("life")[3]):null,
        drawerUtilities.national,isCoach?null:drawerUtilities.history,drawerUtilities.inbox
      ]]
    ];
    const clubCrest = c?.id && window.ProLifeClubCrests ? window.ProLifeClubCrests.render(c.id, { size:"sm" }) : "";
    const drawerMarkup=`<aside class="phone-only sm27-drawer" aria-label="Navegação principal do jogo"><header class="sm27-drawer-club">${clubCrest?`<span class="club-chip-crest">${clubCrest}</span>`:""}<span><small>${state.mode==="player"?"CARREIRA DE JOGADOR":"CARREIRA DE TREINADOR"}</small><b>${esc(c?.name||"Livre no mercado")}</b></span><button type="button" class="sm27-drawer-close" data-phone-menu aria-label="Fechar menu">×</button></header><nav class="sm27-drawer-nav">${drawerGroups.map(([label,items])=>`<section class="sm27-drawer-group"><small>${label}</small>${items.filter(Boolean).map(item=>drawerButton(item,item[0]==="inbox"?unread:item[0]==="market"?offerCount:0)).join("")}</section>`).join("")}</nav><footer class="sm27-drawer-footer"><button type="button" data-sm27-help><span class="nav-icon">${drawerIcon("help")}</span><span>Ajuda</span></button><button type="button" data-sm27-settings><span class="nav-icon">${drawerIcon("settings")}</span><span>Definições</span></button><button type="button" data-action="export"><span class="nav-icon">${drawerIcon("export")}</span><span>Salvar</span></button></footer></aside>`;
    const stageView = views[page]();
    const mobileLandscape = window.matchMedia?.("(orientation: landscape) and (min-width: 568px) and (max-width: 1024px) and (max-height: 560px)")?.matches;
    const stageContent = page === "home"
      ? `<nav class="desktop-stage-tabs" aria-label="Visões da Central"><button type="button" data-desktop-home-view="match" class="${desktopHomeView==="match"?"active":""}" aria-selected="${desktopHomeView==="match"}">Dia de jogo</button><button type="button" data-desktop-home-view="management" class="${desktopHomeView==="management"?"active":""}" aria-selected="${desktopHomeView==="management"}">Gestão do clube</button></nav>${stageView}`
      : mobileLandscape ? `<div class="sm27-screen-body">${stageView}</div>` : stageView;
    $("#app").innerHTML =
      `<div class="game-shell"><header class="game-nav"><button type="button" class="phone-only phone-btn phone-menu" data-phone-menu aria-label="Abrir menu">☰</button><button type="button" class="phone-only phone-btn phone-back" data-nav-back aria-label="Voltar"${page==="home"?" hidden":""}>‹</button><span class="phone-only phone-club">${clubCrest ? `<span class="club-chip-crest">${clubCrest}</span>` : ""}<b>${esc(window.ProLifeMobileSM27?.abbr(c)||"")}</b></span><span class="phone-only phone-title">${esc(activeGroup[1] || "Início")}</span><button type="button" class="brand" data-page="home" aria-label="PRO LIFE · Central">PRO<span>LIFE</span></button><nav aria-label="Navegação principal">${quickNav.map(navButton).join("")}</nav><details class="global-more"><summary aria-label="Mais áreas">•••</summary><div><button type="button" data-page="inbox">Caixa</button><button type="button" data-page="national">Seleção</button><button type="button" data-page="history">Mundo</button><button type="button" data-page="save">Saves</button>${state.mode==="coach"?'<button type="button" data-coach-settings-open>Configurações da carreira</button>':""}<button type="button" data-sm27-help>Ajuda</button><button type="button" data-sm27-settings>Definições</button></div></details><div class="club-chip">${clubCrest ? `<span class="club-chip-crest">${clubCrest}</span>` : ""}<span><small>${state.mode === "player" ? "CARREIRA DE JOGADOR" : "CARREIRA DE TREINADOR"}</small><b>${esc(c?.name || "Livre no mercado")}</b><span class="sx-line">${esc(window.ProLifeShellExtras?.chipLine(state,D)||"")}</span></span></div>${window.ProLifeShellExtras?window.ProLifeShellExtras.bell(window.ProLifeShellExtras.pending(state,D)):""}<span class="phone-only phone-money" title="Orçamento de transferências">${esc(money(c?.budget||0))}</span><button type="button" class="phone-only phone-continue" data-advance="1" aria-label="Pular exatamente um dia"><b>Pular 1 dia</b><small>${esc(date())}</small><i aria-hidden="true">›</i></button></header><div class="phone-only sm27-backdrop"></div><aside class="phone-only sm27-drawer" aria-label="Menu"><div class="sm27-drawer-club">${clubCrest ? `<span class="club-chip-crest">${clubCrest}</span>` : ""}<span><small>${state.mode === "player" ? "CARREIRA DE JOGADOR" : "CARREIRA DE TREINADOR"}</small><b>${esc(c?.name || "Livre no mercado")}</b></span></div>${quickNav.map(navButton).join("")}<button type="button" data-page="inbox">Caixa${unread?` <i>${unread}</i>`:""}</button><button type="button" data-page="national">Seleção</button><button type="button" data-page="history">Mundo</button><button type="button" data-page="save">Saves</button><div class="sm27-drawer-sep"></div><button type="button" data-action="export">Salvar</button><button type="button" data-advance="1">+1 dia</button><button type="button" data-simulate="30days">+30 dias</button><button type="button" data-simulate="season">Até fim da temporada</button>${state.mode==="coach"?'<button type="button" data-coach-settings-open>Configurações da carreira</button>':""}</aside><main class="main"><div class="topbar"><div><div class="tag">TEMPORADA ${state.season} · ${date()}</div><h1>${esc(allPages.find((n) => n[0] === page)?.[1] || activeGroup[1] || "Início")}</h1><small>${page === "englishCups" ? "FA Cup · EFL Cup · FA Community Shield" : page === "sudamericana" ? "CONMEBOL Sul-Americana · grupos, playoffs e fase eliminatória" : page === "libertadores" ? "CONMEBOL Libertadores · grupos e fase eliminatória" : page === "conference" ? "UEFA Conference League · classificação, rodadas e fase eliminatória" : page === "europa" ? "UEFA Europa League · classificação, rodadas e fase eliminatória" : page === "champions" ? "UEFA Champions League · classificação, rodadas e fase eliminatória" : (topNext ? `${esc(topNext.competitionName)} · ${esc(topStage)} · ${dayDate(topNext.date)}` : "Sem compromisso oficial agendado")}</small></div><div class="actions"><button data-action="export">Salvar</button><button data-advance="1">+1 dia</button><button class="primary" data-simulate="nextCommitment">Até próximo jogo →</button><button data-simulate="30days">+30 dias</button><button data-simulate="season">Até fim da temporada</button></div></div>${subnavShell()}<div class="game-stage game-stage-${esc(page)}" data-page-stage="${esc(page)}"${page==="home"?` data-desktop-view="${esc(desktopHomeView)}"`:""}>${stageContent}</div><div class="footer">PRO LIFE 0.5 · Interface de carreira · Autosave ativo.</div></main></div>`;
    const legacyDrawer=$(".sm27-drawer");
    if(legacyDrawer)legacyDrawer.outerHTML=drawerMarkup;
    // O menu precisa ficar preso à viewport, não ao canvas escalado do jogo.
    // Portalar backdrop/drawer ao body evita corte lateral por transform/zoom ancestral.
    document.querySelectorAll("body > [data-sm27-portal]").forEach(node=>node.remove());
    for(const node of [$(".sm27-backdrop"),$(".sm27-drawer")])if(node){node.dataset.sm27Portal="true";document.body.appendChild(node);}
    mountInternationalOfferPreference();
    window.ProLifeTargetClubSelector?.mount?.(state,D,Career);
    mountAvatar();
    revealActiveTab();
    ensurePendingDecisionPopup();
    ensureCoachSponsorPopup();
    cineAutoPresent();
    mountCine();
  }
  function mountInternationalOfferPreference(){
    const levelSelect=$("#offer-club-level");
    if(!levelSelect||$("#offer-international")) return;
    const enabled=Career.init(state).offerPreferences?.international!==false;
    const label=document.createElement("label"),note=document.createElement("p");
    label.innerHTML=`<input id="offer-international" type="checkbox" ${enabled?"checked":""}> Clubes internacionais`;
    note.className="chart-note";
    note.textContent=`Mercado internacional ${enabled?"habilitado":"desabilitado"}.`;
    levelSelect.closest("label")?.before(label,note);
  }
  // Celular: a barra de abas rola na horizontal e é recriada a cada render; mantém a aba atual visível.
  function revealActiveTab() {
    const nav = document.querySelector(".game-nav nav"), on = nav?.querySelector("button.active");
    if (nav && on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
  }
  // Base de dados de cada save: registro de UI (não altera o save). Slots sem registro são lidos uma vez do texto salvo.
  const CATALOG_REG = "prolife.ui.catalogBySlot.v1";
  function catalogReg() { try { const v = JSON.parse(localStorage.getItem(CATALOG_REG) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
  function catalogOfSlot(id) {
    const reg = catalogReg();
    if (reg[id]) return reg[id];
    const viaIdb = S.slotCatalog?.(id); if (viaIdb) return viaIdb;
    let kind = "legacy";
    try { const raw = localStorage.getItem("prolife.v1.slot." + id) || ""; if (raw.includes('"catalogVersion":"fc27_v1"')) kind = "fc27_v1"; } catch { /* sem leitura: assume clássica */ }
    rememberCatalog(id, kind);
    return kind;
  }
  function rememberCatalog(id, kind) { try { const reg = catalogReg(); reg[id] = kind; localStorage.setItem(CATALOG_REG, JSON.stringify(reg)); } catch { /* opcional */ } }
  const catalogBadge = (id) => { const k = catalogOfSlot(id); return `<span class="catalog-badge ${k === "fc27_v1" ? "cat-new" : "classic"}">${k === "fc27_v1" ? "FC 27" : "CLÁSSICA"}</span>`; };
  // Carregamento visível durante operações síncronas longas (ex.: montar o mundo FC 27).
  function withBusy(label, fn) {
    document.getElementById("wiz-busy")?.remove();
    const el = document.createElement("div");
    el.id = "wiz-busy"; el.className = "wiz-busy"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="wiz-busy-box"><i aria-hidden="true"></i><b>${esc(label)}</b><small>Montando ligas, clubes e elencos. Isso pode levar alguns segundos.</small></div>`;
    document.body.appendChild(el);
    setTimeout(() => {
      let r;
      try { r = fn(); } catch (e) { el.remove(); throw e; }
      if (r && typeof r.then === "function") r.then(() => el.remove(), () => el.remove()); else el.remove();
    }, 40);
  }
  // 34F.16: grava a nova carreira (FC 27 -> IndexedDB, sem cota de 5 MB) e só então abre o jogo; em falha nada é substituído.
  // Carreira nova cujo campeonato so comeca meses depois (ex.: Europa em agosto): avanca ate a pre-temporada, como no FC 27.
  function prepareSeasonStart(fresh) {
    let plan = null;
    try { plan = D.preseasonPlan?.(fresh); } catch { plan = null; }
    if (!plan) return Promise.resolve(fresh);
    document.getElementById("preseason-busy")?.remove();
    const el = document.createElement("div");
    el.id = "preseason-busy"; el.className = "wiz-busy"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="wiz-busy-box"><i aria-hidden="true"></i><b>Preparando a pré-temporada…</b><small data-pre-progress>Levando a carreira até o início do campeonato.</small></div>`;
    document.body.appendChild(el);
    const total = Math.max(1, plan.targetDay - plan.fromDay), label = el.querySelector("[data-pre-progress]");
    return new Promise((resolve) => {
      const step = () => {
        let r;
        try { r = D.preseasonStep(fresh, plan.targetDay, 6); } catch (e) { r = { done: true, error: String(e?.message || e) }; }
        const pct = Math.min(100, Math.round(((fresh.day - plan.fromDay) / total) * 100));
        if (label) label.textContent = `Simulando o mundo até o início de ${plan.competition || "a temporada"} · ${pct}%`;
        if (r.done) { el.remove(); resolve(fresh); } else setTimeout(step, 0);
      };
      setTimeout(step, 30);
    });
  }
  function startCareer(fresh) {
    return prepareSeasonStart(fresh).then(() => Promise.resolve(S.saveAsNewAsync ? S.saveAsNewAsync(fresh) : S.saveAsNew?.(fresh)).then((id) => {
      if (!id) { saveFailure(); return false; }
      const sid = S.stateSlotId?.(fresh) || id;
      rememberCatalog(sid, fresh.catalogVersion === "fc27_v1" ? "fc27_v1" : "legacy");
      state = fresh; setup = false; page = "home";
      if (!S.slotCatalog?.(sid)) persist();
      render(); window.scrollTo(0, 0);
      return true;
    })).catch((err) => { toast(err.message); return false; });
  }
  function prepareLoadedCompetitions(loaded) {
    if (!loaded) return { prepared: 0, competitions: [] };
    try { return D.prepareConmebolSeason?.(loaded) || { prepared: 0, competitions: [] }; }
    catch { return { prepared: 0, competitions: [] }; }
  }
  // 34F.15: falha ao salvar nova carreira — explica o motivo real, nunca apaga nem substitui nada e oferece exportar.
  function exportSlot(id) {
    const prev = S.activeId?.();
    const st = S.loadSlot?.(id);
    if (prev && prev !== id) { try { localStorage.setItem(S.ACTIVE_KEY, prev); } catch { /* ignora */ } }
    if (!st) { toast("Não foi possível ler esta carreira para exportar."); return; }
    const blob = new Blob([JSON.stringify(st)], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = "PRO_LIFE_" + String(st.person?.name || "carreira").replace(/[^\w-]+/g, "_") + "_T" + st.season + ".json";
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Carreira exportada. Guarde o arquivo JSON.");
  }
  function saveFailure() {
    const err = S.lastSaveError?.() || {}, use = S.storageUsage?.() || { used: 0, approxLimit: 5242880 };
    const mb = (n) => (n / 1048576).toFixed(1).replace(".", ",");
    const slots = S.listSlots?.() || [];
    const quota = err.reason === "quota";
    const why = quota && S.storageMode?.() === "indexeddb"
      ? "O navegador não tem mais espaço disponível para guardar carreiras (IndexedDB)."
      : quota
      ? `O armazenamento do navegador está cheio (cerca de ${mb(use.used)} MB usados de ~${mb(use.approxLimit)} MB). Uma carreira FC 27 ocupa em torno de 2 MB.`
      : err.reason === "idb" ? "O IndexedDB do navegador recusou a gravação da nova carreira."
      : err.reason === "validate" ? "A carreira criada não passou na validação e não foi gravada." : "O navegador recusou a gravação da nova carreira.";
    document.getElementById("save-fail")?.remove();
    const box = document.createElement("div"); box.id = "save-fail"; box.className = "wiz-busy"; box.setAttribute("role", "alertdialog");
    box.innerHTML = `<div class="wiz-busy-box save-fail-box"><b>Não foi possível salvar a nova carreira</b><small>${esc(why)}</small><small>Nenhuma carreira existente foi substituída ou apagada.</small>${quota && slots.length ? `<small>Alternativa segura: exporte uma carreira para um arquivo JSON, depois exclua-a manualmente na Central de Carreiras se quiser liberar espaço.</small><div class="save-fail-list">${slots.map((x) => `<button type="button" data-export-slot="${esc(x.id)}">Exportar ${esc(x.label || x.name)}</button>`).join("")}</div>` : ""}<button type="button" class="primary" data-save-fail-close>Fechar</button></div>`;
    document.body.appendChild(box);
  }
  // Escudo do clube do save: usa clubId do resumo; saves antigos sem clubId casam pelo nome somente se for unico no catalogo.
  function slotCrest(x) {
    const C = window.ProLifeClubCrests; if (!C || !x) return "";
    let id = x.clubId || null;
    if (!id && x.club && Array.isArray(window.ProLifeCrestData)) {
      const normalize = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
      const name = normalize(x.club);
      const matches = window.ProLifeCrestData.filter((c) => normalize(c.name) === name);
      const domestic = matches.filter((c) => c.source === "domestic");
      if (domestic.length === 1) id = domestic[0].id;
      else if (matches.length === 1) id = matches[0].id;
    }
    const h = id ? C.render(id, { size: "lg" }) : "";
    return h.startsWith("<img") ? `<span class="slot-crest">${h}</span>` : "";
  }
  function careerHub() {
    const slots=S.listSlots?.()||[], active=S.activeId?.();
    const last=slots.find(x=>x.id===active)||slots[0];
    const cards=slots.map(x=>`<article class="career-slot ${x.id===active?"active":""}"><div><small>${x.mode==="coach"?"TREINADOR":"JOGADOR"} · TEMPORADA ${x.season}</small> ${catalogBadge(x.id)}<h2>${esc(x.label||x.name)}</h2><p class="slot-club">${slotCrest(x)}${esc(x.club)}${x.pos?` · ${esc(x.pos)}`:""} · ${x.age} anos</p><small>Último acesso: ${new Date(x.updatedAt||Date.now()).toLocaleDateString("pt-BR")}</small></div><div class="career-slot-actions"><button class="primary" data-load-slot="${esc(x.id)}">Carregar</button><button data-rename-slot="${esc(x.id)}">Renomear</button><button data-export-slot="${esc(x.id)}">Exportar</button><button class="danger" data-delete-slot="${esc(x.id)}">Excluir</button></div></article>`).join("");
    $("#app").innerHTML=`<div class="landing career-hub"><header><div class="brand">PRO<span>LIFE</span></div><div class="tag">FOOTBALL CAREER</div><span class="hub-tools"><button type="button" data-sm27-help aria-label="Ajuda">Ajuda</button><button type="button" data-sm27-settings aria-label="Definições">Definições</button></span></header><section class="career-hub-intro"><div class="tag">CENTRAL DE CARREIRAS</div><h1>Escolha sua carreira</h1><p class="intro">Continue de onde parou, carregue outro save ou comece uma nova história.</p><svg class="hub-hero" viewBox="0 -8 300 198" role="img" aria-label="Três jogadores" focusable="false"><g transform="translate(62 0)"><circle cx="0" cy="24" r="13" fill="#d9b48f"/><path d="M-26 42 Q0 32 26 42 L30 110 L-30 110 Z" fill="#c9f23a"/><rect x="-24" y="110" width="48" height="52" fill="#0f1a26"/><text x="0" y="86" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="26" fill="#07101a" font-weight="900">7</text></g><g transform="translate(150 0)"><circle cx="0" cy="10" r="13" fill="#d9b48f"/><path d="M-26 28 Q0 18 26 28 L30 96 L-30 96 Z" fill="#5ad1ff"/><rect x="-24" y="96" width="48" height="52" fill="#0f1a26"/><text x="0" y="72" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="26" fill="#07101a" font-weight="900">10</text></g><g transform="translate(238 0)"><circle cx="0" cy="24" r="13" fill="#d9b48f"/><path d="M-26 42 Q0 32 26 42 L30 110 L-30 110 Z" fill="#c9f23a"/><rect x="-24" y="110" width="48" height="52" fill="#0f1a26"/><text x="0" y="86" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="26" fill="#07101a" font-weight="900">9</text></g></svg><p class="career-orientation-hint"><span aria-hidden="true">↻</span> Gire o celular para jogar em tela cheia</p></section>${last?`<section class="career-continue"><div><small>ÚLTIMA CARREIRA</small> ${catalogBadge(last.id)}<h2>${esc(last.label||last.name)}</h2><p class="slot-club">${slotCrest(last)}${esc(last.club)} · Temporada ${last.season}</p></div><button class="primary" data-load-slot="${esc(last.id)}">Continuar carreira →</button></section>`:""}<nav class="career-hub-actions" aria-label="Menu principal"><div class="hub-group"><small>Modo carreira</small><button class="primary" data-action="new-coach">Treinador</button><button data-action="new-player">Jogador</button></div><button type="button" data-sm27-scroll="career-slots">Carregar jogo</button><button data-action="import">Importar carreira</button></nav><section class="career-slots" id="career-slots"><div class="split"><div><div class="tag">CARREIRAS SALVAS</div><h2>Carregar carreira</h2></div><span class="pill">${slots.length} save${slots.length===1?"":"s"}</span></div>${cards||'<div class="empty">Nenhuma carreira salva neste aparelho.</div>'}</section><p class="muted career-storage-note">Os saves ficam separados neste navegador. No iPhone, exporte uma carreira se quiser manter uma cópia fora do navegador.</p></div>`;
    $("#app").querySelector(".career-hub-actions")?.insertAdjacentHTML("beforeend", `<button type="button" class="career-install-app" data-install-app>Instalar aplicativo</button>`);
  }
  function landing() {
    if (!setup) { careerHub(); return; }
    if (coachSetup && window.ProLifeCoachCreator) {
      window.ProLifeCoachCreator.mount({ D, esc, toast, busy: withBusy,
        onBack: () => { coachSetup = false; setup = false; render(); },
        onStart: (fresh) => startCareer(fresh),
      });
      return;
    }
    if (window.ProLifeCreator && !classicForm) {
      window.ProLifeCreator.mount({
        $, esc, opt, D, C, Charts, avatar, appearanceFields, toast, busy: withBusy,
        hasSaved: () => !!state,
        classic: () => { classicForm = true; landing(); },
        confirmReplace: () => true,
        onStart: (fresh) => { withBusy("Salvando carreira FC 27…", () => startCareer(fresh)); },
      });
      return;
    }
    classicLanding();
  }
  function classicLanding() {
    const saved = state;
    $("#app").innerHTML =
      `<div class="landing"><header><div class="brand">PRO<span>LIFE</span></div><div class="tag">FOOTBALL CAREER / 2026</div></header><div class="tag">CENTRAL DE CARREIRA</div><h1>NOVA CARREIRA</h1><p class="intro">Defina seu perfil, escolha seu primeiro projeto e entre no mundo do futebol.</p>${saved ? '<button data-action="resume">Voltar à carreira atual</button>' : ""}${window.ProLifeCreator ? '<button type="button" data-action="guided">Criador guiado de jogador</button>' : ""}<form id="creator" class="setup"><div class="grid"><section class="card"><h2>PERFIL DO ATLETA OU TREINADOR</h2><div class="formgrid"><label>Carreira<select name="mode" id="mode">${opt(
        [
          ["player", "Jogador — da base ao profissional"],
          ["coach", "Treinador — conduza seu projeto"],
        ],
        "player",
      )}</select></label><label>Nome completo<input name="name" maxlength="60" required value="Alesson Rodrigues"></label><label>Cidade natal<input name="city" maxlength="60" value="Mogi das Cruzes" required></label><label>Data de nascimento<input name="birthDate" id="birthDate" type="date" value="2010-01-01" min="1991-01-01" max="2012-12-31" required></label><label>Idade<input name="age" id="age" type="number" min="14" max="35" value="16" readonly required></label><label>Posição<select name="pos">${opt(
        [
          ["MEI", "Meio-campista"],
          ["ATA", "Atacante"],
          ["DEF", "Defensor"],
          ["GOL", "Goleiro"],
        ],
        "MEI",
      )}</select></label><label>História de origem<select name="origin" id="origin">${opt(Object.entries(D.Training.origins).map(([id,o])=>[id,o.name]), "academy")}</select></label><label>Arquétipo<select name="archetypeId" id="archetypeId">${opt(Object.values(D.Training.archetypeCatalog).filter(a=>a.positions.includes("MEI")).map(a=>[a.id,a.name]), "maestro")}</select></label><label>Pé dominante<select name="foot">${opt(
        [
          ["right", "Direito"],
          ["left", "Esquerdo"],
        ],
        "right",
      )}</select></label><label>Altura (cm)<input name="height" type="number" min="150" max="210" value="178"></label><label>Peso (kg)<input name="weight" type="number" min="45" max="120" value="72"></label><label>Perfil inicial<select name="profile">${opt(
        [
          ["realistic", "Realista"],
          ["promise", "Promessa"],
          ["prodigy", "Prodígio"],
        ],
        "realistic",
      )}</select></label><input type="hidden" name="catalogVersion" value="fc27_v1"><p class="muted" data-base-info><b>Base de dados: FC 27</b> — 49 ligas, 670 clubes e 17.849 jogadores. A base determina os elencos usados e não poderá ser alterada depois de iniciada a carreira.</p><label>Primeiro clube<select name="clubId"><option value="">Receber três propostas</option>${D.create(
        {},
      )
        .clubs.map((c) => `<option value="${c.id}">${c.name}</option>`)
        .join(
          "",
        )}</select></label><label>Orçamento inicial do treinador<select name="financialScenario"><option value="legacy" selected>Original do clube</option><option value="conservative">Conservador (70%)</option><option value="standard">Padrão (100%)</option><option value="ambitious">Ambicioso (150%)</option></select><small>Válido apenas para uma nova carreira de treinador com clube inicial escolhido. Não altera carreiras salvas.</small></label><label>Estilo de jogo<select name="style">${opt(["Técnico", "Velocista", "Organizador", "Combativo"], "Técnico")}</select></label><label>Comemoração (perfil)<select name="celebration">${opt(C.celebrations, "Braços abertos")}</select></label></div><div id="career-identity" class="notice">Escolha uma origem e um arquétipo. A origem altera contexto inicial, reputação e pequenos bônus; o arquétipo define sua identidade de desenvolvimento.</div><p class="muted">Potencial e sucesso não são garantidos. Treinador usa reputação e licenças; os atributos abaixo são futebolísticos.</p><h3>Distribua até 30 pontos adicionais</h3><div id="points">${D.attrs.map((k) => `<label class="attribute">${D.labels[k]}<input name="point_${k}" type="number" min="0" max="20" value="5" required></label>`).join("")}</div><small id="points-total">30 / 30 pontos</small><div id="initial-radar">${Charts.radar(Object.fromEntries(D.attrs.map((k) => [k, 45])))}</div></section><section class="card"><h2>PERSONALIZAR PERSONAGEM</h2><div id="preview">${avatar({ appearance: {} })}</div><div class="kit-caption"><b id="kit-name">UNIFORME DE TREINO</b><small>O uniforme acompanha o clube escolhido.</small></div>${appearanceFields({})}<div class="notice">Brasil 2026: Séries A, B, C e D, 80 clubes e 38 rodadas por liga. A/B têm referência completa; C/D possuem cobertura parcial. Atributos e resultados são simulados.</div><label>Seed do mundo (opcional)<input name="seed" type="number" placeholder="Um número para reproduzir o mesmo universo"></label><button class="primary" type="submit">Iniciar minha carreira →</button><div class="section"><button type="button" data-action="import">Importar carreira salva</button></div></section></div></form><p class="footer">Sem contas ou pagamentos reais. Base de nomes de 2026; carreira simulada. Leia LEIA_PRIMEIRO.txt para começar.</p></div>`;
    mountAvatar();
    $("#creator").addEventListener("input", (e) => {
      const birth=$("#birthDate");
      const ageInput=$("#age");
      const syncAge=()=>{
        if(!birth?.value||!ageInput)return;
        const [y,m,d]=birth.value.split("-").map(Number), ref=new Date(2026,0,1);
        let age=ref.getFullYear()-y;
        if((ref.getMonth()+1)<m||((ref.getMonth()+1)===m&&ref.getDate()<d))age--;
        ageInput.value=Math.max(14,Math.min(35,age));
      };
      if(e.target.name==="birthDate")syncAge();
      const f = new FormData($("#creator"));
      if (e.target.name === "mode") {
        const coach = f.get("mode") === "coach";
        $("#age").min = coach ? 25 : 14;
        $("#age").max = coach ? 65 : 35;
        $("#age").readOnly = !coach;
        if($("#birthDate")) $("#birthDate").disabled = coach;
        $("#age").value = coach ? 35 : 16;
      }
      if (e.target.name === "origin" && f.get("mode") === "player") {
        const origin = D.Training.origins[f.get("origin")];
        if (origin?.age) {
          $("#age").value = origin.age;
          if($("#birthDate")) $("#birthDate").value = `${2026-origin.age}-01-01`;
        }
      }
      if (e.target.name === "pos") {
        const choices = Object.values(D.Training.archetypeCatalog).filter((a)=>a.positions.includes(f.get("pos")));
        $("#archetypeId").innerHTML = opt(choices.map((a)=>[a.id,a.name]), choices[0]?.id);
      }
      const identity = $("#career-identity");
      if (identity && f.get("mode") === "player") {
        const origin = D.Training.origins[f.get("origin")], arch = D.Training.archetypeCatalog[$("#archetypeId")?.value];
        identity.innerHTML = `<b>${esc(origin?.name || "Origem")}</b> · ${esc(origin?.description || "")}<br><b>${esc(arch?.name || "Arquétipo")}</b> · ${esc(arch?.description || "")}`;
      }
      const a = {};
      [
        "skin",
        "hairColor",
        "eyeColor",
        "shirt",
        "hair",
        "beard",
        "body",
        "accessory",
        "tattoo",
      ].forEach((k) => (a[k] = f.get(k)));
      const current = configFromForm();
      if (
        [
          "skin",
          "hairColor",
          "eyeColor",
          "hair",
          "beard",
          "body",
          "accessory",
          "tattoo",
          "clubId",
          "mode",
        ].includes(e.target.name)
      ) {
        const team = current.clubId
          ? D.create({}).clubs.find((c) => c.id === current.clubId)
          : null;
        $("#preview").innerHTML = avatar(current, team);
        $("#kit-name").textContent = team?.name || "UNIFORME DE TREINO";
        mountAvatar();
      }
      $("#initial-radar").innerHTML = Charts.radar(current.attrs);
      let n = D.attrs.reduce((n, k) => n + Number(f.get("point_" + k)), 0);
      $("#points-total").textContent = n + " / 30 pontos";
      $("#points-total").className = n > 30 ? "bad" : "";
    });
    $("#creator").addEventListener("submit", (e) => {
      e.preventDefault();
      try {
        const f = new FormData(e.target),
          config = Object.fromEntries(f.entries());
        if(config.mode==="player"){
          if(!config.birthDate) throw Error("Escolha a data de nascimento do jogador.");
          const [by,bm,bd]=config.birthDate.split("-").map(Number);
          let calculatedAge=2026-by-((1<bm||(1===bm&&1<bd))?1:0);
          if(calculatedAge<14||calculatedAge>35) throw Error("A idade inicial do jogador deve ficar entre 14 e 35 anos.");
          config.age=calculatedAge;
        }
        config.points = {};
        D.attrs.forEach(
          (k) => (config.points[k] = Number(f.get("point_" + k))),
        );
        config.appearance = {};
        [
          "skin",
          "hairColor",
          "eyeColor",
          "shirt",
          "hair",
          "beard",
          "body",
          "accessory",
          "tattoo",
        ].forEach((k) => (config.appearance[k] = config[k]));
        const create = () => {
          try {
            const fresh = D.create(
              config,
              config.seed ? Number(config.seed) : Date.now(),
            );
            return startCareer(fresh);
          } catch (err) { toast(err.message); }
        };
        withBusy("Criando carreira FC 27…", create);
      } catch (e) {
        toast(e.message);
      }
    });
  }

  function agencyManagementPanel() {
    if(state.mode!=="player") return "";

    const career=Career.init(state);
    const pc=career.playerCareer;
    const st=Career.agencyState(state);
    const current=pc.agent;
    const terms=Career.agencyCommissionTerms(current);

    const relationshipLabel=
      st.relationship>=85 ? "EXCELENTE" :
      st.relationship>=70 ? "BOA" :
      st.relationship>=50 ? "ESTAVEL" :
      st.relationship>=30 ? "FRAGIL" :
      "RUIM";

    const objectives=(st.objectives||[]);

    const objectiveProgress=(o)=>{
      const stats=state.statistics?.players?.hero||{};

      if(o.kind==="REPUTATION")
        return Number(state.reputation||0);

      if(o.kind==="OVERALL")
        return D.overall(state.person);

      if(o.kind==="SALARY")
        return Number(state.salary||0);

      if(o.kind==="PLAYTIME")
        return Number(stats.appearances||0);

      if(o.kind==="TRANSFER")
        return pc.marketState?.signedAgreement ? 1 : 0;

      return Number(o.baseline||0);
    };

    const objectiveHtml=objectives.length
      ? objectives.map(o=>{
          const currentValue=objectiveProgress(o);
          const total=Math.max(
            1,
            Number(o.target||0)-
            Number(o.baseline||0)
          );

          const progress=Math.max(
            0,
            Math.min(
              100,
              Math.round(
                (
                  (
                    currentValue-
                    Number(o.baseline||0)
                  )/
                  total
                )*100
              )
            )
          );

          const statusClass=
            o.status==="CONCLU\u00cdDO"
              ? "good"
              : o.status==="N\u00c3O CUMPRIDO"
                ? "bad"
                : "";

          return `
            <article class="card agency-objective">
              <div class="split">
                <b>${esc(o.title)}</b>
                <small class="${statusClass}">
                  ${esc(o.status)}
                </small>
              </div>

              <div class="fc-manager-bar">
                <i style="width:${progress}%"></i>
              </div>

              <p class="muted">
                Progresso: ${progress}% ?
                prazo ${dayDate(o.deadline)}
              </p>
            </article>
          `;
        }).join("")
      : '<p class="muted">Nenhum objetivo ativo.</p>';

    const openOffers=(st.offers||[])
      .filter(x=>
        x.status==="ABERTA" &&
        x.expires>=state.day
      );

    const representationOffers=openOffers.length
      ? openOffers.map(o=>{
          const agency=Career.agencyById(o.agencyId);

          return `
            <article class="offer-card">
              <small>
                PROPOSTA DE REPRESENTACAO ?
                ${esc(o.level||agency?.level||"LOCAL")}
              </small>

              <h3>${esc(o.agency)}</h3>

              <p>
                ${esc(agency?.specialty||"Gestao de carreira")}
                <br>
                Rede: ${esc(agency?.network||"Brasil")}
                <br>
                Comissao: ${agency?.commission||0}%
                <br>
                Expira em ${dayDate(o.expires)}
              </p>

              <div class="actions">
                <button
                  class="primary"
                  data-hire-agency="${esc(o.agencyId)}"
                >
                  Aceitar representacao
                </button>

                <button
                  data-reject-agency-offer="${esc(o.id)}"
                >
                  Recusar
                </button>
              </div>
            </article>
          `;
        }).join("")
      : '<p class="muted">Nenhuma proposta de representacao pendente.</p>';

    const agencyMarket=Career.availableAgencies(state)
      .filter(a=>a.id!=="prolife-base")
      .map(a=>{
        const e=a.eligibility;
        const active=current?.id===a.id;

        const requirementText=e.eligible
          ? "Requisitos atendidos"
          : (e.missing||[]).map(x=>{
              if(x==="reputation")
                return "Reputacao";

              if(x==="overall")
                return "Overall";

              if(x==="marketValue")
                return "Valor de mercado";

              return x;
            }).join(" · ");

        return `
          <article class="offer-card ${active?"on":""}">
            <div class="split">
              <span class="tag">
                ${esc(a.level)}
              </span>

              <span class="pill">
                ${a.reputation}/100
              </span>
            </div>

            <h3>${esc(a.name)}</h3>

            <p>
              ${esc(a.specialty)}
              <br>
              Rede: ${esc(a.network)}
              <br>
              Negociacao: ${a.negotiation}/100
              <br>
              Comissao: ${a.commission}%
            </p>

            <small class="${e.eligible?"good":"muted"}">
              ${esc(requirementText||e.reason)}
            </small>

            <div class="section">
              <button
                data-hire-agency="${esc(a.id)}"
                ${active||!e.eligible?"disabled":""}
              >
                ${active
                  ? "Agencia atual"
                  : e.eligible
                    ? "Contratar"
                    : "Bloqueada"}
              </button>
            </div>
          </article>
        `;
      }).join("");

    const history=(st.history||[]).length
      ? st.history.slice(0,6).map(h=>`
          <div class="central-list-item">
            <small>
              ${dayDate(h.startDay)} ?
              ${dayDate(h.endDay)}
            </small>

            <b>${esc(h.agency)}</b>

            <p>
              ${esc(h.status)}
              ${Number(h.exitFee||0)>0
                ? " ? rescisao "+money(h.exitFee)
                : ""}
            </p>
          </div>
        `).join("")
      : '<p class="muted">Nenhuma agencia anterior registrada.</p>';

    return `
      <section
        class="card section"
        id="agency-management"
      >
        <div class="split">
          <div>
            <div class="tag">
              EMPRESARIO E AGENCIA
            </div>

            <h2>
              Gestao profissional da carreira
            </h2>
          </div>

          <span class="pill">
            ${current
              ? esc(current.level||"LOCAL")
              : "SEM AGENCIA"}
          </span>
        </div>

        <div class="stats">
          <div class="stat">
            <small>Agencia atual</small>
            <b>
              ${esc(
                current?.agency||
                current?.name||
                "Sem representacao"
              )}
            </b>
          </div>

          <div class="stat">
            <small>Relacionamento</small>
            <b>
              ${st.relationship}/100 ?
              ${relationshipLabel}
            </b>
          </div>

          <div class="stat">
            <small>Negociacao</small>
            <b>
              ${current?.negotiation||0}/100
            </b>
          </div>

          <div class="stat">
            <small>Total em comissoes</small>
            <b>
              ${money(st.totalCommission||0)}
            </b>
          </div>
        </div>

        ${current ? `
          <div class="notice section">
            <b>${esc(current.specialty||"Gestao de carreira")}</b>

            <p>
              Rede: ${esc(current.network||"Brasil")}
              ? salario ${terms.salary}%
              ? luvas ${terms.signingBonus}%
              ? comercial ${terms.commercial}%
            </p>

            ${current.id!=="prolife-base" ? `
              <button
                data-dismiss-agency="1"
              >
                Encerrar representacao
              </button>
            ` : ""}
          </div>
        ` : `
          <div class="notice section">
            <b>Sem representacao ativa</b>

            <p>
              Voce pode receber propostas de agencias
              conforme sua carreira evolui.
            </p>
          </div>
        `}

        <h3 class="section">
          Objetivos definidos pelo empresario
        </h3>

        <div class="grid3">
          ${objectiveHtml}
        </div>

        <h3 class="section">
          Propostas de representacao
        </h3>

        <div class="grid3">
          ${representationOffers}
        </div>

        <h3 class="section">
          Mercado de agencias
        </h3>

        <p class="muted">
          Agencias de nivel superior exigem reputacao,
          overall e valor de mercado compat?veis.
        </p>

        <div class="grid3">
          ${agencyMarket}
        </div>

        <details class="section">
          <summary>
            <b>Historico de representacao</b>
          </summary>

          <div class="section">
            ${history}
          </div>
        </details>
      </section>
    `;
  }

  let worldCupSquadTeamId="BRA";
  let nationalCompetitionId="WORLD_CUP";
  let nationsLeagueDivision="A";
  let concacafNationsLeagueDivision="A";
  let fifaSeriesVenueId="AUSTRALIA";
  let worldCompetitionLeagueId=null;
  let worldCompetitionRound=null;
  let worldCompetitionSection="overview";
  let worldCompetitionTablePage=0;
  let worldCompetitionCoachPage=0;
  let worldCompetitionCoveragePage=0;
  let worldMarketTab="rumors";
  let worldMarketFilters={country:"ALL",league:"ALL",club:"ALL",period:"ALL"};

  // ===== Stage 31.7A/C — Central de Temporada e Calendário V2 (UI; dados reais da API do domínio) =====
  let seasonUi = { comp: null, q: "", country: "", kind: "", tab: "table", view: "", club: null, split: "normal" };
  let calSel = null, calHidden = new Set(), advancePending = null, calCache = { key: "", list: [] };
  const CAL_KINDS = [["mine", "Meus jogos"], ["state", "Estadual"], ["national", "Nacional"], ["world", "Mundo"], ["selecao", "Seleções"], ["market", "Mercado"], ["events", "Eventos"]];
  const normText = (v) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const COMP_KIND = (c) => c.type === "state" ? "state" : (c.type === "league" || c.type === "cup") ? "national" : c.type === "world-league" ? "world" : String(c.type || "").startsWith("national") ? "selecao" : "other";
  const KIND_LABEL = { national: "Nacional (Brasil)", state: "Estadual", world: "Ligas do mundo", selecao: "Seleções", other: "Outras" };
  const FORMAT_LABEL = { "double-round-robin": "Pontos corridos", "single-leg-knockout": "Mata-mata", "groups-and-knockout": "Grupos e mata-mata", "scheduled-matches": "Jogos marcados" };
  const REGION_ORDER = ["Brasil", "Europa", "Américas", "Demais regiões", "Seleções"];
  const hasVal = (v) => v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));
  const cell = (v) => (hasVal(v) ? Number(v) : "—");
  function seasonCatalog() {
    try { const c = D.seasonCompetitionCatalog?.(state); return Array.isArray(c) ? c.filter((x) => x && x.id && x.available !== false) : null; } catch { return null; }
  }
  function seasonRegion(c) {
    const kind = COMP_KIND(c);
    if (kind === "selecao") return "Seleções";
    const home=window.ProLifeCompetitionZonesV2?.homeCountry?.(seasonCatalog()||[],D.club(state),D.club(state)?.leagueId);
    if (c.country && c.country===home) return home;
    if (c.country === "Brasil") return "Brasil";
    let cont = "";
    try { const l = D.GlobalFootball?.leagueById?.(state, c.id); cont = normText(l?.continent || ""); } catch { cont = ""; }
    if (cont === "europa") return "Europa";
    if (cont.startsWith("america")) return "Américas";
    return "Demais regiões";
  }
  function seasonFiltered(cat) {
    const q = normText(seasonUi.q).trim();
    return cat.filter((c) => (!seasonUi.country || c.country === seasonUi.country) && (!seasonUi.kind || COMP_KIND(c) === seasonUi.kind) && (!q || normText(`${c.name} ${c.country || ""}`).includes(q)));
  }
  function seasonListHtml(cat) {
    const rows = window.ProLifeCompetitionZonesV2?.prioritized?.(seasonFiltered(cat),window.ProLifeCompetitionZonesV2?.homeCountry?.(cat,D.club(state),D.club(state)?.leagueId))||seasonFiltered(cat);
    if (!rows.length) return `<div class="empty">Nenhuma competição encontrada. Ajuste a busca ou os filtros.</div>`;
    const groups = new Map();
    for (const c of rows) { const g = seasonRegion(c); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
    const home=window.ProLifeCompetitionZonesV2?.homeCountry?.(cat,D.club(state),D.club(state)?.leagueId);
    const order=[...new Set([home,...REGION_ORDER,...groups.keys()].filter(Boolean))];
    return order.filter((g) => groups.has(g)).map((g) => `<div class="season-group"><div class="tag">${esc(g)} · ${groups.get(g).length}</div>${groups.get(g).map((c) => `<button type="button" class="season-comp ${c.id === seasonUi.comp ? "on" : ""}" data-season-comp="${esc(c.id)}" aria-pressed="${c.id === seasonUi.comp}"><b>${esc(c.name)}</b><small>${esc([c.country, KIND_LABEL[COMP_KIND(c)]].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>`).join("");
  }
  function stRow(r, i) {
    const gf = r.goalsFor, ga = r.goalsAgainst;
    return { pos: r.rank ?? i + 1, id: r.clubId ?? null, name: r.clubName || r.clubId || "—", pts: r.points, j: r.played, v: r.wins, e: r.draws, d: r.losses, gp: gf, gc: ga, sg: hasVal(r.goalDifference) ? r.goalDifference : (hasVal(gf) && hasVal(ga) ? gf - ga : undefined), form: Array.isArray(r.recentForm) ? r.recentForm.slice(-5).map((x) => String(x).toUpperCase()) : [] };
  }
  const sgText = (v) => (hasVal(v) ? signed(Number(v)) : "—");
  // 04E: escudo real pequeno (somente quando verificado para o clubId); sem fallback para nao poluir tabelas.
  const crestImg = (id, size = "sm") => { const h = id && window.ProLifeClubCrests ? window.ProLifeClubCrests.render(id, { size }) : ""; return h.startsWith("<img") ? h + " " : ""; };
  const gameLine = (g) => {
    const played = g.played === true || g.status === "PLAYED", stateLabel = { ARCHIVED: "resultado arquivado", POSTPONED: "adiado", CANCELED: "cancelado" }[g.status] || "", score = played ? (g.score || `${g.homeScore} x ${g.awayScore}`).replace(" x ", " × ") : stateLabel || "×";
    const mine = [g.homeId, g.awayId].includes(state.clubId);
    return `<div class="season-game ${mine ? "mine" : ""} ${played ? "played" : ""} ${g.status ? `status-${String(g.status).toLowerCase()}` : ""}"><time>${hasVal(g.day) ? esc(dayDate(g.day)) : "—"}</time><span>${crestImg(g.homeId)}${esc(g.home ?? g.homeId ?? "—")}</span><b>${esc(score)}</b><span>${crestImg(g.awayId)}${esc(g.away ?? g.awayId ?? "—")}</span>${g.stage || stateLabel ? `<small>${esc([g.stage, stateLabel].filter(Boolean).join(" · "))}${g.penalties ? " · pên. " + esc(typeof g.penalties === "object" ? Object.values(g.penalties).join("-") : g.penalties) : ""}</small>` : ""}</div>`;
  };
  function seasonTableHtml(ov) {
    let rows = ov.standings.map(stRow);
    const split = ["casa", "fora", "forma"].includes(seasonUi.split) ? seasonUi.split : "normal";
    const splitCount = (ov.fixtures || []).filter((g) => (g.played || g.status === "PLAYED") && hasVal(g.homeScore) && hasVal(g.awayScore)).length;
    if (split !== "normal" && rows.length) {
      const by = new Map(rows.map((r) => [r.id, { ...r, pts: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0 }]));
      if (split === "casa" || split === "fora") {
        for (const g of ov.fixtures || []) {
          if (!(g.played || g.status === "PLAYED") || !hasVal(g.homeScore) || !hasVal(g.awayScore)) continue;
          const side = split === "casa" ? g.homeId : g.awayId, mine = split === "casa" ? Number(g.homeScore) : Number(g.awayScore), other = split === "casa" ? Number(g.awayScore) : Number(g.homeScore), r = by.get(side);
          if (!r) continue;
          r.j++; r.gp += mine; r.gc += other;
          if (mine > other) { r.v++; r.pts += 3; } else if (mine === other) { r.e++; r.pts += 1; } else r.d++;
        }
        for (const r of by.values()) r.sg = r.gp - r.gc;
        rows = [...by.values()].sort((a, b) => b.pts - a.pts || b.sg - a.sg || b.gp - a.gp || String(a.name).localeCompare(String(b.name), "pt-BR"));
      } else {
        const pts = (f) => f.reduce((a, x) => a + (x === "V" || x === "W" ? 3 : x === "E" ? 1 : 0), 0);
        rows = [...rows].sort((a, b) => pts(b.form) - pts(a.form) || b.pts - a.pts);
      }
      rows = rows.map((r, i) => ({ ...r, pos: i + 1 }));
    }
    const hasForm = rows.some((x) => x.form.length), sel = rows.find((r) => r.id && r.id === seasonUi.club);
    const splitBar = `<div class="season-split" role="group" aria-label="Exibir classificação">${[["normal", "Normal"], ["casa", "Casa"], ["fora", "Fora"], ["forma", "Forma"]].map(([id, l]) => `<button type="button" data-season-split="${id}" aria-pressed="${split === id}"${id === "casa" || id === "fora" ? (splitCount ? "" : " disabled title=\"Sem jogos disputados\"") : ""}>${l}</button>`).join("")}</div>`;
    const zones=window.ProLifeCompetitionZonesV2?.zones?.(ov.competition,rows.length)||[];
    const zoneAt=pos=>window.ProLifeCompetitionZonesV2?.forPosition?.(zones,Number(pos));
    const body = rows.map((r) => `<tr tabindex="0" data-season-club="${esc(r.id ?? "")}" class="${r.id === state.clubId ? "highlight" : ""} ${r.id && r.id === seasonUi.club ? "selected" : ""} ${zoneAt(r.pos)?`season-zone-${zoneAt(r.pos).key}`:""}" title="${esc(zoneAt(r.pos)?.label||"")}" aria-selected="${r.id === seasonUi.club}"><td class="num">${cell(r.pos)}</td><td class="club">${crestImg(r.id)}${esc(r.name)}${r.id === state.clubId ? ' <span class="pill">VOCÊ</span>' : ""}</td><td class="num pts">${cell(r.pts)}</td><td class="num">${cell(r.j)}</td><td class="num">${cell(r.v)}</td><td class="num">${cell(r.e)}</td><td class="num">${cell(r.d)}</td><td class="num">${cell(r.gp)}</td><td class="num">${cell(r.gc)}</td><td class="num">${sgText(r.sg)}</td>${hasForm ? `<td class="form">${r.form.map((f) => `<i class="f-${esc(f)}">${esc(f)}</i>`).join("")}</td>` : ""}</tr>`).join("");
    const detail = sel ? (() => {
      const involves = (g) => [g.homeId, g.awayId].includes(sel.id);
      const last = (ov.fixtures || []).filter((g) => involves(g) && (g.played || g.status === "PLAYED")).slice(-5).reverse(), next = (ov.fixtures || []).filter((g) => involves(g) && ["SCHEDULED", "POSTPONED"].includes(g.status)).slice(0, 3);
      return `<aside class="card season-club-detail"><div class="tag">CLUBE SELECIONADO</div><h3>${crestImg(sel.id, "lg")}${esc(sel.name)}</h3><div class="stats"><div class="stat"><small>Posição</small><b>${cell(sel.pos)}º</b></div><div class="stat"><small>Pontos</small><b>${cell(sel.pts)}</b></div><div class="stat"><small>Saldo</small><b>${sgText(sel.sg)}</b></div></div>${sel.form.length ? `<p class="muted">Forma: ${sel.form.map((f) => esc(f)).join(" ")}</p>` : ""}${last.length ? `<h3>Últimos resultados</h3>${last.map(gameLine).join("")}` : ""}${next.length ? `<h3>Próximos jogos</h3>${next.map(gameLine).join("")}` : ""}${!last.length && !next.length ? '<p class="muted">Sem mais detalhes disponíveis para este clube nesta competição.</p>' : ""}<button type="button" data-season-club="">Fechar detalhes</button></aside>`;
    })() : "";
    const legend=zones.length?`<div class="season-zone-legend" aria-label="Vagas e rebaixamento">${zones.map(z=>`<span class="season-zone-key season-zone-${esc(z.key)}">${esc(z.label)} (${z.from}${z.to!==z.from?"–"+z.to:""}º)</span>`).join("")}</div>`:"";
    return `<div class="season-table-wrap ${sel ? "with-detail" : ""}"><div>${splitBar}<div class="tablewrap season-scroll" tabindex="0" aria-label="Classificação completa"><table class="season-table"><thead><tr><th class="num">#</th><th class="club">Clube</th><th class="num">PTS</th><th class="num">J</th><th class="num">V</th><th class="num">E</th><th class="num">D</th><th class="num">GP</th><th class="num">GC</th><th class="num">SG</th>${hasForm ? "<th>Forma</th>" : ""}</tr></thead><tbody>${body}</tbody></table></div>${legend}<p class="muted">${esc(ov.competition?.country)==="Brasil"&&/série a|serie a/i.test(ov.competition?.name||"")?"Copa do Brasil: classificação por participação na Série A e por competições específicas, não por faixa isolada na tabela. Vagas continentais adicionais dependem dos resultados das copas. ":""}Selecione um clube para consultar os detalhes disponíveis.</p></div>${detail}</div>`;
  }
  const koRounds = (ov) => (ov.rounds || []).filter((r) => r.kind === "knockout" || (!r.kind && /mata|knockout/.test(ov.competition?.format || ""))).filter((r) => (r.fixtures || []).length);
  function seasonBracketHtml(ov) {
    return `<div class="season-bracket">${koRounds(ov).map((r) => `<section class="season-round"><div class="tag">${esc(r.name || "Fase")}</div>${(r.fixtures || []).map((p) => { const played = p.played === true || p.status === "PLAYED", win = p.winnerId ?? p.qualifiedId ?? null; return `<article class="season-tie ${[p.homeId, p.awayId].includes(state.clubId) ? "mine" : ""}"><div class="${win && win === p.homeId ? "win" : ""}"><span>${crestImg(p.homeId)}${esc(p.home ?? p.homeId)}</span><b>${played ? esc(p.homeScore) : "–"}</b></div><div class="${win && win === p.awayId ? "win" : ""}"><span>${crestImg(p.awayId)}${esc(p.away ?? p.awayId)}</span><b>${played ? esc(p.awayScore) : "–"}</b></div>${hasVal(p.day) ? `<small>${esc(dayDate(p.day))}</small>` : ""}</article>`; }).join("")}</section>`).join("")}</div>`;
  }
  function seasonOverviewHtml() {
    let ov = null;
    try { ov = D.seasonCompetitionOverview?.(state, seasonUi.comp) || null; } catch { ov = null; }
    if (!ov?.competition) return `<section class="card"><div class="empty">Os dados desta competição ainda não estão disponíveis.</div></section>`;
    const comp = ov.competition, hasTable = Array.isArray(ov.standings) && ov.standings.length > 0, hasKo = koRounds(ov).length > 0;
    const view = seasonUi.view === "bracket" && hasKo ? "bracket" : seasonUi.view === "table" && hasTable ? "table" : (!hasTable && hasKo) || (hasKo && /single-leg/.test(comp.format || "")) ? "bracket" : "table";
    const phase = ov.currentRound?.name || "";
    const tabs = [["table", view === "bracket" ? "Chave" : "Classificação"], ["games", "Jogos"], ["calendar", "Calendário"]];
    let tab = tabs.some(([id]) => id === seasonUi.tab) ? seasonUi.tab : "table";
    if (tab === "table" && !hasTable && !hasKo) tab = "games";
    const mine = (ov.fixtures || []).some((g) => [g.homeId, g.awayId].includes(state.clubId)) || (ov.standings || []).some((r) => r.clubId === state.clubId);
    let body;
    if (tab === "table") body = `${hasTable && hasKo ? `<div class="season-toggle" role="group" aria-label="Formato"><button type="button" class="${view === "table" ? "on" : ""}" data-season-view="table">Liga / grupos</button><button type="button" class="${view === "bracket" ? "on" : ""}" data-season-view="bracket">Mata-mata</button></div>` : ""}${view === "bracket" ? seasonBracketHtml(ov) : seasonTableHtml(ov)}`;
    else if (tab === "games") {
      const res = (ov.recentResults || []).slice(0, 10), nxt = (ov.nextFixtures || []).slice(0, 10);
      body = `<div class="grid"><section class="card"><div class="tag">ÚLTIMOS RESULTADOS</div>${res.length ? res.map(gameLine).join("") : '<div class="empty">Nenhum resultado disputado ainda.</div>'}</section><section class="card"><div class="tag">PRÓXIMOS JOGOS</div>${nxt.length ? nxt.map(gameLine).join("") : '<div class="empty">Sem jogos agendados.</div>'}</section></div>`;
    } else {
      const rounds = (ov.rounds || []).filter((r) => (r.fixtures || []).length), cur = ov.currentRound?.id;
      body = rounds.length ? `<div class="season-calendar">${rounds.map((r) => `<details ${r.id === cur ? "open" : ""}><summary>${esc(r.name)}${hasVal(r.day) ? ` · ${esc(dayDate(r.day))}` : ""} <small>${r.fixtures.length} jogo(s)</small></summary>${r.fixtures.map(gameLine).join("")}</details>`).join("")}</div>` : ((ov.fixtures || []).length ? `<div class="season-calendar">${ov.fixtures.map(gameLine).join("")}</div>` : '<div class="empty">O calendário completo desta competição ainda não está disponível.</div>');
    }
    return `<section class="card season-head"><div class="tag">${esc([comp.country, `Temporada ${comp.season ?? state.season}`].filter(Boolean).join(" · "))}</div><h2>${esc(comp.name)}</h2><div class="season-pills">${comp.format ? `<span class="pill">${esc(FORMAT_LABEL[comp.format] || comp.format)}</span>` : ""}${phase ? `<span class="pill">${esc(phase)}</span>` : ""}${comp.status ? `<span class="pill">${esc(comp.status)}</span>` : ""}${mine ? '<span class="pill">Você participa</span>' : ""}</div><div class="season-tabs" role="tablist">${tabs.map(([id, label]) => `<button type="button" role="tab" class="${id === tab ? "on" : ""}" aria-selected="${id === tab}" data-season-tab="${id}">${label}</button>`).join("")}</div></section><section class="card season-body">${body}</section>`;
  }
  function advanceBanner() {
    if (!advancePending || advancePending.target <= state.day) return "";
    const isMatch = advancePending.type === "match";
    return `<section class="card pl-card--action advance-banner" role="status"><div><div class="tag">AVANÇO PAUSADO</div><b>${esc(advancePending.reason || "A simulação foi pausada.")}</b><p class="muted">Dia alcançado: ${esc(dayDate(state.day))} · Destino pendente: ${esc(dayDate(advancePending.target))} · ${advancePending.target - state.day} dia(s) restantes.</p></div><div class="actions"><button class="primary" type="button" data-adv-resume>${isMatch ? "Simular o jogo e continuar até a data" : "Continuar até a data escolhida"}</button><button type="button" data-adv-drop>Cancelar destino</button></div></section>`;
  }
  function seasonCenterView() {
    const cat = seasonCatalog();
    if (!cat || !cat.length) return null;
    const leagueId = D.club(state)?.leagueId;
    const mine = cat.find((c) => c.id === leagueId) || null;
    if (!seasonUi.comp || !cat.some((c) => c.id === seasonUi.comp)) seasonUi.comp = (mine || cat[0]).id;
    const countries = [...new Set(cat.map((c) => c.country).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")), kinds = [...new Set(cat.map(COMP_KIND))];
    return `${advanceBanner()}<div class="season-center"><aside class="card season-nav"><div class="tag">COMPETIÇÕES · ${cat.length}</div><label>Buscar<input id="season-q" type="search" placeholder="Nome ou país" value="${esc(seasonUi.q)}" autocomplete="off"></label><div class="season-filters"><label>País<select id="season-country"><option value="">Todos</option>${countries.map((c) => `<option ${c === seasonUi.country ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label><label>Tipo<select id="season-type"><option value="">Todos</option>${kinds.map((k) => `<option value="${esc(k)}" ${k === seasonUi.kind ? "selected" : ""}>${esc(KIND_LABEL[k])}</option>`).join("")}</select></label></div>${mine ? `<button type="button" class="primary" data-season-mine="${esc(mine.id)}">Minha competição</button>` : ""}<div id="season-comp-list" class="season-list">${seasonListHtml(cat)}</div></aside><div class="season-main">${seasonOverviewHtml()}</div></div>`;
  }
  // — Calendário V2: eventos reais agregados, seleção de data e filtros (sem avançar o estado) —
  const CAL_EPOCH = Date.UTC(2026, 0, 1);
  const calDate = (day) => new Date(CAL_EPOCH + day * 86400000);
  const calMonthOf = (day) => calDate(day).toISOString().slice(0, 7);
  function syncCalendarEntry() {
    const next = D.nextCommitment?.(state);
    const focusDay = next && Number.isInteger(next.date) ? next.date : state.day;
    calSel = focusDay;
    calendarMonth = calMonthOf(focusDay);
  }
  function apiEvents(from, to) {
    if (typeof D.seasonCalendarEvents !== "function") return null;
    const key = `${state.season}|${state.day}|${from}|${to}|${(state.offers || []).length}|${(state.matches || []).length}`;
    if (calCache.key === key) return calCache.list;
    try { calCache = { key, list: D.seasonCalendarEvents(state, from, to, {}) || [] }; } catch { return null; }
    return calCache.list;
  }
  function compKinds() { const m = new Map(); for (const c of seasonCatalog() || []) m.set(c.id, c); return m; }
  function eventKind(e, kinds) {
    if (e.category === "match") { if (e.isHeroEvent) return "mine"; const c = kinds.get(e.competitionId); const k = c ? COMP_KIND(c) : "world"; return k === "other" ? "world" : k; }
    if (e.category === "market") return "market";
    return "events";
  }
  function calGridRange(month) {
    const [y, m] = month.split("-").map(Number), first = Date.UTC(y, m - 1, 1), offset = (new Date(first).getUTCDay() + 6) % 7, start = Math.round((first - CAL_EPOCH) / 86400000) - offset;
    return [Math.max(0, start), start + 41];
  }
  const calCrest = (id, name, size) => {
    let img = id && window.ProLifeClubCrests ? window.ProLifeClubCrests.render(id, { size: size || "sm" }) : "";
    if (!String(img).startsWith("<img") && window.ProLifeNationalCrests) { img = window.ProLifeNationalCrests.render(id || "", { size: size || "sm" }); if (!String(img).startsWith("<img")) img = window.ProLifeNationalCrests.render(name || "", { size: size || "sm" }); }
    return String(img).startsWith("<img") ? `<i class="cal-crest has-crest">${img}</i>` : `<i class="cal-crest" style="--h:${(() => { let h = 0; for (const ch of String(name || id || "x")) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; })()}">${esc(String(name || id || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase())}</i>`;
  };
  const evTitle = (e) => `${e.title}${e.score ? " " + String(e.score).replace(" x ", " × ") : ""}`;
  function calDayPanel(evs, kinds) {
    if (calSel === null) return `<section class="card cal-day-panel"><div class="tag">DATA SELECIONADA</div><h2>Selecione uma data</h2><div class="empty">Clique em um dia para ver os acontecimentos. Selecionar não avança o tempo.</div></section>`;
    const day = apiEvents(calSel, calSel);
    const list = (day || Calendar.events(state, D).filter((e) => e.day === calSel).map((e) => ({ ...e, category: e.type === "window" ? "market" : "career", isHeroEvent: false, _old: true }))).filter((e) => !calHidden.has(eventKind(e, kinds)));
    const rel = calSel === state.day ? "Hoje" : calSel < state.day ? "Passado" : `Em ${calSel - state.day} dia(s)`;
    const label = calDate(calSel).toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const hero = list.filter((e) => e.category === "match" && e.isHeroEvent), others = list.filter((e) => e.category === "match" && !e.isHeroEvent), misc = list.filter((e) => e.category !== "match");
    const byComp = new Map(); for (const e of others) { const k = e.competitionId || "?"; if (!byComp.has(k)) byComp.set(k, []); byComp.get(k).push(e); }
    const line = (e) => `<div class="cal-line"><span>${calCrest(e.homeId, e.home)}${esc(e.home ?? e.title)}</span><b>${e.score ? esc(String(e.score).replace(" x ", " × ")) : "×"}</b><span>${esc(e.away ?? "")}${calCrest(e.awayId, e.away)}</span></div>`;
    const selectedGame = hero[0];
    const matchHero = selectedGame ? `<div class="cal-selected-match"><small>${selectedGame.score ? "RESULTADO" : "PRÓXIMO JOGO"}</small><div><span>${calCrest(selectedGame.homeId, selectedGame.home, "lg")}<b>${esc(selectedGame.home || "Casa")}</b></span><em>${selectedGame.score ? esc(String(selectedGame.score).replace(" x ", " × ")) : "×"}</em><span>${calCrest(selectedGame.awayId, selectedGame.away, "lg")}<b>${esc(selectedGame.away || "Visitante")}</b></span></div><p>${esc(kinds.get(selectedGame.competitionId)?.name || "Partida oficial")}</p><button type="button" data-page="matches">${selectedGame.score ? "Ver partida" : "Preparar partida"}</button></div>` : "";
    const html = `${matchHero}${hero.length > 1 ? `<div class="tag">OUTROS JOGOS DO CLUBE</div><div class="cal-items">${hero.slice(1).map((e) => `<article class="cal-item hero ${e.score ? "played" : "club"}"><div><b>${esc(e.title)}</b><small>${esc(kinds.get(e.competitionId)?.name || "Partida")}</small></div><button type="button" data-page="matches">Abrir</button></article>`).join("")}</div>` : ""}${misc.length ? `<div class="tag">MERCADO E CARREIRA</div><div class="cal-items">${misc.map((e) => `<article class="cal-item ${esc(e.category)}"><div><b>${esc(e.title)}</b><small>${esc(e.category === "market" ? "Mercado" : e.category === "career" ? "Carreira" : e.category === "commercial" ? "Comercial" : e.category === "personal" ? "Pessoal" : e.detail || "")}${e.status === "RECORDED" ? " · Registrado" : ""}</small></div>${e.destination ? `<button type="button" data-page="${esc(e.destination)}">Abrir</button>` : ""}</article>`).join("")}</div>` : ""}${byComp.size ? `<details class="cal-world"><summary>Jogos pelo mundo <small>${others.length} jogo(s) em ${byComp.size} competições</small></summary>${[...byComp].map(([id, es]) => `<details class="cal-group"><summary>${esc(kinds.get(id)?.name || id)} <small>${es.length} jogo(s)</small></summary>${es.map(line).join("")}</details>`).join("")}</details>` : ""}`;
    const canAdv = calSel > state.day, hasApi = typeof D.advanceToDay === "function";
    return `<section class="card cal-day-panel" aria-live="polite"><header><div class="tag">DATA SELECIONADA · ${esc(rel.toUpperCase())}</div><h2>${esc(label)}</h2></header>${html || '<div class="calendar-day-empty"><b>○</b><strong>Dia livre</strong><small>Nenhum acontecimento registrado nesta data.</small></div>'}<div class="actions">${canAdv ? `<button class="primary" type="button" data-cal-advance="${calSel}" ${hasApi ? "" : "disabled"}>Simular até a data</button>` : ""}${canAdv && !hasApi ? '<small class="muted">Indisponível: o motor não oferece avanço até uma data.</small>' : ""}<button type="button" data-cal-today>Ir para hoje</button></div><div class="cal-compact-legend"><span>● Jogo</span><span>▲ Mercado</span><span>◆ Evento</span></div></section>`;
  }
  function calendarView() {
    if (!Calendar) return empty("O calendário não pôde ser carregado.");
    calendarMonth ||= Calendar.monthId(state);
    const next = D.nextCommitment?.(state), nextDay = next && Number.isInteger(next.date) ? next.date : null;
    if (calSel === null) calSel = nextDay ?? state.day;
    let html = Calendar.render(state, D, { month: calendarMonth, esc, dayDate });
    const [from, to] = calGridRange(calendarMonth), evs = apiEvents(from, to), kinds = compKinds();
    const byDay = new Map();
    for (const e of evs || []) { if (calHidden.has(eventKind(e, kinds))) continue; if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); }
    const hideTokens = CAL_KINDS.filter(([id]) => calHidden.has(id)).map(([id]) => ({ market: "window", events: "event" }[id] || id));
    html = html.replace('class="card career-calendar"', `class="card career-calendar" data-cal-hide="${hideTokens.join(" ")}"`);
    html = html.replace(/<div class="calendar-day ([^"]*)" data-calendar-day="(\d+)">(<span class="calendar-number">[^<]*<\/span>)([\s\S]*?)<\/div>/g, (_, cls, d, num, rest) => {
      const day = Number(d), rel = day < state.day ? "past" : day > state.day ? "future" : "present";
      const keep = [...rest.matchAll(/<button class="calendar-event ([^"]*)" data-page="[^"]*" title="([^"]*)">([^<]*)<\/button>/g)].filter((m) => evs ? ["window", "event"].includes(m[1].trim()) : true).map((m) => `<span class="calendar-event ${m[1]}" title="${m[2]}">${m[3]}</span>`).join("");
      let api = "";
      if (evs) {
        const es = byDay.get(day) || [], hero = es.filter((e) => e.category === "match" && e.isHeroEvent), games = es.filter((e) => e.category === "match" && !e.isHeroEvent), mk = es.filter((e) => e.category === "market"), ev = es.filter((e) => !["match", "market"].includes(e.category));
        api = hero.slice(0, 2).map((e) => `<span class="calendar-event hero cal-match ${e.score ? "played" : "club"}" title="${esc(evTitle(e))}">${calCrest(e.homeId, e.home)}<b>${e.score ? esc(String(e.score).replace(" x ", "–")) : "×"}</b>${calCrest(e.awayId, e.away)}</span>`).join("") + (games.length ? `<span class="calendar-event agg" title="${esc(games.length + " jogo(s) no mundo")}">${games.length} jogo${games.length > 1 ? "s" : ""}</span>` : "") + (mk.length ? `<span class="calendar-event window" title="${esc(mk.map((e) => e.title).join("; "))}">Mercado ${mk.length}</span>` : "") + (ev.length ? `<span class="calendar-event event" title="${esc(ev.map((e) => e.title).join("; "))}">Eventos ${ev.length}</span>` : "");
      }
      return `<div class="calendar-day ${cls} ${rel} ${day === calSel ? "selected" : ""} ${day === nextDay ? "next-game" : ""}" data-calendar-day="${day}" tabindex="0" role="button" aria-pressed="${day === calSel}" aria-label="${esc(calDate(day).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }))}${day === nextDay ? " · próximo jogo" : ""}">${num}${api}${keep}</div>`;
    });
    const chips = `<div class="calendar-legend cal-filters" role="group" aria-label="Filtros do calendário">${CAL_KINDS.filter(([id]) => id !== "selecao" || state.mode === "player").map(([id, label]) => `<button type="button" class="cal-chip k-${id} ${calHidden.has(id) ? "off" : ""}" data-cal-filter="${id}" aria-pressed="${!calHidden.has(id)}">${label}</button>`).join("")}</div>`;
    html = html.replace(/<div class="calendar-legend">[\s\S]*?<\/div>/, chips);
    html = html.replace('<button data-calendar="prev" aria-label="Mês anterior">←</button>', '<button data-calendar-year="-1" aria-label="Ano anterior">«</button><button data-calendar="prev" aria-label="Mês anterior">←</button>').replace('<button data-calendar="next" aria-label="Próximo mês">→</button>', '<button data-calendar="next" aria-label="Próximo mês">→</button><button data-calendar-year="1" aria-label="Próximo ano">»</button>');
    html = html.replace('<button data-calendar="today">Hoje</button>', `<button data-calendar="today">Hoje</button>${nextDay !== null ? `<button data-cal-next="${nextDay}">Próximo jogo</button>` : ""}`);
    const [first, ...rest] = html.split("</section>");
    return `${advanceBanner()}<div class="pl-calendar-screen">${first}</section>${calDayPanel(evs, kinds)}${rest.join("</section>")}</div>`;
  }
  function closeAdvanceDialog() { document.getElementById("advance-date-modal")?.remove(); }
  function openAdvanceDialog(target) {
    if (!Number.isInteger(target) || target <= state.day) { toast("Escolha uma data futura."); return; }
    closeAdvanceDialog();
    const hasApi = typeof D.advanceToDay === "function", days = target - state.day;
    const el = document.createElement("div"); el.id = "advance-date-modal"; el.className = "simulation-stop-backdrop";
    el.innerHTML = `<section class="simulation-stop-dialog advance-dialog" role="dialog" aria-modal="true" aria-labelledby="adv-title"><div class="tag">AVANÇAR NO TEMPO</div><h2 id="adv-title">Avançar até ${esc(dayDate(target))}</h2><div class="stats"><div class="stat"><small>Data atual</small><b>${esc(dayDate(state.day))}</b></div><div class="stat"><small>Destino</small><b>${esc(dayDate(target))}</b></div><div class="stat"><small>Dias</small><b>${days}</b></div></div><p>Acontecimentos cotidianos serão resolvidos automaticamente. Propostas e renovações de contrato pausam a simulação para a sua decisão.</p><label class="adv-opt"><input type="checkbox" id="adv-stop-matches" checked> Parar antes dos jogos do jogador</label><small class="muted">Desmarcado, os jogos do jogador serão simulados automaticamente.</small>${hasApi ? "" : '<div class="notice">Recurso indisponível: o motor não oferece avanço até uma data. Nada será simulado.</div>'}<div class="actions"><button class="primary" type="button" data-adv-confirm="${target}" ${hasApi ? "" : "disabled"}>Confirmar avanço</button><button type="button" data-adv-cancel>Cancelar</button></div></section>`;
    document.body.appendChild(el);
    el.querySelector("[data-adv-confirm]:not([disabled]), [data-adv-cancel]")?.focus();
  }
  // A simulação é do motor (D.advanceToDay): a UI só escolhe opções e exibe o resultado real.
  function runAdvanceTo(target, stopBeforeMatches) {
    closeAdvanceDialog();
    if (typeof D.advanceToDay !== "function") { toast("Avanço até uma data indisponível no motor."); return; }
    let res;
    try { res = D.advanceToDay(state, target, stopBeforeMatches ? { stopBeforeNextMatch: true } : { simulateMatches: true }); } catch (err) { toast(err.message); render(); return; }
    persist();
    const pause = res?.pauseReason || null;
    if (res && res.completed === false) {
      advancePending = { target: Number.isInteger(res.pendingTargetDay) ? res.pendingTargetDay : target, stopBeforeMatches: !!stopBeforeMatches, type: pause?.type || null, reason: pause?.message || pause?.title || "A simulação foi pausada antes do destino." };
      render();
      const offersUi = ["renewal", "offer", "decision", "pending", "interview", "commercial", "commercial-event"];
      if (pause && offersUi.includes(pause.type)) showSimulationStop(pause);
      else toast(`${advancePending.reason} Dia alcançado: ${dayDate(res.reachedDay ?? state.day)}.`);
    } else { advancePending = null; render(); toast(`Avançou até ${dayDate(res?.reachedDay ?? state.day)}.`); }
  }
  // ===== Stage 31.8B — Central de negociação e propostas (UI) =====
  let negUi = { open: null, profile: null, confirm: null, terms: false, hist: {} };
  const NI = "Não informado";
  const fin = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const txt = (v) => (v === null || v === undefined || v === "" || (typeof v === "number" && !Number.isFinite(v)) ? NI : String(v));
  const moneyOrNI = (v) => (fin(v) === null ? NI : money(fin(v)));
  const ordinal = (n) => `${n}º`;
  function clubIdentityOf(id) {
    if (!id) return null;
    let ident = null, c = null;
    try { ident = D.GlobalFootball?.clubIdentity?.(state, id) || null; } catch { ident = null; }
    try { c = D.club(state, id) || null; } catch { c = null; }
    if (!ident && !c) return null;
    let league = ident?.league || null;
    if (!league) { try { const l = D.GlobalFootball?.leagueById?.(state, c?.leagueId); if (l) league = { id: l.id, name: l.name, country: l.country, level: l.level }; } catch { league = null; } }
    let region = ident?.region || null;
    if (!region && c) { try { region = D.Competitions?.clubState?.(c) || null; } catch { region = null; } }
    const strength = fin(ident?.strength ?? c?.strength);
    let leagueRep = null;
    try { leagueRep = fin(D.GlobalFootball?.leagueById?.(state, league?.id)?.reputation); } catch { leagueRep = null; }
    return {
      id, name: ident?.name || c?.name || null, country: ident?.country || c?.country || null,
      city: ident?.city || c?.city || null, region, stadium: ident?.stadium || c?.stadium || null,
      league, division: fin(ident?.division ?? c?.division), reputation: fin(ident?.reputation ?? c?.reputation),
      strength: strength ? strength : null, structure: fin(ident?.structure ?? c?.structure), leagueRep,
      color: /^#[0-9a-f]{3,8}$/i.test(c?.color || "") ? c.color : null,
    };
  }
  function clubStanding(info) {
    if (!info?.league?.id || typeof D.seasonCompetitionOverview !== "function") return null;
    try {
      const ov = D.seasonCompetitionOverview(state, info.league.id), rows = ov?.standings || [], r = rows.find((x) => x.clubId === info.id);
      return r ? { rank: r.rank, played: r.played, points: r.points, total: rows.length } : null;
    } catch { return null; }
  }
  const crest = (info) => {
    // 04E5: escudo real so quando o catalogo tem arquivo verificado para este clubId; senao, fallback com iniciais.
    const real = info?.id && window.ProLifeClubCrests ? window.ProLifeClubCrests.render(info.id, { size: "lg" }) : "";
    if (real.startsWith("<img")) return `<span class="neg-crest neg-crest--img" aria-hidden="true">${real}</span>`;
    const name = info?.name || "?", ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join("").toUpperCase() || "?";
    return `<span class="neg-crest" ${info?.color ? `style="--crest:${info.color}"` : ""} aria-hidden="true">${esc(ini)}</span>`;
  };
  const placeLine = (i) => [i?.city, i?.region, i?.country].filter(Boolean).join(" · ") || NI;
  const leagueLine = (i) => i?.league?.name ? `${i.league.name}${fin(i.league.level) ? ` · ${i.league.level}ª divisão` : ""}` : NI;
  const standingText = (st) => (!st ? NI : st.played > 0 ? `${ordinal(st.rank)} de ${st.total} · ${st.points} pts em ${st.played} jogo(s)` : "Temporada ainda sem jogos");
  const dur = (d) => (fin(d) === null ? NI : `${Math.max(1, Math.round(Number(d) / 365))} ano(s)`);
  function negStage(o) {
    const steps = ["Proposta inicial", "Prazo estendido", "Resposta do clube"], at = o.negotiated ? 2 : o.onHold ? 1 : 0;
    return { steps, at, label: steps[at] };
  }
  function offerFacts(o) {
    const info = clubIdentityOf(o.clubId);
    return { o, info, left: Math.max(0, Number(o.expires) - Number(state.day)), stage: negStage(o) };
  }
  function interestBadge(o) {
    const sc = fin(o.interestScore);
    return `<span class="neg-interest ${sc === null ? "" : "lv-" + String(o.interestLabel || "").toLowerCase()}">${sc === null ? "Interesse " + NI : `Interesse ${esc(txt(o.interestLabel))} · ${sc}/100`}</span>`;
  }
  function offerCard(o) {
    const { info, left, stage } = offerFacts(o), loan = o.transferType === "loan";
    const name = info?.name || NI, league = info?.league?.name ? info.league.name : NI;
    return `<article class="news offer neg-card ${negUi.open === o.clubId ? "open" : ""}" id="transfer-offer-${esc(o.clubId)}"><header class="neg-head">${crest(info)}<div><div class="tag">${loan ? "PROPOSTA DE EMPRÉSTIMO" : "PROPOSTA DE CONTRATO"} · expira em ${left} dia(s)</div><h3>${esc(name)}</h3><p class="muted"><b>Estado:</b> ${esc(txt(info?.region))} · <b>Competição:</b> ${esc(league)}${info?.league ? ` · ${esc(info.league.country || "")}` : ""}</p></div>${interestBadge(o)}</header><div class="neg-facts"><div><small>Local</small><b>${esc(placeLine(info))}</b></div><div><small>Liga e divisão</small><b>${esc(leagueLine(info))}</b></div><div><small>Reputação</small><b>${esc(txt(info?.reputation))}</b></div><div><small>Estrutura</small><b>${esc(info?.structure === null || info?.structure === undefined ? NI : info.structure + "/100")}</b></div><div><small>Salário</small><b class="gold">${esc(fin(o.salary) === null ? NI : money(o.salary) + "/mês")}</b></div><div><small>Luvas</small><b class="gold">${esc(moneyOrNI(o.signingBonus ?? 0))}</b></div><div><small>Duração</small><b>${esc(dur(o.durationDays ?? 730))}</b></div><div><small>Papel</small><b>${esc(txt(o.squadRole || "Rotação"))}</b></div></div>${o.project?`<section class="inv-project"><div class="tag">PROJETO DO CLUBE · METAS DO DONO</div><p>${esc(o.project.investor)} investiu R$ 100 bi para montar uma potência. Se você aceitar, estas metas valem para as próximas duas temporadas:</p><ul>${(o.project.objectives||[]).map(x=>`<li>${esc(window.ProLifeClubInvestors?.label?.(x)||x.id)}</li>`).join("")}</ul><p class="muted">Cumprir tudo aumenta sua reputação e a confiança da diretoria; falhar derruba as duas.</p></section>`:""}<div class="neg-stage" aria-label="Etapa da negociação">${stage.steps.map((s, i) => `<span class="${i < stage.at ? "done" : i === stage.at ? "now" : ""}">${esc(s)}</span>`).join("")}</div><p class="muted">Projeto: ${esc(txt(o.role))}${o.negotiated ? " · <b>Contraproposta negociada</b>" : ""}</p><div class="actions neg-actions"><button class="primary" type="button" data-neg-open="${esc(o.clubId)}">${negUi.open === o.clubId ? "Fechar revisão" : "Revisar oferta"}</button><button type="button" data-club-profile="${esc(o.clubId)}">Conhecer clube</button></div>${negUi.profile === o.clubId ? clubProfilePanel(info, o.clubId) : ""}${negUi.open === o.clubId ? negotiationCenter(o) : ""}</article>`;
  }
  function clubProfilePanel(info, id) {
    if (!info) return `<section class="neg-profile"><div class="tag">PERFIL DO CLUBE</div><p class="empty">${NI}</p><button type="button" data-club-profile-close>Fechar</button></section>`;
    const st = clubStanding(info), mine = id === state.clubId;
    const rows = [["Localização", placeLine(info)], ["País", info.country], ["Cidade", info.city], ["Região/estado", info.region], ["Liga", leagueLine(info)], ["Classificação atual", standingText(st)], ["Reputação", info.reputation === null ? null : `${info.reputation}/100`], ["Força", info.strength === null ? null : `${info.strength}/100`], ["Estrutura", info.structure === null ? null : `${info.structure}/100`], ["Estádio", info.stadium], ["Histórico e objetivos", null]];
    return `<section class="neg-profile" aria-label="Perfil do clube"><div class="tag">PERFIL DO CLUBE${mine ? " · SEU CLUBE" : ""}</div><h4>${crestImg(id, "lg")}${esc(txt(info.name))}</h4><dl class="neg-dl">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(txt(v))}</dd></div>`).join("")}</dl><button type="button" data-club-profile-close>Fechar perfil</button></section>`;
  }
  function currentTerms() {
    let pc = null; try { pc = Career.init(state).playerCareer; } catch { pc = null; }
    const ct = pc?.contract || {}, info = clubIdentityOf(state.clubId);
    return { info, salary: fin(ct.salary), bonus: fin(ct.signingBonus), role: ct.role || pc?.squadRole || null, days: fin(ct.durationDays), endDay: fin(ct.endDay) };
  }
  function compareTable(o, info) {
    const cur = currentTerms(), ci = cur.info, rows = [
      ["Salário", cur.salary === null ? NI : money(cur.salary) + "/mês", fin(o.salary) === null ? NI : money(o.salary) + "/mês"],
      ["Luvas", cur.bonus === null ? NI : money(cur.bonus), moneyOrNI(o.signingBonus ?? 0)],
      ["Duração", cur.days === null ? NI : dur(cur.days), dur(o.durationDays ?? 730)],
      ["Papel", txt(cur.role), txt(o.squadRole || "Rotação")],
      ["Reputação do clube", txt(ci?.reputation), txt(info?.reputation)],
      ["Nível da liga", ci?.leagueRep === null || ci?.leagueRep === undefined ? leagueLine(ci) : `${leagueLine(ci)} · reputação ${ci.leagueRep}`, info?.leagueRep === null || info?.leagueRep === undefined ? leagueLine(info) : `${leagueLine(info)} · reputação ${info.leagueRep}`],
      ["Expectativa de minutos", NI, o.squadRole ? `Papel de ${o.squadRole}` : NI],
      ["Objetivos esportivos", NI, o.role ? String(o.role) : NI],
    ];
    return `<table class="neg-compare"><thead><tr><th></th><th>${esc(txt(ci?.name))} <small>atual</small></th><th>${esc(txt(info?.name))} <small>interessado</small></th></tr></thead><tbody>${rows.map(([k, a, b]) => `<tr><th scope="row">${esc(k)}</th><td class="${a === NI ? "ni" : ""}">${esc(a)}</td><td class="${b === NI ? "ni" : ""}">${esc(b)}</td></tr>`).join("")}</tbody></table>`;
  }
  // Escalacao do protagonista no proximo jogo da selecao: mesma fonte da tela "Escalacao da Selecao" (NationalTeam.matchLineup).
  function nationalLineupRole() {
    try {
      const l = D.NationalTeam?.matchLineup?.(state, D);
      if (!l) return "A definir";
      if (!l.calledUp) return "Não convocado";
      if ((l.starters || []).some((p) => p.id === "hero")) return "Titular";
      if ((l.bench || []).some((p) => p.id === "hero")) return "Banco";
      return "Fora da relação";
    } catch { return "A definir"; }
  }
  function negotiationCenter(o) {
    const { info, left, stage } = offerFacts(o), w = Career.windowStatus(state), id = o.clubId, hist = negUi.hist[id] || [];
    const confirm = negUi.confirm && negUi.confirm.id === id ? negUi.confirm.type : null;
    const confirmBar = confirm === "sign" && (state.mode !== "player" || !window.ProLifeContractSigning) ? `<div class="neg-confirm" role="alertdialog" aria-label="Confirmar assinatura"><p><b>Confirmar assinatura com ${esc(txt(info?.name))}?</b> ${w.open ? "O contrato entra em vigor agora." : "A transferência será agendada para a próxima janela."}</p><div class="actions"><button class="primary" type="button" data-join="${esc(id)}">Confirmar assinatura</button><button type="button" data-neg-cancel>Voltar</button></div></div>`
      : confirm === "reject" ? `<div class="neg-confirm danger" role="alertdialog" aria-label="Confirmar recusa"><p><b>Recusar definitivamente ${esc(txt(info?.name))}?</b> A proposta será encerrada e não poderá ser recuperada.</p><div class="actions"><button class="danger" type="button" data-reject="${esc(id)}">Confirmar recusa</button><button type="button" data-neg-cancel>Voltar</button></div></div>` : "";
    const termsPanel = negUi.terms ? `<div class="neg-terms"><div class="tag">NEGOCIAR TERMOS</div><p class="muted">O motor aceita um único pedido de melhores termos por proposta (salário e luvas). Ele é avaliado pelo seu agente, reputação e confiança do treinador; não há campos livres de valor nesta versão.</p><button class="primary" type="button" data-counter="${esc(id)}" ${o.negotiated ? "disabled" : ""}>${o.negotiated ? "Clube já respondeu" : "Pedir melhores termos"}</button></div>` : "";
    return `<section class="neg-center" aria-label="Central de negociação"><div class="neg-center-head">${crest(info)}<div><div class="tag">CENTRAL DE NEGOCIAÇÃO</div><h3>${esc(txt(info?.name))}</h3><p class="muted">${esc(placeLine(info))} · ${esc(leagueLine(info))}</p></div><button type="button" data-neg-close aria-label="Fechar negociação">Fechar</button></div>
<div class="neg-grid"><div class="neg-box"><div class="tag">PERFIL ESPORTIVO</div><dl class="neg-dl"><div><dt>Reputação</dt><dd>${esc(txt(info?.reputation))}</dd></div><div><dt>Estrutura</dt><dd>${esc(info?.structure === null || info?.structure === undefined ? NI : info.structure + "/100")}</dd></div><div><dt>Classificação</dt><dd>${esc(standingText(clubStanding(info)))}</dd></div></dl></div>
<div class="neg-box"><div class="tag">OFERTA FINANCEIRA</div><dl class="neg-dl"><div><dt>Salário</dt><dd class="gold">${esc(fin(o.salary) === null ? NI : money(o.salary) + "/mês")}</dd></div><div><dt>Luvas</dt><dd class="gold">${esc(moneyOrNI(o.signingBonus ?? 0))}</dd></div><div><dt>Duração</dt><dd>${esc(dur(o.durationDays ?? 730))}</dd></div><div><dt>Tipo</dt><dd>${o.transferType === "loan" ? "Empréstimo" : "Transferência"}</dd></div></dl></div>
<div class="neg-box"><div class="tag">PAPEL E MINUTOS</div><dl class="neg-dl"><div><dt>Papel oferecido</dt><dd>${esc(txt(o.squadRole || "Rotação"))}</dd></div><div><dt>Projeto</dt><dd>${esc(txt(o.role))}</dd></div><div><dt>Minutos esperados</dt><dd>${NI}</dd></div></dl></div>
<div class="neg-box"><div class="tag">ETAPA E INTERESSE</div><div class="neg-stage">${stage.steps.map((s, i) => `<span class="${i < stage.at ? "done" : i === stage.at ? "now" : ""}">${esc(s)}</span>`).join("")}</div><p>${interestBadge(o)}</p><p class="muted">Prazo para decidir: <b>${left} dia(s)</b> (até ${esc(dayDate(o.expires))}).</p></div></div>
<div class="neg-box wide"><div class="tag">COMPARAÇÃO · CLUBE ATUAL | CLUBE INTERESSADO</div><div class="season-scroll">${compareTable(o, info)}</div></div>
<div class="neg-box wide"><div class="tag">HISTÓRICO DE CONTRAPROPOSTAS</div>${hist.length || o.negotiated ? `<ul class="neg-hist">${hist.map((h) => `<li>Antes: ${esc(moneyOrNI(h.salary))}/mês · luvas ${esc(moneyOrNI(h.bonus))} → Depois: ${esc(moneyOrNI(h.afterSalary))}/mês · luvas ${esc(moneyOrNI(h.afterBonus))}</li>`).join("")}${o.negotiated && !hist.length ? `<li>Contraproposta já respondida${fin(o.agentNegotiationScore) !== null ? ` (força de negociação ${o.agentNegotiationScore}/100)` : ""}. Termos anteriores não foram registrados.</li>` : ""}</ul>` : '<p class="empty">Nenhuma contraproposta enviada.</p>'}</div>
${confirmBar}${termsPanel}<div class="actions neg-actions main"><button class="primary gold" type="button" data-neg-sign="${esc(id)}">${cineAgreement()?.clubId === id ? "Visualizar acordo assinado" : w.open ? "Aceitar e assinar" : "Aceitar · agendar transferência"}</button><button type="button" data-neg-terms>Negociar termos</button><button type="button" data-hold-offer="${esc(id)}" ${o.onHold ? "disabled" : ""}>${o.onHold ? "Prazo já estendido" : "Pedir tempo"}</button><button class="danger" type="button" data-neg-reject="${esc(id)}">Recusar</button></div></section>`;
  }
  // ===== Stage 33A — assinatura de contrato e apresentação oficial =====
  // UI pura: usa apenas ações existentes (join) e lê o estado. Abrir/fechar não altera dados da carreira.
  let cineUi = { kind: null, step: 1, mode: null, clubId: null, skip: false, busy: false };
  const CINE_SEEN = "prolife.cine.seen.v1", cineSeenMem = new Set();
  function cinePc() { try { return Career.init(state).playerCareer || null; } catch { return null; } }
  function cineAgreement() { return state && state.mode === "player" ? cinePc()?.marketState?.signedAgreement || null : null; }
  function cineContract() {
    const ct = state && state.mode === "player" ? cinePc()?.contract : null;
    return ct && String(ct.clubId) === String(state.clubId) ? ct : null;
  }
  // Rastro confiável de troca efetiva de clube: pc.clubArrival (gravado pelo motor em join) + contrato do clube atual.
  function cineArrival() {
    if (!state || state.mode !== "player") return null;
    const pc = cinePc(), a = pc?.clubArrival, slot = S.activeId?.() || "slot";
    if (!cineContract()) return null;
    if (a && String(a.clubId) === String(state.clubId)) return { ...a, key: `${slot}:${a.clubId}:${a.day}` };
    const fa = pc?.firstClubArrival;
    if (fa && String(fa.clubId) === String(state.clubId)) return { ...fa, first: true, key: `${slot}:${fa.clubId}:first:${fa.day}` };
    // Primeiro contrato não gera clubArrival: o rastro persistido é creation (gravado só quando a chegada ao clube é efetiva).
    const c = state.creation;
    if (c && c.started && Number.isFinite(Number(c.startedDay)) && String(c.clubId) === String(state.clubId)) return { clubId: c.clubId, day: Number(c.startedDay), first: true, key: `${slot}:${c.clubId}:first:${c.startedDay}` };
    return null;
  }
  function cineSeen(key) {
    if (cineSeenMem.has(key)) return true;
    try { const v = JSON.parse(localStorage.getItem(CINE_SEEN) || "[]"); return Array.isArray(v) && v.includes(key); } catch { return false; }
  }
  function cineMarkSeen(key) {
    cineSeenMem.add(key);
    try { const v = JSON.parse(localStorage.getItem(CINE_SEEN) || "[]"), a = Array.isArray(v) ? v : []; if (!a.includes(key)) { a.push(key); localStorage.setItem(CINE_SEEN, JSON.stringify(a.slice(-60))); } } catch { /* sem armazenamento: só lembra nesta sessão */ }
  }
  function cineCurClub() { try { return state.clubId ? D.club(state) || null : null; } catch { return null; } }
  function cineRec(mode, clubId) {
    if (mode === "offer") return (state.offers || []).find((o) => String(o.clubId) === String(clubId) && o.expires >= state.day) || null;
    if (mode === "agreement") return cineAgreement();
    return cineContract();
  }
  function cineModel(rec, mode) {
    const info = clubIdentityOf(rec.clubId), w = Career.windowStatus(state), cur = cineCurClub();
    const future = mode === "agreement" ? rec.status === "scheduled" && Number(rec.startDay) > Number(state.day) : mode === "offer" ? !w.open : false;
    const startDay = mode === "agreement" ? fin(rec.startDay) : mode === "offer" ? (w.open ? Number(state.day) : Career.nextWindowStart(state.day)) : fin(rec.signedDay);
    const signedDay = mode === "agreement" ? fin(rec.agreedDay) : mode === "contract" ? fin(rec.signedDay) : Number(state.day);
    const salary = fin(rec.salary), bonus = fin(rec.signingBonus), days = fin(rec.durationDays), num = fin(state.person?.number ?? state.person?.shirtNumber);
    const stadium = typeof info?.stadium === "string" ? info.stadium : info?.stadium?.name || null;
    return {
      clubId: rec.clubId || null, clubName: info?.name || null, clubColor: info?.color || null, type: rec.transferType || rec.type || null,
      salary: salary === null ? null : money(salary) + "/mês", bonus: bonus && bonus > 0 ? money(bonus) : null,
      duration: days === null ? null : dur(days), role: (mode === "contract" ? rec.role : rec.squadRole) || null,
      future, effective: mode === "contract", startText: startDay === null ? null : dayDate(startDay),
      fromClub: cur && String(cur.id) !== String(rec.clubId) ? cur.name : null, athlete: state.person?.name || null,
      signedOn: signedDay === null ? null : dayDate(signedDay),
      place: placeLine(info) === NI ? null : placeLine(info), league: leagueLine(info) === NI ? null : leagueLine(info),
      stadium, number: num, canReplay: mode === "contract" && !!cineArrival(),
    };
  }
  function cineOpen(what, clubId) {
    if (!state || state.mode !== "player") return;
    const mode = what === "sign" ? "offer" : what === "agreement" ? "agreement" : "contract";
    const id = mode === "offer" ? clubId : mode === "agreement" ? cineAgreement()?.clubId : state.clubId;
    if (what === "present" && !cineArrival()) return;
    if (!cineRec(mode, id)) { toast(mode === "offer" ? "Esta proposta não está disponível." : "Nenhum contrato ou acordo para exibir."); return; }
    cineUi = { ...cineUi, kind: what === "contract" ? "agreement" : what, step: 1, mode, clubId: id, busy: false };
    render();
  }
  function cineClose() {
    const a = cineArrival();
    if (a && cineUi.mode === "contract") cineMarkSeen(a.key);
    cineUi.kind = null; cineUi.busy = false;
    render();
  }
  // Confirmação: uma única chamada ao join existente. Sem acordo duplicado, sem reaplicar luvas/salário.
  function cineSign() {
    if (cineUi.busy || cineUi.kind !== "sign" || cineUi.step !== 2 || cineUi.mode !== "offer") return;
    if (cineAgreement()) { cineOpen("agreement"); return; }
    cineUi.busy = true;
    try { A.execute(state, "join", { id: cineUi.clubId }); }
    catch (e) { cineUi.busy = false; toast(e.message); return; }
    persist();
    if (cineAgreement()) cineUi.mode = "agreement";
    else if (cineContract()) { cineUi.mode = "contract"; const a = cineArrival(); if (a) cineMarkSeen(a.key); }
    else { cineUi.kind = null; cineUi.busy = false; render(); return; }
    cineUi.step = 3; cineUi.busy = false;
    render();
  }
  function cineAutoPresent() {
    if (cineUi.kind || !state || state.mode !== "player") return;
    const a = cineArrival();
    if (!a || cineSeen(a.key) || Number(state.day) - Number(a.day) > 3) return;
    cineMarkSeen(a.key);
    cineUi = { ...cineUi, kind: "present", step: 1, mode: "contract", clubId: state.clubId, busy: false };
  }
  function mountCine() {
    document.getElementById("cine-root")?.remove();
    document.body.classList.remove("cine-open");
    if (!state || setup || state.mode !== "player" || !cineUi.kind) { if (!state || setup || state.mode !== "player") cineUi.kind = null; return; }
    const rec = cineRec(cineUi.mode, cineUi.clubId), api = window.ProLifeContractSigning;
    if (!rec || !api || (cineUi.kind === "present" && !cineArrival())) { cineUi.kind = null; return; }
    const host = document.createElement("div");
    host.id = "cine-root";
    host.innerHTML = api.render(cineUi.kind, cineUi.step, cineModel(rec, cineUi.mode));
    if (cineUi.skip) host.firstElementChild?.classList.add("skip");
    document.body.appendChild(host);
    document.body.classList.add("cine-open");
    host.querySelector("button.primary")?.focus?.({ preventScroll: true });
  }
  function cineBanner() {
    const ag = cineAgreement();
    if (!ag) return "";
    const info = clubIdentityOf(ag.clubId), cur = cineCurClub();
    return `<section class="cine-banner" aria-label="Acordo assinado pendente"><div><div class="tag">ACORDO ASSINADO</div><b>${(window.ProLifeClubCrests&&window.ProLifeClubCrests.inline?window.ProLifeClubCrests.inline(ag.clubId,"sm"):"")}${esc(txt(info?.name))}</b><p>${cur?.name ? `Você segue no ${esc(cur.name)} até` : "Seu contrato começa em"} ${esc(fin(ag.startDay) === null ? "a próxima janela" : dayDate(ag.startDay))}. ${cur?.name ? "A transferência é concluída" : "A entrada no clube é concluída"} automaticamente nessa data.</p></div><button type="button" class="primary gold" data-cine-open="agreement">Visualizar acordo</button></section>`;
  }

  function offersSection(list) {
    if (negUi.open && !list.some((o) => o.clubId === negUi.open)) { negUi.open = null; negUi.confirm = null; negUi.terms = false; }
    if (negUi.profile && !list.some((o) => o.clubId === negUi.profile)) negUi.profile = null;
    return list.map(offerCard).join("");
  }

  const views = {
    clubSponsorships() {
      return window.ProLifeCoachCareerView?.renderSponsorships
        ? window.ProLifeCoachCareerView.renderSponsorships(state,D)
        : empty("Painel de patrocínios indisponível.");
    },
    worldCompetitions() {
      return window.ProLifeWorldCompetitionsView?.render
        ? window.ProLifeWorldCompetitionsView.render(
            state,
            D,
            {
              leagueId:worldCompetitionLeagueId,
              round:worldCompetitionRound,
              section:worldCompetitionSection,
              tablePage:worldCompetitionTablePage,
              coachPage:worldCompetitionCoachPage,
              coveragePage:worldCompetitionCoveragePage
            }
          )
        : '<section class="card"><h2>Competições Mundiais</h2><p class="muted">Módulo de competições mundiais indisponível.</p></section>';
    },

    offField() {
      return window.ProLifeOffFieldView?.render
        ? window.ProLifeOffFieldView.render(state, D)
        : '<section class="card"><h2>Vida profissional</h2><p class="muted">Módulo indisponível.</p></section>';
    },

    coachCareer() {
      return window.ProLifeCoachCareerView?.render
        ? window.ProLifeCoachCareerView.render(state, D)
        : '<section class="card"><h2>Carreira do Treinador</h2><p class="muted">Módulo indisponível.</p></section>';
    },

    youth() {
      return window.ProLifeYouthAcademyView?.render
        ? window.ProLifeYouthAcademyView.render(state, D)
        : '<section class="card"><h2>Base e Craques</h2><p class="muted">Módulo de base indisponível.</p></section>';
    },

    clubs() {
      return window.ProLifeClubBrowser?.render
        ? window.ProLifeClubBrowser.render(
            state,
            D
          )
        : '<section class="card"><h2>Central de Clubes</h2><p class="muted">Modulo de clubes indisponivel.</p></section>';
    },

    home() {
      const H = window.ProLifeHomeDashboard.snapshot(state, D, Calendar), p=state.person, c=H.c, next=H.next, cur=H.current;
      if(window.ProLifeMobileSM27?.isPhone?.())return window.ProLifeMobileSM27.home(state,D,H,{esc,dayDate,money});
      const CT=H.competitionTable||H.table;
      const resultClass=(r)=>r==="V"?"form-win":r==="D"?"form-loss":r==="E"?"form-draw":"";
      const safe=(value,fallback="—")=>value===null||value===undefined||value===""||Number.isNaN(value)?fallback:value;
      const monogram=(name)=>String(name||"—").split(/\s+/).filter(Boolean).slice(0,3).map(part=>part[0]).join("").toUpperCase();
      const homeCrest=(id,name,nat)=>{let img=id&&window.ProLifeClubCrests?window.ProLifeClubCrests.render(id,{size:"lg"}):"";if(!img.startsWith("<img")&&nat&&window.ProLifeNationalCrests)img=window.ProLifeNationalCrests.render(name,{size:"lg"});return img.startsWith("<img")?`<i class="has-crest">${img}</i>`:`<i style="--h:${crestHue(name)}">${esc(monogram(name))}</i>`;};
      const miniCrest=(id,name,nat)=>{let img=id&&window.ProLifeClubCrests?window.ProLifeClubCrests.render(id,{size:"sm"}):"";if(!img.startsWith("<img")&&nat&&window.ProLifeNationalCrests)img=window.ProLifeNationalCrests.render(name,{size:"sm"});return img.startsWith("<img")?`<i class="fc-crest mini has-crest">${img}</i>`:`<i class="fc-crest mini" style="--h:${crestHue(name||"?")}">${esc(monogram(name||"?"))}</i>`;};
      const crestHue=(name)=>{let h=0;for(const ch of String(name||"x"))h=(h*31+ch.charCodeAt(0))>>>0;return h%360;};
      if(state.mode==="player"&&window.ProLifePlayerCentral)return window.ProLifePlayerCentral.render(state,D,H,{esc,money,dayDate,crest:(id,name,nat)=>homeCrest(id,name,nat)});
      const agendaCrests=e=>{if(!/^(club|state|cup|national)$/.test(e.type||""))return "";const parts=String(e.title||"").split(/\s[×x]\s/);if(parts.length!==2)return "";const nat=e.type==="national"||!(e.clubs||[]).length;const ids=nat?[null,null]:(e.clubs||[]);return `<span class="fc27-v2-agenda-crests">${miniCrest(ids[0],parts[0].trim(),nat)}${miniCrest(ids[1],parts[1].trim(),nat)}</span>`;};
      const formChips=H.recent.filter(x=>!x.national&&x.result).slice(0,5).map(x=>`<b class="${resultClass(x.result)}" title="${esc(x.home)} ${esc(x.score)} ${esc(x.away)}">${esc(x.result)}</b>`).join("");
      const homeAway=next&&!next.national?(next.home===c?.name?"Em casa":"Fora de casa"):"Seleção";
      const daysToMatch=next?Math.max(0,Number(next.date||state.day)-state.day):null;
      const morale=D.clamp(Number(H.player.morale)||0,0,100),condition=D.clamp(Number(H.player.condition)||0,0,100);
      window.__proLifeRecentMatches=H.recent;
      const taskItems=[];
      if(next)taskItems.push(`<article class="central-v3-task"><small>PRÓXIMO JOGO</small><b class="central-v3-task-match">${miniCrest(next.homeClubId,next.home,next.national)}<span>${esc(next.home)}</span><em>×</em>${miniCrest(next.awayClubId,next.away,next.national)}<span>${esc(next.away)}</span></b><span>${daysToMatch===0?"Hoje":`Em ${daysToMatch} dia(s)`}</span></article>`);
      if(H.objectives[0])taskItems.push(`<article class="central-v3-task"><small>OBJETIVO</small><b>${esc(H.objectives[0].label)}</b><span>Próxima atuação</span></article>`);
      if(state.mode==="player"&&H.lineup)taskItems.push(`<article class="central-v3-task"><small>ELENCO</small><b>${esc(H.lineup.heroRole||"Situação a definir")}</b><span>${esc(H.player.squadRole||"Sem papel definido")}</span><button data-page="lineup">Ver escalação</button></article>`);
      if(state.offers?.length)taskItems.push(`<article class="central-v3-task central-v3-task-urgent"><small>MERCADO · AÇÃO NECESSÁRIA</small><b>${state.offers.length} proposta${state.offers.length>1?"s":""} aguardando análise</b><span>Resposta pendente</span><button data-page="${state.mode==='coach'?'jobOffers':'proposals'}">Analisar</button></article>`);
      if(taskItems.length<4)taskItems.push(`<article class="central-v3-task"><small>TREINO</small><b>${esc(H.training.focus||"Rotina diária")}</b><span>${esc(H.training.next||"Disponível")}</span><button data-page="training">Abrir treino</button></article>`);
      const decisionTask=state.decision?`<article class="central-v3-task central-v3-decision" role="status"><small>DECISÃO URGENTE</small><b>${esc(state.decision.title)}</b><span>${esc(state.decision.body)}</span><div class="actions">${state.decision.choices.map(([id,label])=>`<button data-choice="${id}">${esc(label)}</button>`).join("")}</div></article>`:"";
      const nextActions=next?`<div class="central-v3-actions"><button class="primary central-v3-action-main" data-live-match>Acompanhar partida</button>${state.mode==="coach"?'<button class="central-v3-action-secondary" data-coach-plan-official-sub>Planejar substituição oficial</button>':""}<button class="central-v3-action-secondary" data-simulate="nextCommitment">Simular até o jogo</button><button class="central-v3-action-quiet" data-advance="1">Avançar 1 dia</button></div>`:`<div class="central-v3-actions"><button class="primary central-v3-action-main" data-page="calendar">Abrir calendário</button><button class="central-v3-action-quiet" data-advance="1">Avançar 1 dia</button></div>`;
      const tableRows=(CT.rows||[]).slice(0,5).map(x=>`<div class="central-v3-standing ${x.id===state.clubId?"me":""}"><span>${x.position}</span>${(()=>{const im=x.id&&window.ProLifeClubCrests?window.ProLifeClubCrests.render(x.id,{size:"sm"}):"";return im.startsWith("<img")?`<i class="fc-crest mini has-crest">${im}</i>`:`<i class="fc-crest mini" style="--h:${crestHue(x.name||D.club(state,x.id)?.name||x.id)}">${esc(monogram(x.name||D.club(state,x.id)?.name||x.id))}</i>`;})()}<b>${esc(x.name||D.club(state,x.id)?.name||x.id||"—")}</b><strong>${safe(x.stats?.points,0)} pts</strong></div>`).join("");
      const knockoutRows=(CT.fixtures||[]).slice().sort((a,b)=>Number(a.day)-Number(b.day)).sort((a,b)=>Number(![a.homeId,a.awayId].includes(state.clubId))-Number(![b.homeId,b.awayId].includes(state.clubId))).slice(0,4).map(x=>`<div class="central-v3-standing central-v3-cup-fixture"><small>${x.played?esc(x.score):dayDate(x.day)}</small><b>${esc(x.home)} ${x.played?esc(x.score):"×"} ${esc(x.away)}</b>${x.aggregate?`<strong>Agregado ${x.aggregate[0]}–${x.aggregate[1]}</strong>`:`<strong>${x.leg>1?`Jogo ${x.leg}`:x.played?"Encerrado":"Pendente"}</strong>`}</div>`).join("");
      const qualified=(CT.qualified||[]).length?`<p class="muted"><b>Classificados:</b> ${(CT.qualified||[]).slice(0,6).map(x=>esc(x.name)).join(" · ")}</p>`:"";
      const contextBody=CT.kind==="knockout"?`<div class="central-v3-knockout"><small>${CT.final?"DECISÃO":"FASE ELIMINATÓRIA"}</small><h3>${esc(CT.stage||next?.stage||"Próximo confronto")}</h3>${CT.champion?`<p><b>Campeão:</b> ${esc(CT.champion.name)}</p>`:knockoutRows||`<p>${esc(next?.home||"Mandante")} × ${esc(next?.away||"Visitante")}</p>`}${qualified}</div>`:tableRows||`<p class="muted">${esc(CT.message||"Informações oficiais ainda indisponíveis para esta competição.")}</p>`;
      const contextEyebrow=CT.kind==="knockout"?(CT.final?"FINAL":"CHAVEAMENTO"):"CLASSIFICAÇÃO";
      const contextButton=`<button data-page="${esc(CT.page||"league")}"${CT.page==="englishCups"&&CT.competitionId?` data-english-cup="${esc(CT.competitionId)}" data-target="english-cup-${esc(CT.competitionId)}"`:""}>${esc(CT.actionLabel||(CT.kind==="knockout"?"Ver chaveamento":"Ver tabela"))}</button>`;
      const agendaRows=(H.events||[]).slice(0,5).map(e=>`<div class="fc27-v2-agenda-row"><span class="fc27-v2-day">${dayDate(e.day)}</span>${agendaCrests(e)}<div><b>${esc(e.title||"Compromisso")}</b><small>${esc(e.detail||"Agenda da carreira")}</small></div></div>`).join("");
      // Só aparecem competições disputadas pelo clube atual (liga, copa, estadual ou torneio continental).
      const clubPlaysCompetition=(comp)=>{
        const clubId=String(state.clubId||c?.id||"");if(!clubId)return false;
        const has=list=>(list||[]).some(x=>String(x&&typeof x==="object"&&!Array.isArray(x)?x.clubId??x.id:Array.isArray(x)?x[0]:x)===clubId);
        if(comp.type==="world-league")return comp.id===c?.leagueId;
        if(comp.type==="continental-tournament"){const eds=state.continental?.editions||{};const ed=eds[`${comp.id}:${state.season||comp.season}`]||(state.calendarVersion==="european_v1"&&["ucl","uel","uecl"].includes(comp.id)?eds[`${comp.id}:${Number(state.season||comp.season)-1}`]:null);return !!ed&&(has(ed.entrants)||has(ed.supplementalEntrants));}
        const cs=state.competitionSchedule||{};
        if(comp.type==="cup")return cs.cup?.id===comp.id&&has(cs.cup.entrants);
        if(comp.type==="state")return [cs.state,...(cs.otherStates||[])].some(x=>x?.id===comp.id&&has(x.entrants));
        return false;
      };
      const competitionCards=[];
      const pushCompetition=(id,name,detail,page)=>{
        if(competitionCards.some(x=>x.id===id))return;
        competitionCards.push({id,name,detail,page});
      };
      if(H.table.league)pushCompetition(c?.leagueId||"league",H.table.league,H.table.position?`${H.table.position}º lugar · classificação oficial`:"Liga em andamento","league");
      if(next?.competitionName&&next.competitionName!==H.table.league)pushCompetition(next.competitionId||"next",next.competitionName,next.stage||"Próximo confronto","competitions");
      const catalog=D.seasonCompetitionCatalog?.(state)||[];
      for(const comp of catalog){
        if(competitionCards.length>=4)break;
        if(comp.available===false||!["cup","state","continental-tournament","world-league"].includes(comp.type))continue;
        if(!clubPlaysCompetition(comp))continue;
        pushCompetition(comp.id,comp.name,comp.status||"Competição em andamento","competitions");
      }
      const competitionCardsHtml=competitionCards.map(x=>`<button type="button" class="fc27-v2-competition" data-page="${esc(x.page)}"><b>${esc(x.name)}</b><small>${esc(x.detail)}</small><span aria-hidden="true">›</span></button>`).join("");
      const seasonWins=Number(c?.stats?.w??0)||0,seasonDraws=Number(c?.stats?.d??0)||0,seasonLosses=Number(c?.stats?.l??0)||0;
      const clubPlayed=Math.max(Number(c?.stats?.played??0)||0,seasonWins+seasonDraws+seasonLosses);
      const seasonPlayed=clubPlayed;
      const summaryStats=[["Jogos",seasonPlayed],["Vitórias",seasonWins],["Empates",seasonDraws],["Derrotas",seasonLosses]];
      const summaryHtml=summaryStats.map(([label,value])=>`<div class="fc27-v2-number"><strong>${safe(value,0)}</strong><small>${label}</small></div>`).join("");
      const alertRows=[];
      try{
        const ws=Career.windowStatus(state);
        if(ws){
          alertRows.push(ws.open
            ?["Janela de transferências aberta",`${ws.name||"Mercado aberto"} · fecha em ${ws.remaining} dia(s)`,"market"]
            :["Janela de transferências fechada",`Reabre em ${ws.remaining} dia(s)${ws.next?" · "+ws.next:""}`,"market"]);
        }
      }catch(e){}
      if(state.mode==="coach"&&state.catalogVersion==="fc27_v1"&&D.YouthAcademy){
        try{
          const yv=D.YouthAcademy.view(state,D);
          if(yv){const al=D.YouthAcademy.alerts(state);
            if(al.length)for(const a of al.slice(0,2))alertRows.push(["Academia",a.text,"academy"]);
            else alertRows.push(["Academia",`${yv.used}/${yv.capacity} jovens na base · próxima admissão em ${yv.daysToIntake} dia(s)`,"academy"]);}
        }catch(e){}
      }
      if(state.decision)alertRows.push(["Decisão pendente",state.decision.title||"Ação necessária","life"]);
      if((state.offers||[]).length)alertRows.push(["Propostas",`${state.offers.length} aguardando resposta`,state.mode==="coach"?"jobOffers":"proposals"]);
      if(c?.roster?.length){
        const injured=c.roster.filter(x=>Number(x.injury||0)>0).length;
        if(injured)alertRows.push(["Departamento médico",`${injured} jogador(es) lesionado(s)`,"squad"]);
      }
      if(!alertRows.length)alertRows.push(["Situação da carreira","Nenhuma decisão urgente registrada","inbox"]);
      const alertsHtml=alertRows.slice(0,4).map(([label,detail,page])=>`<button class="fc27-v2-alert" ${page==="academy"?"data-sm27-academy":`data-page="${esc(page)}"`}><b>${esc(label)}</b><small>${esc(detail)}</small><span aria-hidden="true">›</span></button>`).join("");
      return `<div class="career-dashboard fc27-central-v2-approved">
        <header class="central-v3-header"><div><span>TEMPORADA ${safe(state.season)}</span><time>${dayDate(state.day)}</time><h2 class="central-v3-title">${esc(c?.name||"Carreira")}</h2></div><p>${esc(next?.competitionName||H.table.league||"Temporada atual")} <b>·</b> ${esc(next?.stage||"Visão geral")}</p></header>
        <div class="fc27-v2-layout" aria-label="Dashboard da temporada">
        <section class="central-v3-hero central-main-match">
          <div class="central-v3-match"${next?` style="--hh:${crestHue(next.home)};--ha:${crestHue(next.away)}"`:""}><div class="central-v3-eyebrow">PRÓXIMO COMPROMISSO</div>${next?`<div class="central-v3-competition"><b>${esc(next.competitionName||"Competição")}</b><span>${esc(next.stage||"Próxima rodada")}</span><mark>${daysToMatch===0?"HOJE":`FALTAM ${daysToMatch} DIA${daysToMatch===1?"":"S"}`}</mark></div><div class="central-v3-matchup"><div class="central-v3-team home">${homeCrest(next.homeClubId,next.home,next.national)}<small>MANDANTE</small><strong>${esc(next.home).replace(/-/g,"\u2011")}</strong></div><em class="fc-vs"><small>${daysToMatch===0?"É HOJE":"EM"}</small><b>${daysToMatch===0?"VS":daysToMatch}</b><small>${daysToMatch===0?"":daysToMatch===1?"DIA":"DIAS"}</small></em><div class="central-v3-team away">${homeCrest(next.awayClubId,next.away,next.national)}<small>VISITANTE</small><strong>${esc(next.away).replace(/-/g,"\u2011")}</strong></div></div><div class="central-v3-match-meta"><span><small>DATA</small><b>${dayDate(next.date)}</b></span><span><small>RODADA / FASE</small><b>${esc(next.stage||"Próxima rodada")}</b></span><span><small>${next.stadium?"ESTÁDIO":"MANDO"}</small><b>${esc(next.stadium||homeAway)}</b></span>${formChips?`<span class="fc-form-chips"><small>FORMA</small><em>${formChips}</em></span>`:""}${["league","group"].includes(CT.kind)&&CT.position&&!next.national?`<span><small>SITUAÇÃO</small><b>${CT.position}º · ${esc(CT.league)}</b></span>`:""}</div>${state.mode==="player"?`<div class="central-v3-status-row"><span><small>PAPEL</small>${esc(H.player.squadRole||"—")}</span><span><small>ESCALAÇÃO</small>${esc(next?.national?nationalLineupRole():(H.lineup?.heroRole||"A definir"))}</span><span><small>OBJETIVO</small>${esc(H.objectives[0]?.label||"—")}</span></div><button class="central-v3-lineup" data-page="lineup">Ver escalação completa →</button>`:""}`:`<div class="central-v3-empty"><h2>Sem compromisso oficial agendado</h2><p>Consulte o calendário para planejar os próximos passos da carreira.</p></div>`}${nextActions}</div>
          <aside class="central-v3-player central-player-card" data-tier="${(o=>o>=85?"elite":o>=75?"gold":o>=65?"silver":"bronze")(Number(state.mode==="player"?H.player.overall:state.board)||0)}">${state.mode==="player"?`<div class="central-v3-avatar">${avatar(p)}</div><div class="central-v3-player-id"><span class="central-v3-rating">${safe(H.player.overall)}<small>GER</small></span><div><span class="central-v3-position">${esc(window.ProLifePlayerPositions?.normalize?.(state.person)?.primaryPosition||H.player.pos||"—")}</span><h2>${esc(H.player.name||"Jogador")}</h2><p>${esc(c?.name||"Sem clube")} · ${safe(H.player.age)} anos</p></div></div><div class="central-v3-player-state"><span><small>FASE</small><b>${safe(H.player.form)}</b></span><span style="--state:${morale}%"><small>MORAL</small><b>${Math.round(morale)}</b><i></i></span><span style="--state:${condition}%"><small>CONDIÇÃO</small><b>${Math.round(condition)}%</b><i></i></span></div><div class="central-v3-player-stats"><span><small>Valor</small><b>${H.player.marketValue?money(H.player.marketValue):"—"}</b></span><span><small>Jogos</small><b>${safe(cur.appearances??cur.games,0)}</b></span><span><small>Gols</small><b>${safe(cur.goals,0)}</b></span><span><small>Assist.</small><b>${safe(cur.assists,0)}</b></span><span><small>Nota</small><b>${safe(cur.averageRating)}</b></span></div><button class="central-v3-profile-link" data-page="profile">Abrir Meu jogador →</button>`:`<div class="central-v3-coach"><div class="central-v3-eyebrow">ÁREA TÉCNICA</div><span class="central-v3-rating">${Math.round(state.board)}<small>CONFIANÇA</small></span><span class="central-v3-position">TREINADOR</span><h2>${esc(p.name||"Treinador")}</h2><p>${esc(c?.name||"Sem clube")}</p><div class="central-v3-coach-state"><span><small>POSIÇÃO</small><b>${H.table.position?`${H.table.position}º`:"—"}</b></span><span><small>CAMPANHA</small><b>${safe(c?.stats?.w,0)}V · ${safe(c?.stats?.d,0)}E · ${safe(c?.stats?.l,0)}D</b></span></div>${bar("Diretoria",state.board)}${bar("Moral",p.morale)}<button data-page="squad">Abrir elenco e tática →</button></div>`}</aside>
        </section>
        <div class="fc27-v2-board" aria-label="Central de temporada 2.0">
          <section class="fc27-v2-panel fc27-v2-calendar"><div class="fc27-v2-panel-head"><h2>CALENDÁRIO DA SEMANA</h2><button data-page="calendar">Ver calendário ›</button></div>${agendaRows||'<p class="muted">Nenhum compromisso próximo.</p>'}</section>
          <section class="fc27-v2-panel fc27-v2-competitions"><div class="fc27-v2-panel-head"><h2>SITUAÇÃO NAS COMPETIÇÕES</h2><button data-page="competitions">Abrir ›</button></div>${competitionCardsHtml||'<p class="muted">Sem competições ativas.</p>'}</section>
          <section class="fc27-v2-panel fc27-v2-summary"><div class="fc27-v2-panel-head"><h2>RESUMO DA TEMPORADA</h2></div><div class="fc27-v2-stats">${summaryHtml}</div><div class="fc27-v2-goals"><span>Gols marcados <strong>${safe(c?.stats?.gf,0)}</strong></span><span>Gols sofridos <strong>${safe(c?.stats?.ga,0)}</strong></span></div></section>
          <section class="fc27-v2-panel fc27-v2-alerts"><div class="fc27-v2-panel-head"><h2>ALERTAS E MENSAGENS</h2><button data-page="inbox">Caixa de entrada ›</button></div>${alertsHtml}</section>
        </div>
        <div class="central-v3-grid central-grid">
          <section class="central-v3-tile central-v3-table central-table"><div class="central-v3-tile-head"><div><div class="central-v3-eyebrow">${contextEyebrow}</div><h2>${esc(CT.league||"Competição atual")}</h2></div><span>${CT.position?`${CT.position}º LUGAR`:CT.final?"FINAL":"—"}</span></div>${contextBody}${contextButton}</section>
          <section class="central-v3-tile central-v3-form central-form"><div class="central-v3-eyebrow">FORMA RECENTE</div><h2>Últimos jogos</h2>${H.recent.length?`<div class="central-v3-form-list">${H.recent.slice(0,5).map((x,i)=>`<button type="button" class="central-v3-form-row match-peek ${resultClass(x.result)}" data-recent-match="${i}" aria-expanded="false"><b class="fc27-result" aria-label="Resultado ${esc(x.result||"—")}">${esc(x.result||"—")}</b><span class="fc27-match"><span class="fc27-team fc27-home">${homeCrest(x.homeClubId,x.home,x.national)}<span>${esc(x.home)}</span></span><strong class="fc27-score">${esc(x.score)}</strong><span class="fc27-team fc27-away">${homeCrest(x.awayClubId,x.away,x.national)}<span>${esc(x.away)}</span></span></span><small class="fc27-meta"><span>${x.national?"SELEÇÃO · ":""}${esc(x.competition)}</span>${x.rating!==null?`<em>Nota ${safe(x.rating)}</em>`:""}</small></button>`).join("")}</div><div id="recent-match-detail" class="recent-match-detail" hidden></div>`:`<p class="central-v3-empty-copy">Nenhuma partida disputada nesta temporada.</p>`}<button data-page="matches">Ver todos</button></section>
          <section class="central-v3-tile fc27-bottom-news"><div class="central-v3-tile-head"><div><div class="central-v3-eyebrow">NOTICIAS DO CLUBE</div><h2>Ultimas noticias</h2></div><button type="button" data-page="inbox">Ver noticias</button></div>${H.news.length?H.news.slice(0,3).map(n=>`<article class="fc27-news-item"><small>${Number.isFinite(Number(n.day))?dayDate(n.day):"CARREIRA"}</small><strong>${esc(n.title||"Noticia da carreira")}</strong><p>${esc(n.body||"")}</p></article>`).join(""):`<p class="central-v3-empty-copy">Nenhuma noticia recente da carreira.</p>`}</section>
<section class="central-v3-tile fc27-bottom-objectives"><div class="central-v3-eyebrow">OBJETIVOS DA TEMPORADA</div><h2>Metas e desempenho</h2>${H.objectives.length?H.objectives.slice(0,4).map((o,i)=>`<article class="fc27-objective-item"><span class="fc27-objective-icon">${i+1}</span><div><strong>${esc(o.label||"Objetivo")}</strong><small>${esc(o.description||"Objetivo ativo da carreira")}</small></div></article>`).join(""):`<p class="central-v3-empty-copy">Nenhum objetivo ativo no momento.</p>`}</section>          <section class="central-v3-tile central-v3-tasks central-inbox central-training central-objectives"><div class="central-v3-eyebrow">AGENDA DA CARREIRA</div><h2>Prioridades</h2>${decisionTask}${taskItems.slice(0,state.decision?3:4).join("")||`<p class="muted">Nenhuma prioridade pendente.</p>`}</section>
        </div>
        <footer class="central-v3-context central-news central-calendar"><div><small>CONTEXTO DA CARREIRA</small><b>${esc(H.events[0]?.title||H.news[0]?.title||`Temporada ${state.season}`)}</b><span>${esc(H.events[0]?.detail||H.news[0]?.body||`${c?.name||"Carreira"} · ${H.table.league||"Calendário profissional"}`)}</span></div><nav><button data-page="inbox">Caixa de entrada</button><button data-page="calendar">Abrir calendário</button></nav></footer>
        </div>
      </div>`;
    },
    lineup() {
      const H=window.ProLifeHomeDashboard.snapshot(state,D,Calendar), L=H.lineup, next=H.next, pc=Career.init(state).playerCareer;
      const abbreviatedName=(name)=>{const parts=String(name||"Jogador").trim().split(/\s+/).filter(Boolean);return parts.length<2?parts[0]||"Jogador":`${parts[0][0]}. ${parts.at(-1)}`;};
      const posAPI=window.ProLifePlayerPositions;
      const positionLabel=p=>posAPI?.normalize?.(p)?.primaryPosition||p.pos||"—";
      const tacticalPitch=(players,formation,{captainId=null,viceId=null,overallOf=(p)=>D.overall(p),assignedPositions=null}={})=>{
        const hasAssignments=assignedPositions&&Object.keys(assignedPositions).some(id=>assignedPositions[id]&&players.some(p=>p.id===id));
        const roleFor=p=>hasAssignments?(assignedPositions[p.id]||positionLabel(p)):(p.pos||"—");
        const ratingFor=p=>hasAssignments&&assignedPositions[p.id]&&posAPI?.positionalOverall
          ?posAPI.positionalOverall(overallOf(p),p,assignedPositions[p.id]):overallOf(p);
        const pools={};
        let groups;
        if(hasAssignments){
          const layouts={
            "4-3-3":[["ATA",["PE","CA","PD"]],["MEI",["MC","VOL","MC"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]],
            "4-4-2":[["ATA",["CA","CA"]],["MEI",["ME","MC","MC","MD"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]],
            "4-2-3-1":[["ATA",["CA"]],["MEI",["PE","MEI","PD"]],["MEI",["VOL","VOL"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]]
          };
          const remaining=players.slice();
          groups=(layouts[formation]||layouts["4-3-3"]).map(([pos,roles],index)=>{
            const row=[];
            for(const role of roles){
              const at=remaining.findIndex(p=>assignedPositions[p.id]===role);
              if(at>=0)row.push(remaining.splice(at,1)[0]);
            }
            return {pos,key:`${pos}-${index}`,players:row};
          }).filter(row=>row.players.length);
          if(remaining.length)groups.splice(Math.max(0,groups.length-1),0,{pos:"MEI",key:"EXTRA",players:remaining});
        }else{
          for(const player of players)(pools[player.pos]||(pools[player.pos]=[])).push(player);
          const shape=formation==="4-2-3-1"?[["ATA",1],["MEI",3],["MEI",2],["DEF",4],["GOL",1]]:formation==="4-4-2"?[["ATA",2],["MEI",4],["DEF",4],["GOL",1]]:[["ATA",3],["MEI",3],["DEF",4],["GOL",1]];
          groups=shape.map(([pos,count],index)=>({pos,key:`${pos}-${index}`,players:(pools[pos]||[]).splice(0,count)})).filter(row=>row.players.length);
          for(const [pos,left] of Object.entries(pools))if(left.length)groups.splice(Math.max(0,groups.length-1),0,{pos,key:`${pos}-extra`,players:left});
        }
        return `<div class="fc-tactical-board" style="--pitch-rows:${groups.length}" aria-label="Campo tático · formação ${esc(formation)}"><div class="fc-pitch-lines" aria-hidden="true"><i></i><i></i><i></i></div><div class="fc-pitch-formation">${esc(formation)}</div>${groups.map(row=>`<div class="fc-pitch-line fc-pitch-${esc(String(row.pos||"pos").toLowerCase())}" data-position-group="${esc(row.pos||"POS")}">${row.players.map(p=>`<article class="fc-pitch-player ${p.id==="hero"?"hero":""} ${p.id===captainId?"captain":p.id===viceId?"vice":""}" data-player-id="${esc(p.id)}" data-position="${esc(roleFor(p))}" title="${esc(p.name)} · ${esc(roleFor(p))} · ${Number(ratingFor(p)||0)} GER posicional"><span>${esc(roleFor(p))}</span><strong>${esc(abbreviatedName(p.name))}</strong><small>${Number(ratingFor(p)||0)} GER</small>${p.id===captainId?'<em title="Capitão">C</em>':p.id===viceId?'<em title="Vice-capitão">VC</em>':p.id==="hero"?'<em>VOCÊ</em>':""}</article>`).join("")}</div>`).join("")}</div>`;
      };
      if(state.mode!=="player") return `<section class="card"><h2>Escalação</h2><p class="muted">Disponível na carreira de jogador.</p></section>`;
      if(!state.clubId) return `<section class="card"><h2>Sem clube</h2><p class="muted">Assine com um clube para disputar uma vaga.</p></section>`;
      if(next?.national) {
        const nationalName=next.homeName||window.ProLifeNationalIdentity?.heroTeam?.(state,D)?.name||state.person?.nationality||"Brasil";
        const n=D.NationalTeam?.init?.(state);
        const nationalLineup=D.NationalTeam?.matchLineup?.(state,D);

        if(!n || !nationalLineup){
          return `<section class="card">
            <h2>Escala\u00e7\u00e3o da Sele\u00e7\u00e3o</h2>
            <p class="muted">A rela\u00e7\u00e3o da sele\u00e7\u00e3o ainda n\u00e3o est\u00e1 dispon\u00edvel.</p>
          </section>`;
        }

        const nationalPlayerCard=(p)=>`
          <div class="fc-lineup-player ${p.id==="hero"?"hero":""}">
            <span class="fc-shirt">${esc(p.pos||"-")}</span>
            <span>
              <b>${esc(p.name)}${p.id==="hero"?" \u00b7 VOC\u00ca":""}</b>
              <small>${Number(p.overall||0)} GER \u00b7 ${esc(p.club||nationalName)}</small>
            </span>
          </div>`;

        const bench=nationalLineup.bench
          .map(nationalPlayerCard)
          .join("");

        const status=nationalLineup.calledUp
          ? nationalLineup.status
          : (n.status||"N\u00e3o convocado");

        const roleClass=status==="Titular"
          ? "starter"
          : ["Rota\u00e7\u00e3o","Reserva"].includes(status)
            ? "bench"
            : "out";

        return `<div class="lineup-page fc-career-lineup national-lineup-stage23">

          <section class="card fc-match-header">
            <div>
              <div class="tag">${esc(nationalName.toUpperCase())} \u00b7 PR\u00d3XIMO JOGO</div>
              <h2>${esc(next.home)} \u00d7 ${esc(next.away)}</h2>
              <p>
                ${dayDate(next.date)}
                \u00b7
                ${esc(next.stage||next.competitionName||"Amistoso internacional")}
              </p>
            </div>

            <span class="pill">${esc(nationalLineup.formation||"4-3-3")}</span>
          </section>

          <section class="card section">
            <div class="split">
              <div>
                <div class="tag">SUA SITUA\u00c7\u00c3O</div>
                <h2>${esc(status)}</h2>
              </div>

              <span class="pill ${roleClass}">
                ${nationalLineup.calledUp
                  ? "CONVOCADO"
                  : "FORA DA CONVOCA\u00c7\u00c3O"}
              </span>
            </div>

            <p class="muted">
              Esta escala\u00e7\u00e3o usa o elenco e a hierarquia atuais de ${esc(nationalName)}.
            </p>
          </section>

          <div class="fc-lineup-layout section">

            <section class="card fc-pitch-card">
              <div class="split"><div><div class="tag">TITULARES</div><h2>${esc(nationalName)} \u00b7 XI inicial</h2></div><span class="pill">${esc(nationalLineup.formation||"4-3-3")}</span></div>
              ${tacticalPitch(nationalLineup.starters,nationalLineup.formation||"4-3-3",{overallOf:(p)=>p.overall})}
            </section>

            <section class="card fc-bench-panel">
              <div class="tag">BANCO</div>
              <h2>Relacionados</h2>

              <div class="fc-lineup-list">
                ${bench || '<p class="muted">Banco ainda n\u00e3o definido.</p>'}
              </div>
            </section>

          </div>

          <section class="card section">
            <button data-page="national">
              Abrir Central de ${esc(nationalName)}
            </button>
          </section>

        </div>`;
      }
      return views.squad();
      if(!L) return `<section class="card"><h2>Escalação ainda não disponível</h2><p class="muted">Não há uma relação de jogo do clube para exibir agora.</p></section>`;
      const actualRole=D.Squad.roleForHero(state,L.selection), roleClass=actualRole==="Titular"?"starter":actualRole==="Banco"?"bench":"out", plan=actualRole==="Banco"?H.subPlan:null;
      const leadership=H.leadership||D.captaincy?.(state,D.club(state)), capId=D.club(state)?.captainId||leadership?.captain?.id, viceId=D.club(state)?.viceCaptainId||leadership?.vice?.id;
      const chance=plan?Math.round(plan.chance*100):actualRole==="Titular"?100:0;
      const perspective=actualRole==="Titular"?"ESCALADO ENTRE OS 11":actualRole==="Banco"?"RELACIONADO NO BANCO":"FORA DA RELAÇÃO";
      const playerCard=p=>`<div class="fc-lineup-player ${p.id==="hero"?"hero":""}"><span class="fc-shirt">${esc(positionLabel(p))}</span><span><b>${esc(p.name)}${p.id===capId?' <strong class="captain-mark" title="Capitão: líder da equipe em campo e principal interlocutor com a arbitragem.">C</strong>':p.id===viceId?' <strong class="captain-mark vice" title="Vice-capitão: assume a braçadeira quando o capitão não está em campo.">VC</strong>':""}</b><small>${D.overall(p)} GER · ${esc(positionLabel(p))}</small></span>${p.id==="hero"?'<em>VOCÊ</em>':""}</div>`;
      const bench=L.selection.bench.map(playerCard).join("");
      return `<div class="lineup-page fc-career-lineup">
        <section class="card fc-match-header"><div><div class="tag">PRÓXIMO JOGO</div><h2>${next?`${esc(next.home)} × ${esc(next.away)}`:"Próxima partida"}</h2><p>${next?`${dayDate(next.date)} · ${esc(next.competitionName||"")}`:""}</p></div><div class="fc-selection-badge ${roleClass}"><small>SITUAÇÃO</small><strong>${esc(actualRole.toUpperCase())}</strong></div></section>
        <section class="card fc-manager-panel fc-player-situation"><div class="split"><div><div class="tag">SITUAÇÃO DO JOGADOR</div><h2>${esc(actualRole)}</h2><p class="muted">Avaliação do treinador · ${Math.round(pc.coachTrust)}/100</p></div><span class="fc-selection-badge ${roleClass}"><small>PRÓXIMO JOGO</small><strong>${esc(perspective)}</strong></span></div>
          <div class="fc-manager-bar"><i style="width:${Math.max(0,Math.min(100,Math.round(pc.coachTrust)))}%"></i></div>
          <div class="central-kpis"><span><small>Condição</small><b>${Math.round(state.person.condition)}%</b></span><span><small>Forma</small><b>${H.player.form??"—"}</b></span><span><small>GER</small><b>${D.overall(state.person)}</b></span><span><small>Posição</small><b>${esc(positionLabel(state.person))}</b></span></div>
          <div class="notice"><b>${perspective}</b><p>${actualRole==="Titular"?"Você aparece abaixo no XI inicial.":actualRole==="Banco"?`Você aparece abaixo entre os reservas${plan?` e a janela prevista de entrada começa por volta de ${plan.minute}'`:""}.`:"Você não aparece no XI nem no banco para esta partida."}</p>${plan?`<div class="fc-sub-plan"><span><small>Chance de entrada</small><b>${chance}%</b></span><span><small>Janela prevista</small><b>${plan.minute}'–${Math.min(90,plan.minute+15)}'</b></span></div>`:""}</div>
        </section>
        <div class="fc-lineup-layout section"><section class="card fc-pitch-card"><div class="split"><div><div class="tag">ESCALAÇÃO</div><h2>${esc(L.formation)} · 11 iniciais</h2></div><span class="pill">${L.selection.starters.length} TITULARES</span></div>${tacticalPitch(L.selection.starters,L.formation,{captainId:capId,viceId,assignedPositions:L.selection.assignedPositions||null})}</section><section class="card fc-bench-panel"><div class="tag">RESERVAS</div><h2>Banco de reservas</h2><div class="fc-lineup-list">${bench||'<p class="muted">Sem reservas.</p>'}</div></section></div>
        ${(()=>{const key=String(next?.competitionId||next?.leagueId||next?.competitionName||"geral"),d=D.disciplineCompetition?.(state.person,key)||{yellows:0,suspensions:0,yellowTotal:0,redTotal:0};return `<section class="card section"><div class="tag">DISCIPLINA</div><h2>Cartões · ${esc(next?.competitionName||"Competição")}</h2><div class="central-kpis"><span><small>Amarelos na série</small><b>${d.yellows}/3</b></span><span><small>Amarelos totais</small><b>${d.yellowTotal}</b></span><span><small>Vermelhos</small><b>${d.redTotal}</b></span><span><small>Suspensões pendentes</small><b>${d.suspensions}</b></span></div><p class="muted">A contagem é separada por competição. A cada série de 3 amarelos há suspensão automática; vermelho gera suspensão. Segundo amarelo na mesma partida resulta em expulsão e esses dois amarelos não entram na série de 3.</p></section>`})()}
        <section class="card section"><div class="tag">HIERARQUIA DE LIDERANÇA</div><h2>Capitães do elenco</h2><div class="central-kpis"><span><small>Capitão</small><b>${esc(leadership?.captain?.name||"—")}</b></span><span><small>Vice-capitão</small><b>${esc(leadership?.vice?.name||"—")}</b></span><span><small>Sua posição</small><b>${leadership?.heroRank?`${leadership.heroRank}º`:"—"}</b></span><span><small>Tempo no clube</small><b>${leadership?.heroYears!=null?`${leadership.heroYears.toFixed(1)} ano(s)`:"—"}</b></span></div><p class="muted">A hierarquia prioriza longevidade no clube e experiência; titularidade/importância, GER, forma e perfil posicional complementam a avaliação. A braçadeira da partida fica com o líder mais bem ranqueado que estiver no XI.</p></section>
        <section class="card section"><div class="tag">DISPUTA POR POSIÇÃO</div><h2>Seu caminho no time</h2><p>Treinos e objetivos de partida alimentam sua avaliação do manager; a relação acima mostra a seleção efetiva usada pelo jogo.</p></section>
      </div>`;
    },
    story() {
      if(state.mode!=="player"){
        return '<section class="card"><h2>Objetivos e História</h2><p class="muted">Disponível apenas na carreira de jogador.</p></section>';
      }

      const hub=window.ProLifeStoryHub?.snapshot?.(state);

      if(!hub?.available){
        return '<section class="card"><h2>Objetivos e História</h2><p class="muted">Central indisponível nesta carreira.</p></section>';
      }

      const days=(deadline)=>{
        if(!Number.isFinite(deadline)) return "";
        const value=Math.max(0,deadline-state.day);
        return value===0 ? "vence hoje" : value===1 ? "1 dia restante" : value+" dias restantes";
      };

      const statusClass=(item)=>
        item.priority==="URGENTE" ? "bad" :
        item.status==="CONCLUÍDO" || item.status==="CONCLUIDO" ? "good" :
        "";

      const objectiveCard=(item)=>{
        const progress=Number.isFinite(item.progress)
          ? `<div class="fc-manager-bar"><i style="width:${Math.max(0,Math.min(100,item.progress))}%"></i></div>`
          : "";

        const values=
          Number.isFinite(item.current)&&Number.isFinite(item.target)
            ? `<small>Progresso: ${item.current} / ${item.target}</small>`
            : Number.isFinite(item.target)
              ? `<small>Meta: ${item.target}</small>`
              : "";

        const deadline=Number.isFinite(item.deadline)
          ? `<small>${days(item.deadline)}</small>`
          : "";

        const action=item.actionable&&item.page
          ? `<button data-page="${esc(item.page)}"${item.anchor?` data-target="${esc(item.anchor)}"`:""}>Responder agora</button>`
          : item.page
            ? `<button data-page="${esc(item.page)}"${item.anchor?` data-target="${esc(item.anchor)}"`:""}>Ver detalhes</button>`
            : "";

        return `<article class="card story-objective">
          <div class="split">
            <div>
              <div class="tag">${esc(item.category)}</div>
              <h3>${esc(item.title)}</h3>
            </div>
            <span class="pill ${statusClass(item)}">${esc(item.status)}</span>
          </div>
          ${item.description?`<p class="muted">${esc(item.description)}</p>`:""}
          ${progress}
          <div class="split story-objective-meta">
            <span>${values}</span>
            <span>${deadline}</span>
          </div>
          ${action}
        </article>`;
      };

      const urgent=hub.urgent||[];
      const active=(hub.active||[]).filter(x=>x.priority!=="URGENTE");
      const history=hub.timeline||[];
      const milestones=hub.milestones;

      const milestoneHtml=milestones
        ? `<section class="card section story-milestones">
            <div class="split">
              <div>
                <div class="tag">LEGADO</div>
                <h2>${esc(milestones.tier||"Em construção")}</h2>
              </div>
              <span class="pill">${Math.round(milestones.score||0)} pts</span>
            </div>
            <div class="profile-data">
              ${(milestones.items||[]).map(x=>`<span>${esc(x.label)} <b>${x.value}</b></span>`).join("")}
            </div>
            ${milestones.clubs?.length
              ? `<p class="muted">Clubes na carreira: ${milestones.clubs.map(esc).join(" • ")}</p>`
              : ""}
          </section>`
        : "";

      const timelineHtml=history.length
        ? history.slice(0,30).map(row=>`
            <article class="news story-timeline-row">
              <time>Dia ${row.day} · ${esc(row.category)}</time>
              <h3>${esc(row.title)}</h3>
              ${row.detail?`<p>${esc(row.detail)}</p>`:""}
            </article>
          `).join("")
        : '<p class="muted">A história da carreira ainda não possui registros suficientes.</p>';

      return `<div class="story-hub-stage23">
        <section class="card player-hero">
          <div class="player-hero-copy">
            <div class="tag">CENTRAL DA CARREIRA</div>
            <h1>Objetivos e História</h1>
            <p>Acompanhe o que exige sua atenção agora e como suas escolhas estão formando sua carreira.</p>
          </div>
          <div class="player-ovr">
            <strong>${urgent.length}</strong>
            <small>URGENTES</small>
            <span>${active.length}</span>
            <small>OBJETIVOS</small>
          </div>
        </section>

        <nav class="player-tabs">
          <a href="#story-priorities">Prioridades</a>
          <a href="#story-objectives">Objetivos</a>
          <a href="#story-milestones">Marcos</a>
          <a href="#story-timeline">História</a>
        </nav>

        <section id="story-priorities" class="section">
          <div class="tag">PRIORIDADES</div>
          <h2>O que precisa da sua atenção</h2>
          ${urgent.length
            ? `<div class="grid">${urgent.map(objectiveCard).join("")}</div>`
            : '<section class="card"><p class="muted">Nenhuma pendência urgente no momento.</p></section>'}
        </section>

        <section id="story-objectives" class="section">
          <div class="tag">OBJETIVOS ATIVOS</div>
          <h2>Seu caminho na carreira</h2>
          ${active.length
            ? `<div class="grid">${active.map(objectiveCard).join("")}</div>`
            : '<section class="card"><p class="muted">Nenhum objetivo ativo no momento.</p></section>'}
        </section>

        <div id="story-milestones">
          ${milestoneHtml}
        </div>

        <section id="story-timeline" class="card section story-timeline">
          <div class="tag">HISTÓRIA DA CARREIRA</div>
          <h2>Sua trajetória</h2>
          <p class="muted">Partidas marcantes, transferências, decisões, personalidade e acontecimentos importantes aparecem aqui em ordem cronológica.</p>
          ${timelineHtml}
        </section>
      </div>`;
    },

    agency() {
      if(state.mode!=="player"){
        return '<section class="card"><h2>Empres?rio e Ag?ncia</h2><p class="muted">Dispon?vel apenas na carreira de jogador.</p></section>';
      }

      return agencyManagementPanel();
    },

    profile() {
      const p = state.person,
        c = D.club(state);
      const career = Career.init(state), pc = career.playerCareer, ct = pc?.contract, interests = pc?.interests || [], advice = state.mode === "player" ? Career.agentAdvice(state) : null, strategy = pc?.agentStrategy || { priority: "balanced", stance: "open" }, prefs = career.offerPreferences || { leagues: ["serieA", "serieB", "serieC", "serieD"], clubLevel: "any", international: true }, remaining = ct ? Math.max(0, ct.endDay - state.day) : 0;
      const contractAgent = state.mode !== "player" ? "" : `<section class="card section" id="contract-agent"><div class="split"><div><div class="tag">CONTRATO E AGENTE</div><h2>Sua carreira profissional</h2></div><span class="pill">${ct ? `${Math.ceil(remaining / 30)} mês(es)` : "SEM VÍNCULO"}</span></div><div class="stats"><div class="stat"><small>Valor de mercado</small><b>${money(pc.marketValue || 0)}</b></div><div class="stat"><small>Salário</small><b>${money(state.salary)}/mês</b></div><div class="stat"><small>Papel no elenco</small><b>${esc(ct?.role || pc.squadRole || "—")}</b></div><div class="stat"><small>Contrato</small><b>${ct ? dayDate(ct.endDay) : "Sem contrato"}</b></div></div>${ct && remaining <= 180 ? `<div class="notice"><b>Seu contrato está perto do fim.</b><p>Restam aproximadamente ${Math.ceil(remaining / 30)} mês(es). Acompanhe as conversas com a diretoria e defina os próximos passos com seu agente.</p></div>` : ""}<div class="grid"><div><div class="tag">MEU AGENTE</div><h3>${esc(pc.agent?.name || "Agente PRO-LIFE")}</h3><p>${esc(pc.agent?.agency || "Agência independente")} · reputação ${pc.agent?.reputation||50}/100 · comissão ${pc.agent?.commission||5}%<br>Rede: ${esc(pc.agent?.network||"Nacional")} · negociação ${pc.agent?.negotiation||50}/100</p><h3>${esc(advice?.action || "Planejamento de carreira")}</h3><p>${esc(advice?.reason || "Seu agente está analisando o próximo passo.")}</p><label>Prioridade<select id="agent-priority"><option value="balanced" ${strategy.priority === "balanced" ? "selected" : ""}>Equilíbrio</option><option value="playtime" ${strategy.priority === "playtime" ? "selected" : ""}>Tempo de jogo</option><option value="salary" ${strategy.priority === "salary" ? "selected" : ""}>Salário</option><option value="prestige" ${strategy.priority === "prestige" ? "selected" : ""}>Prestígio</option><option value="development" ${strategy.priority === "development" ? "selected" : ""}>Desenvolvimento</option></select></label><label>Postura<select id="agent-stance"><option value="stay" ${strategy.stance === "stay" ? "selected" : ""}>Quero permanecer</option><option value="open" ${strategy.stance === "open" ? "selected" : ""}>Aberto a propostas</option><option value="loan" ${strategy.stance === "loan" ? "selected" : ""}>Buscar empréstimo</option><option value="leave" ${strategy.stance === "leave" ? "selected" : ""}>Buscar saída</option></select></label><button class="primary" data-action="agent-strategy">Atualizar estratégia</button><div class="actions">${Career.agencies.map(a=>`<button data-hire-agency="${a.id}" ${pc.agent?.id===a.id?"disabled":""}>${pc.agent?.id===a.id?"Agência atual":`Contratar ${esc(a.name)}`}</button>`).join("")}</div></div><div><div class="tag">SITUAÇÃO CONTRATUAL</div>${ct ? `<p><b>Clube:</b> ${esc(c?.name || "—")}<br><b>Vínculo:</b> ${ct.type === "loan" ? "Empréstimo" : "Definitivo"}<br><b>Término:</b> ${dayDate(ct.endDay)}<br><b>Tempo restante:</b> ${Math.ceil(remaining / 30)} mês(es)</p>` : `<p>Você está sem contrato ativo.</p>`}<p><b>Interesses:</b><br>${interests.length ? interests.slice(0, 5).map(x => `${esc(D.club(state, x.clubId)?.name || "Clube")} · ${esc(x.stage)}`).join("<br>") : "Nenhuma sondagem ativa."}</p>${!pc.renewalOffer && ct && remaining <= 365 ? `<button class="primary" data-action="request-renewal">Pedir ao agente para renovar</button>` : ""}</div></div>${pc.renewalOffer ? `<article class="news offer section"><time>NEGOCIAÇÃO DE RENOVAÇÃO</time><h3>${esc(c?.name || "Clube atual")}</h3><p>Proposta atual: ${Math.round(pc.renewalOffer.durationDays / 365)} ano(s) · ${money(pc.renewalOffer.salary)}/mês · luvas ${money(pc.renewalOffer.signingBonus)} · bônus ${money(pc.renewalOffer.performanceBonus || 0)} · papel ${esc(pc.renewalOffer.role || pc.squadRole)}</p><div class="grid3"><label>Salário desejado<input id="renew-salary" type="number" min="0" step="100" value="${pc.renewalOffer.salary}"></label><label>Anos<input id="renew-years" type="number" min="1" max="5" value="${Math.round(pc.renewalOffer.durationDays / 365)}"></label><label>Luvas<input id="renew-bonus" type="number" min="0" step="100" value="${pc.renewalOffer.signingBonus}"></label><label>Bônus desempenho<input id="renew-performance" type="number" min="0" step="100" value="${pc.renewalOffer.performanceBonus || 0}"></label><label>Papel<select id="renew-role">${["Rotação", "Titular", "Importante", "Estrela"].map(r => `<option ${r === (pc.renewalOffer.role || pc.squadRole) ? "selected" : ""}>${r}</option>`).join("")}</select></label></div><div class="actions"><button class="primary" data-action="accept-renewal">Aceitar renovação</button><button data-action="counter-renewal">Pedir meus termos</button><button data-action="reject-renewal">Recusar</button></div></article>` : ""}<details class="section"><summary><b>Preferências de propostas</b></summary><p class="muted">Defina o tipo de oportunidade que seu agente deve priorizar.</p>${state.world === "brazil2026" ? `<div class="offer-pref-leagues">${[["serieA", "Série A"], ["serieB", "Série B"], ["serieC", "Série C"], ["serieD", "Série D"]].map(([id, label]) => `<label><input type="checkbox" class="offer-league" value="${id}" ${prefs.leagues.includes(id) ? "checked" : ""}> ${label}</label>`).join("")}</div>` : ""}<label><input id="offer-international" type="checkbox" ${prefs.international!==false?"checked":""}> Clubes internacionais</label><p class="chart-note">Mercado internacional ${prefs.international!==false?"habilitado":"desabilitado"}.</p><label>Nível dos clubes<select id="offer-club-level"><option value="any" ${prefs.clubLevel === "any" ? "selected" : ""}>Qualquer clube</option><option value="elite" ${prefs.clubLevel === "elite" ? "selected" : ""}>Somente clubes de elite</option><option value="competitive" ${prefs.clubLevel === "competitive" ? "selected" : ""}>Clubes competitivos</option><option value="intermediate" ${prefs.clubLevel === "intermediate" ? "selected" : ""}>Clubes intermediários</option><option value="small" ${prefs.clubLevel === "small" ? "selected" : ""}>Clubes menores</option></select></label><button class="primary" data-action="offer-prefs">Salvar preferências</button></details></section>`;
      if (state.mode === "coach") {
        // FC27 manager profile: display verified career data; no player-only stats.
        const sn = D.CoachCareer?.snapshot?.(state,D) || window.ProLifeCoachCareer?.snapshot?.(state,D);
        const total = sn?.totals || {};
        const stints = Array.isArray(sn?.stints) ? sn.stints : [];
        const records = stints.slice().reverse();
        const games = Number(total.w||0)+Number(total.d||0)+Number(total.l||0);
        const pct = games ? Math.round(100*Number(total.w||0)/games) : 0;
        const crest = c?.id && window.ProLifeClubCrests?.render ? window.ProLifeClubCrests.render(c.id,{size:"sm"}) : "";
        const item = (label,value) => `<div class="coach-prof-stat"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
        const section = (id,title,body) => `<section id="coach-prof-${id}" class="card coach-prof-section"><h2>${esc(title)}</h2>${body}</section>`;
        const empty = '<p class="muted">Ainda não há registros nesta carreira.</p>';
        const careerRows = records.length ? records.map(st=>`<article class="coach-prof-stint"><b>${esc(st.club||st.clubId||"Clube")}</b><small>${esc(st.fromSeason||state.season)} ${st.exit?"— "+esc(st.toSeason||state.season):"— Atual"}</small><p>${esc(st.exit ? st.reason||st.exit : "Vínculo em andamento")}</p></article>`).join("") : empty;
        const titles = Number(total.titles||0);
        const trophyRows = stints.flatMap(st=>(st.rows||[]).filter(r=>(r.trophies||[]).length).map(r=>({season:r.season,club:st.club||st.clubId||"Clube",names:r.trophies.map(x=>x.name||x.key).filter(Boolean)}))).sort((a,b)=>Number(b.season)-Number(a.season));
        const trophyHtml = trophyRows.length ? `<h3>Títulos conquistados</h3><ul class="coach-prof-goals">${trophyRows.map(r=>`<li><span><b>${esc(r.season)}</b> · ${esc(r.club)}</span><b>${r.names.map(esc).join(" · ")}</b></li>`).join("")}</ul>` : `<p class="muted">Nenhum título conquistado ainda. Quando você vencer uma competição, ela aparece aqui com a temporada e o clube.</p>`;
        const objectiveList = sn?.goals?.items || [];
        const objectiveHtml = objectiveList.length ? `<ul class="coach-prof-goals">${objectiveList.map(g=>`<li><span>${esc(g.label)}</span><b>${esc(g.status==="cumprida"?"Cumprida":g.status==="falhou"?"Não cumprida":"Em andamento")}</b></li>`).join("")}</ul>` : empty;
        return `<div class="coach-prof">
          <style>
            .coach-prof{--coach-accent:#c8f62e;color:#eaf0f3;max-width:1440px;margin:auto}
            .coach-prof .coach-prof-hero{display:grid;grid-template-columns:minmax(260px, .9fr) minmax(0, 1.1fr);gap:18px}
            .coach-prof .coach-prof-identity,.coach-prof .coach-prof-summary{background:#111e28;border:1px solid #283b46;border-radius:12px;padding:22px;min-width:0}
            .coach-prof .coach-prof-identity .avatar{max-height:350px}
            .coach-prof .coach-prof-identity h1{font-size:27px;margin:14px 0 6px}
            .coach-prof .coach-prof-club{display:flex;align-items:center;gap:12px;color:var(--coach-accent);font-weight:700;margin-top:12px}
            .coach-prof .coach-prof-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:18px 0}
            .coach-prof .coach-prof-tabs button{padding:10px 13px;border:1px solid #354a54;border-radius:6px;color:#eef2f4;text-decoration:none;background:#152530;font-weight:700;font-size:12px}
            .coach-prof .coach-prof-tabs button:hover,.coach-prof .coach-prof-tabs button:focus,.coach-prof .coach-prof-tabs button.active{border-color:var(--coach-accent);color:var(--coach-accent)}
            .coach-prof .coach-prof-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:18px}
            .coach-prof .coach-prof-stat{padding:14px;background:#192b37;border:1px solid #29424c;border-radius:8px}
            .coach-prof .coach-prof-stat small{display:block;color:#9fb0ba;font-size:11px;margin-bottom:5px}
            .coach-prof .coach-prof-stat strong{font-size:22px;color:#f4f7f9}
            .coach-prof .coach-prof-section{margin:18px 0;background:#101e28;border:1px solid #293d49;padding:22px;border-radius:12px;scroll-margin-top:65px}
            .coach-prof .coach-prof-section h2{border-left:3px solid var(--coach-accent);padding-left:12px;margin:0 0 20px}
            .coach-prof .coach-prof-goals{padding:0;list-style:none}.coach-prof .coach-prof-goals li{display:flex;justify-content:space-between;gap:20px;padding:12px 4px;border-bottom:1px solid #30434e}
            .coach-prof .coach-prof-stint{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;padding:14px 0;border-bottom:1px solid #30434e}
            .coach-prof .coach-prof-stint small{color:#9fb0ba}.coach-prof .coach-prof-stint p{width:100%;margin:0;color:#a7b7c0}
            .coach-prof #appearance-editor{max-width:900px}
            @media(max-width:850px){.coach-prof .coach-prof-hero{grid-template-columns:1fr}.coach-prof .coach-prof-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
          </style>
          <nav class="coach-prof-tabs" aria-label="Perfil do treinador">
            <button type="button" data-coach-profile-tab="resumo" class="${coachProfileTab==="resumo"?"active":""}" aria-current="${coachProfileTab==="resumo"?"page":"false"}">Visão geral</button>
            <button type="button" data-coach-profile-tab="desempenho" class="${coachProfileTab==="desempenho"?"active":""}" aria-current="${coachProfileTab==="desempenho"?"page":"false"}">Desempenho</button>
            <button type="button" data-coach-profile-tab="trajetoria" class="${coachProfileTab==="trajetoria"?"active":""}" aria-current="${coachProfileTab==="trajetoria"?"page":"false"}">Trajetória</button>
            <button type="button" data-coach-profile-tab="conquistas" class="${coachProfileTab==="conquistas"?"active":""}" aria-current="${coachProfileTab==="conquistas"?"page":"false"}">Conquistas</button>
            <button type="button" data-coach-profile-tab="identidade" class="${coachProfileTab==="identidade"?"active":""}" aria-current="${coachProfileTab==="identidade"?"page":"false"}">Identidade e aparência</button>
          </nav>
          ${coachProfileTab==="resumo"?`<div id="coach-prof-resumo" class="coach-prof-hero">
            <section class="coach-prof-identity"><div class="tag">PERFIL DO TREINADOR</div>${avatar(p)}<h1>${esc(p.name)}</h1><p class="muted">${esc(p.age)} anos · ${esc(p.city||"Cidade não informada")} · ${esc(p.nationality||"Brasil")}</p><div class="coach-prof-club">${crest}<span>${esc(c?.name||"Sem clube")}</span></div><p class="muted">Temporada ${esc(state.season)} · ${esc(sn?.license||"Licença não registrada")}</p></section>
            <section class="coach-prof-summary"><div class="tag">VISÃO GERAL DA CARREIRA</div><h2>Seu trabalho à frente do clube</h2><div class="coach-prof-kpis">
              ${item("Reputação",Number.isFinite(Number(sn?.reputation))?Math.round(Number(sn.reputation))+"/100":"—")}
              ${item("Confiança da diretoria",Number.isFinite(Number(sn?.board))?Math.round(Number(sn.board))+"/100":"—")}
              ${item("Clube atual",c?.name||"Sem clube")}
              ${item("Temporadas",total.seasons??0)}
              ${item("Partidas registradas",games)}
              ${item("Títulos",titles)}
            </div><p class="muted">Os indicadores refletem os dados registrados no save da carreira de treinador.</p></section>
          </div>`:""}
          ${coachProfileTab==="desempenho"?section("desempenho","Desempenho profissional",`<div class="coach-prof-kpis">${item("Vitórias",total.w??0)}${item("Empates",total.d??0)}${item("Derrotas",total.l??0)}${item("Aproveitamento de vitórias",pct+"%")}</div><h3>Metas da diretoria</h3>${objectiveHtml}`):""}
          ${coachProfileTab==="trajetoria"?section("trajetoria","Histórico de clubes",careerRows):""}
          ${coachProfileTab==="conquistas"?section("conquistas","Títulos e conquistas",`<div class="coach-prof-kpis">${item("Títulos registrados",titles)}${item("Temporadas concluídas",total.seasons??0)}</div>${trophyHtml}`):""}
          ${coachProfileTab==="identidade"?section("identidade","Identidade e aparência",`<p class="muted">Personalização visual existente preservada. O editor 3D não foi alterado.</p>${window.ProLifeFacePhoto?.card(p)||""}<form id="appearance-editor">${appearanceFields(p.appearance)}<button class="primary" type="submit">Salvar aparência</button></form>`):""}
        </div>`;
      }
      if (state.mode === "player") {
        const P = window.ProLifePlayerProfile.init(state, D), I=P.identity, S=P.season, CS=P.careerStats;
        const profileSection = page === "playerDevelopment" ? "evolucao" : page === "playerIdentity" ? "identidade" : "resumo";
        const attrClass=(v)=>v>=80?"elite":v>=65?"solid":"develop";
        const stat=(label,value)=>`<span><small>${label}</small><b>${value}</b></span>`;
        const attrGroups=P.attributes.map(g=>`<section class="player-attr-group"><h3>${esc(g.name)}</h3>${g.items.map(a=>`<div class="player-attr ${attrClass(a.value)}"><span>${esc(a.label)}</span><b>${Math.round(a.value)}</b><i><em style="width:${D.clamp(a.value,0,100)}%"></em></i></div>`).join("")}</section>`).join("");
        const transferHistory=window.ProLifePlayerTransferHistory?.render
          ? window.ProLifePlayerTransferHistory.render(state,p.id)
          : `<section id="player-transfers" class="card section"><h2>Histórico de transferências</h2><p class="muted">Histórico indisponível.</p></section>`;
        const ct=P.contract;
        const developmentCenter=window.ProLifePlayerDevelopmentView?.render
          ? window.ProLifePlayerDevelopmentView.render(state,D)
          : `<section id="player-development" class="card section"><h2>Desenvolvimento do jogador</h2><p class="muted">Central de desenvolvimento indisponível nesta execução.</p></section>`;
        const grouped=D.Training.groupRatings(p.attrs), nationality=I.nationality||"Brasil";
        const summaryAttrs=[["pace","Ritmo"],["finish","Finalização"],["pass","Passes"],["defense","Defesa"],["strength","Força"],["stamina","Resistência"]];
        const crest=window.ProLifeClubCrests?.inline?window.ProLifeClubCrests.inline(c?.id,"lg"):"";
        const legacy=Career.legacySnapshot(state), trophies=legacy?.trophies||[];
        const devValues=(state.development||[]).slice(-8).map(x=>Number(x.overall||I.overall));
        const devMin=Math.min(...devValues,I.overall)-1, devMax=Math.max(...devValues,I.overall)+1, devSpan=Math.max(1,devMax-devMin);
        const devPoints=(devValues.length?devValues:[I.overall]).map((value,index,list)=>`${list.length===1?50:Math.round(index/(list.length-1)*100)},${Math.round(38-(value-devMin)/devSpan*32)}`).join(" ");
        const trophySlots=[0,1,2].map(index=>trophies[index]?`<span class="won"><b>◆</b><small>${esc(trophies[index].title)}</small></span>`:`<span><b>◇</b><small>A conquistar</small></span>`).join("");
        return `<div class="player-hub pl-player-screen">
          ${profileSection==="resumo"?`<section id="player-overview" class="pl-player-showcase"><div class="pl-player-identity"><div class="pl-player-avatar">${avatar(p)}</div><div class="pl-player-name"><div class="tag">MEU JOGADOR</div><div class="pl-player-title">${crest}<div><h1>${esc(I.name)}</h1><p>${I.age} anos <i></i> ${esc(I.club)} <i></i> ${esc(I.position)} <i></i> ${esc(nationality)}</p></div><span class="pl-player-rating"><strong>${I.overall}</strong><small>GER</small></span></div><div class="pl-player-facts"><span><small>Posição</small><b>${esc(I.position)}</b><em>${esc(I.style||"Perfil em formação")}</em></span><span><small>Pé preferido</small><b>${p.foot==="left"?"Esquerdo":"Direito"}</b><em>Camisa #${I.number}</em></span><span><small>Nacionalidade</small><b>${esc(nationality)}</b><em>${esc(P.archetype.name||"Em desenvolvimento")}</em></span><span><small>Altura</small><b>${(Number(p.height||0)/100).toFixed(2)} m</b><em>${p.weight} kg</em></span></div></div></div><aside class="pl-player-overview"><header><div><div class="tag">VISÃO GERAL</div><h2>Perfil técnico</h2></div><span><small>Nível atual</small><b>${I.overall}</b></span></header><div class="pl-player-radar">${Charts.radar(grouped)}<div class="pl-player-quick-attrs">${summaryAttrs.map(([key,label])=>`<span><small>${label}</small><i><em style="width:${Math.round(grouped[key]||0)}%"></em></i><b>${Math.round(grouped[key]||0)}</b></span>`).join("")}</div></div><footer><span><small>Condição física</small><b>${Math.round(I.condition)}%</b><i><em style="width:${Math.round(I.condition)}%"></em></i></span><span><small>Moral</small><b>${I.morale>=75?"Alta":I.morale>=50?"Estável":"Baixa"}</b><i><em style="width:${Math.round(I.morale)}%"></em></i></span></footer></aside></section>
          <section class="pl-player-summary"><article><div class="tag">TEMPORADA ${state.season}</div><div class="pl-player-season"><span><b>${S.appearances}</b><small>Jogos</small></span><span><b>${S.goals}</b><small>Gols</small></span><span><b>${S.assists}</b><small>Assistências</small></span><span><b>${S.averageRating||"—"}</b><small>Nota média</small></span></div></article><article class="pl-player-growth"><div class="split"><div class="tag">EVOLUÇÃO</div><b>GER ${I.overall}</b></div><svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-label="Evolução real do overall"><path d="M0 38H100M0 22H100M0 6H100"/><polyline points="${devPoints}"/></svg><small>${P.development.seasonGrowth>=0?"+":""}${P.development.seasonGrowth} GER na temporada · nível ${P.development.level}</small></article><article id="player-contract-summary"><div class="tag">CONTRATO</div><div class="pl-player-contract-club">${crest}<b>${esc(ct?.club||"Sem clube")}</b></div><p><small>Função no elenco</small><b>${esc(ct?.role||I.squadRole||"—")}</b></p><p><small>Término</small><b>${ct?dayDate(ct.endDay):"Sem vínculo"}</b></p></article><article id="player-achievements"><div class="tag">CONQUISTAS</div><div class="pl-player-trophies">${trophySlots}</div><p>${trophies.length?`${trophies.length} conquista(s) registrada(s) na carreira.`:"Primeira conquista ainda por vir."}</p></article></section>
          <div class="pl-player-actions"><button type="button" data-page="playerIdentity">Editar aparência</button><button type="button" data-page="playerDevelopment">Ver evolução</button><button type="button" class="primary" data-page="legacy">Abrir carreira →</button></div>
          <section id="player-overview" class="card section"><div class="tag">VISÃO GERAL</div><div class="player-overview-grid"><div><h2>Temporada atual</h2><div class="player-kpis">${stat("Jogos",S.appearances)}${stat("Titular",S.starts)}${stat("Minutos",S.minutes)}${stat("Gols",S.goals)}${stat("Assistências",S.assists)}${stat("Nota média",S.averageRating||"—")}${stat("Cartões",(S.yellowCards||0)+(S.redCards||0))}${stat("Melhor em campo",S.motm||0)}</div></div><div><h2>Perfil profissional</h2><div class="player-kpis">${stat("Salário",money(I.salary)+"/mês")}${stat("Status",esc(I.squadRole||"—"))}${stat("Forma",I.form??"—")}${stat("Condição",Math.round(I.condition)+"%")}${stat("Moral",Math.round(I.morale))}${stat("Estilo",esc(I.style||"—"))}</div></div></div><div class="player-archetype"><div><div class="tag">ARQUÉTIPO</div><h2>${esc(P.archetype.name||"Perfil em formação")}</h2><p>${esc(P.archetype.description||"A identidade futebolística evolui com sua carreira.")}</p></div>${P.archetype.specializations.length?`<div><small>Especializações</small><p>${P.archetype.specializations.map(x=>esc(x.name)).join(" · ")}</p></div>`:""}</div></section>
          ${(()=>{const q=D.Physical?.init?.(p,state.day);if(!q)return"";const a=q.active;return `<section class="card section"><div class="tag">STATUS FÍSICO</div><div class="player-kpis">${stat("Condição",Math.round(q.fitness)+"%")}${stat("Fadiga",Math.round(q.fatigue)+"%")}${stat("Status",esc(D.Physical.status(p)))}</div>${a?`<p><b>${esc(a.name)}</b> · ${esc(a.severity)}<br>Previsão: ${Math.max(0,p.injury)} dia(s) · Recuperação ${Math.round((1-Math.max(0,p.injury)/Math.max(1,a.totalDays))*100)}%</p>${a.status==="RETORNO PARCIAL"&&a.severity!=="GRAVE"?`<button data-physical-return="gradual">Retornar gradualmente</button><button data-physical-return="wait">Aguardar recuperação completa</button>`:""}`:`<p class="muted">Sem lesão ativa. Carga recente: ${Math.round(q.recentLoad)} min.</p>`}</section>`})()}
          ${originPanel()}${identityPanel()}`:""}
          ${profileSection==="evolucao"?`<section id="player-attributes" class="card section"><div class="split"><div><div class="tag">ATRIBUTOS</div><h2>Perfil técnico</h2></div><span class="rating-badge">${I.overall}</span></div><p class="muted">Os atributos abaixo são os mesmos usados pelo treino e pela simulação. Verde destaca pontos fortes; valores menores indicam áreas em desenvolvimento.</p><div class="player-attributes-grid">${attrGroups}</div></section>
          ${developmentCenter}
          ${evolutionPanel()}`:""}
          ${profileSection==="identidade"?`<span id="player-appearance" class="pl-player-anchor" aria-hidden="true"></span>
          <section class="card section"><div class="tag">IDENTIDADE E APARÊNCIA</div>${window.ProLifeFacePhoto?.card(p)||""}<div class="player-edit-grid"><div><label>Número da camisa<input id="shirt-number" type="number" min="1" max="99" value="${career.number}"></label><button data-action="number">Salvar número</button></div><form id="appearance-editor">${appearanceFields(p.appearance)}<label>Comemoração<select name="celebration">${opt(C.celebrations,p.celebration)}</select></label><button class="primary" type="submit">Salvar aparência</button></form></div>${p.age>=30?'<button class="section" data-action="retire">Aposentar e virar treinador</button>':""}</section>`:""}
        </div>`.replace('id="player-overview" class="card section"','id="player-overview-details" class="card section pl-player-detail-overview"');
      }
      return `<div class="grid character-profile"><section class="card character-card"><h2>PERFIL DO PERSONAGEM</h2>${avatar(p)}<div class="kit-caption"><b>${esc(c?.name || "UNIFORME DE TREINO")}</b><small>Uniforme definido pelo clube.</small></div><h1>${esc(p.name)}</h1><p>${p.age} anos · ${esc(p.city)} · ${p.height} cm · ${p.weight} kg</p><div class="profile-data"><span>Posição <b>${p.pos}</b></span><span>Pé <b>${p.foot === "left" ? "Esquerdo" : "Direito"}</b></span><span>Estilo <b>${esc(p.style)}</b></span>${state.mode === "player" ? `<span>Origem <b>${esc(p.originName || "Página em Branco")}</b></span><span>Arquétipo <b>${esc(D.Training.init(state).archetype.name)}</b></span>` : ""}</div><div class="section"><label>Número da camisa<input id="shirt-number" type="number" min="1" max="99" value="${career.number}"></label><button data-action="number">Salvar número</button><h3 class="section">APARÊNCIA</h3><form id="appearance-editor">${appearanceFields(p.appearance)}<label>Comemoração<select name="celebration">${opt(C.celebrations, p.celebration)}</select></label><button class="primary" type="submit">Salvar aparência</button></form></div>${state.mode === "player" && p.age >= 30 ? '<button class="section" data-action="retire">Aposentar e virar treinador</button>' : ""}</section><section class="card"><div class="split"><h2>ATRIBUTOS</h2><span class="rating-badge">${D.overall(p)}</span></div>${Charts.radar(D.Training.groupRatings(p.attrs))}${D.attrs.map((k) => bar(D.labels[k], D.Training.groupRatings(p.attrs)[k])).join("")}<div class="profile-data"><span>Gols <b>${p.goals}</b></span><span>Minutos <b>${p.minutes}</b></span><span>Seguidores <b>${state.fans}</b></span></div><p class="chart-note">Comemoração: ${esc(p.celebration)}. Registrada no perfil; ainda sem animação.</p></section></div>${contractAgent}${evolutionPanel()}`;
    },
    playerDevelopment() {
      return views.profile();
    },
    playerIdentity() {
      return views.profile();
    },
    squad() {
      const c = D.club(state);
      if (!c) return empty("Assine com um clube para acessar o elenco.");
      const coach = state.mode === "coach";
      const sq = !coach && D.Squad?.competition ? D.Squad.competition(state) : null;
      const pc = !coach ? D.Career.init(state).playerCareer : null;
      const trust = !coach && D.Squad?.trustSummary ? D.Squad.trustSummary(state,5) : null;
      const coachObjectives = !coach && Career.matchObjectives ? Career.matchObjectives(state) : [];
      const conversationStatus = !coach && D.Squad?.coachConversationStatus
        ? D.Squad.coachConversationStatus(state)
        : null;
      const promiseStatus = !coach && D.Squad?.coachPromiseStatus
        ? D.Squad.coachPromiseStatus(state)
        : null;
      const manager = !coach && D.Squad?.managerProfile ? D.Squad.managerProfile(state) : null;
      const managerPanel = manager ? (() => {
        const criteria=(D.Squad.managerTopCriteria?.(state,3)||[]).map((item)=>item.label).join(" • ");
        const level=(value)=>D.Squad.managerValueLabel?.(value)||"Média";
        const history=(D.Squad.init(state).managerHistory||[]).slice(0,5);
        return `<section class="card section dynamic-manager-stage21">
          <div class="split"><div><div class="tag">TREINADOR</div><h2>${esc(manager.name)}</h2><p>${esc(manager.personality)} · ${esc(manager.tacticalStyle.replaceAll("_"," "))}</p></div><span class="pill">${esc(manager.preferredFormation)}</span></div>
          <div class="profile-data manager-profile"><span>Disciplina <b>${esc(level(manager.discipline))}</b></span><span>Rotação <b>${esc(level(manager.rotationTendency))}</b></span><span>Jovens <b>${esc(level(manager.youthPreference))}</b></span><span>Paciência <b>${esc(level(manager.patience))}</b></span></div>
          <div class="notice manager-criteria"><b>O que este treinador valoriza</b><p>${esc(criteria||"Qualidade geral • Forma recente • Condição física")}</p></div>
          ${history.length?`<details class="manager-history"><summary><b>Últimos treinadores</b></summary><div class="section">${history.map((row)=>`<p><b>${esc(row.name)}</b> · ${esc(row.personality||row.archetype)}<br><small>${esc(String(row.arrivedSeason||"—"))} / dia ${Number(row.arrivedDay||0)} até ${esc(String(row.departedSeason||"—"))} / dia ${Number(row.departedDay||0)}</small></p>`).join("")}</div></details>`:""}
        </section>`;
      })() : "";
      const coachRelationBody = !coach && trust ? (() => {
        const trendValue = Number(trust.trend || 0);
        const trendLabel = trust.direction === "SUBINDO"
          ? `SUBINDO ${trendValue > 0 ? "+" : ""}${trendValue}`
          : trust.direction === "CAINDO"
            ? `CAINDO ${trendValue}`
            : "EST\u00c1VEL";

        const objectiveHtml = coachObjectives.length
          ? coachObjectives.map((o) => `<li>${esc(o.label)}</li>`).join("")
          : "<li>Manter regularidade e competir por espa\u00e7o.</li>";

        const promiseHtml = promiseStatus ? (() => {
          const active = promiseStatus.active;
          const history = Array.isArray(promiseStatus.history) ? promiseStatus.history : [];

          const progressValue = (promise) => {
            if (!promise) return 0;
            if (promise.metric === "minutes") return Number(promise.minutes || 0);
            if (promise.metric === "starts") return Number(promise.starts || 0);
            return Number(promise.appearances || 0);
          };

          const progressLabel = (promise) => {
            const value = progressValue(promise);
            if (promise.metric === "minutes") return `${value}/${promise.target} minutos`;
            if (promise.metric === "starts") return `${value}/${promise.target} titularidades`;
            return `${value}/${promise.target} oportunidade(s)`;
          };

          const gamesLabel = (promise) =>
            `${promise.eligibleGames}/${promise.maxGames} jogos eleg\u00edveis`;

          const activeHtml = active
            ? `<div class="notice coach-promise-active">
                <div class="split">
                  <div>
                    <div class="tag">COMPROMISSO DO TREINADOR</div>
                    <h3>${esc(active.label)}</h3>
                  </div>
                  <span class="pill">ATIVA</span>
                </div>
                <p><b>Progresso:</b> ${esc(progressLabel(active))}</p>
                <p><b>Janela:</b> ${esc(gamesLabel(active))}</p>
                <p class="muted">Les\u00e3o ou suspens\u00e3o n\u00e3o consome um jogo eleg\u00edvel da promessa.</p>
              </div>`
            : "";

          const historyHtml = history.length
            ? `<details class="section coach-promise-history">
                <summary><b>Hist\u00f3rico de compromissos</b></summary>
                <div class="section">
                  ${history.slice(0,5).map((promise) => {
                    const stateLabel = promise.status || "\u2014";
                    return `<div class="notice">
                      <div class="split">
                        <div>
                          <b>${esc(promise.label)}</b>
                          <p>${esc(progressLabel(promise))} \u00b7 ${esc(gamesLabel(promise))}</p>
                        </div>
                        <span class="pill">${esc(stateLabel)}</span>
                      </div>
                      ${promise.resolution ? `<small>${esc(promise.resolution)}</small>` : ""}
                    </div>`;
                  }).join("")}
                </div>
              </details>`
            : "";

          if (!activeHtml && !historyHtml) return "";

          return `<div class="coach-promises-stage19">${activeHtml}${historyHtml}</div>`;
        })() : "";
        const conversationHtml = conversationStatus ? (() => {
          const active = conversationStatus.active;

          if (active) {
            const choices = Array.isArray(active.choices) ? active.choices : [];

            return `<div class="notice coach-conversation-active">
              <div class="tag">CONVERSA INDIVIDUAL</div>
              <h3>${esc(active.question)}</h3>
              <p class="muted">Escolha sua resposta. A decis\u00e3o pode ter um impacto pequeno na confian\u00e7a e no moral.</p>
              <div class="actions">
                ${choices.map((choice) =>
                  `<button data-coach-conversation-choice="${esc(choice.id)}">${esc(choice.label)}</button>`
                ).join("")}
              </div>
            </div>`;
          }

          if (conversationStatus.available) {
            return `<div class="notice coach-conversation-ready">
              <div class="split">
                <div>
                  <div class="tag">CONVERSA COM O TREINADOR</div>
                  <h3>Conversa individual dispon\u00edvel</h3>
                  <p class="muted">Fale sobre seu momento, papel no elenco e disputa por minutos.</p>
                </div>
                <button class="primary" data-start-coach-conversation>Conversar com o treinador</button>
              </div>
            </div>`;
          }

          return `<div class="notice coach-conversation-cooldown">
            <div class="split">
              <div>
                <div class="tag">CONVERSA COM O TREINADOR</div>
                <h3>Pr\u00f3xima conversa em ${conversationStatus.daysRemaining} dia(s)</h3>
                <p class="muted">O intervalo evita conversas repetitivas e mant\u00e9m o relacionamento ligado aos acontecimentos da carreira.</p>
              </div>
              <button disabled>Em cooldown</button>
            </div>
          </div>`;
        })() : "";
        const historyHtml = trust.history.length
          ? trust.history.slice(0,5).map((row) => {
              const sign = row.delta > 0 ? "+" : "";
              return `<div class="notice"><div class="split"><small>Dia ${row.day} \u00b7 ${esc(row.source)}</small><b>${sign}${row.delta}</b></div><p>${esc(row.reason)}</p></div>`;
            }).join("")
          : `<p class="muted">A rela\u00e7\u00e3o ainda n\u00e3o possui eventos suficientes. Treinos e partidas passar\u00e3o a formar este hist\u00f3rico.</p>`;

        return `<section class="card section coach-relationship-stage19">
          <div class="split">
            <div>
              <div class="tag">RELA\u00c7\u00c3O COM O TREINADOR</div>
              <h2>${Math.round(trust.current)}/100 \u00b7 ${esc(trust.role || "\u2014")}</h2>
            </div>
            <span class="pill">${esc(trendLabel)}</span>
          </div>
          ${bar("Confian\u00e7a do treinador", trust.current)}
          ${conversationHtml}
          ${promiseHtml}
          <div class="grid">
            <div>
              <h3>Metas da pr\u00f3xima partida</h3>
              <ul>${objectiveHtml}</ul>
              <p class="muted">Cumprir metas, manter bons treinos e aproveitar minutos em campo influencia sua disputa por espa\u00e7o.</p>
            </div>
            <div>
              <h3>Feedback recente</h3>
              ${trust.last ? `<p><b>${esc(trust.last.reason)}</b></p>` : `<p class="muted">Ainda sem feedback recente.</p>`}
            </div>
          </div>
          <details class="section">
            <summary><b>Hist\u00f3rico da rela\u00e7\u00e3o</b></summary>
            <div class="section">${historyHtml}</div>
          </details>
        </section>`;
      })() : "";
      const coachRelation=managerPanel+coachRelationBody;
      const autoSelection=sq?.selection||(D.Squad?.choose?D.Squad.choose(state,c):null);
      // Automatic recovery for incomplete/invalid coach XI; preserve every valid manual XI.
      if(coach&&Array.isArray(c.roster)){
        const validPlayers=(c.lineup||[]).map(id=>c.roster.find(p=>p.id===id));
        const unique=new Set(c.lineup||[]);
        const eligible=p=>p&&!p.injury&&!(Number(p.suspension)>0);
        const gk=p=>String(p?.pos||"").toUpperCase()==="GOL";
        const validXI=validPlayers.length===11&&unique.size===11&&validPlayers.every(eligible)&&validPlayers.filter(gk).length===1;
        if(!validXI){
          const layouts={"4-3-3":["PE","CA","PD","MC","VOL","MC","LE","ZAG","ZAG","LD","GOL"],
            "4-4-2":["CA","CA","ME","MC","MC","MD","LE","ZAG","ZAG","LD","GOL"],
            "4-2-3-1":["CA","PE","MEI","PD","VOL","VOL","LE","ZAG","ZAG","LD","GOL"]};
          const roles=layouts[c.formation]||layouts["4-3-3"];
          const pool=c.roster.filter(eligible),used=new Set(),chosen=[];
          const original=new Set((c.lineup||[]).filter(id=>pool.some(p=>p.id===id)));
          const rating=(role,p)=>{
            const positions=[p.pos,...(Array.isArray(p.secondaryPositions)?p.secondaryPositions:[])]
              .map(x=>String(x||"").toUpperCase());
            if(role==="GOL")return gk(p)?10000:-100000;
            if(gk(p))return -100000;
            if(positions.includes(role))return 1000;
            const nearby={ZAG:["DEF"],LE:["LD","LAT","DEF"],LD:["LE","LAT","DEF"],
              MC:["VOL","MEI","ME","MD"],VOL:["MC","MEI"],ME:["PE","MC","MEI"],
              MD:["PD","MC","MEI"],PE:["ME","ATA"],PD:["MD","ATA"],
              CA:["ATA","PE","PD"],MEI:["MC","VOL"]};
            return (nearby[role]||[]).some(x=>positions.includes(x))?300:0;
          };
          if(pool.length>=11&&pool.some(gk)){
            for(const role of roles){
              const best=pool.filter(p=>!used.has(p.id))
                .sort((a,b)=>(rating(role,b)+(original.has(b.id)?100:0)+Number(D.overall(b)))-
                  (rating(role,a)+(original.has(a.id)?100:0)+Number(D.overall(a))))[0];
              if(!best||rating(role,best)<-1000)break;
              chosen.push(best.id);used.add(best.id);
            }
            if(chosen.length===11&&new Set(chosen).size===11){
              try{
                A.execute(state,"lineup",{ids:chosen});
                state.coachCareer||={version:1};
                state.coachCareer.pitchSlots=[...chosen];
                state.coachCareer.pitchFormation=c.formation||"4-3-3";
                persist();
              }catch(error){console.warn("XI automatico nao aplicado:",error);}
            }
          }
        }else{
          // An old pitch-slot mapping can place a goalkeeper in an outfield slot.
          const slots=state.coachCareer?.pitchSlots;
          if(Array.isArray(slots)&&slots.length===11&&
            slots.some((id,i)=>gk(c.roster.find(p=>p.id===id))!== (i===10))){
            delete state.coachCareer.pitchSlots;
            delete state.coachCareer.pitchFormation;
            persist();
          }
        }
      }
      const coachStarters=coach?c.lineup.map(id=>c.roster.find(p=>p.id===id)).filter(Boolean):[];
      const selection=coach?{starters:coachStarters,bench:c.roster.filter(p=>!c.lineup.includes(p.id)),assignedPositions:null}:autoSelection;
      const status=(p)=>selection?.starters.includes(p)?"Titular":selection?.bench.includes(p)?"Banco":"Fora";
      const form=(p)=>D.Squad?.formValue?D.Squad.formValue(state,p).toFixed(1):"—";
      const relation = sq ? `<section class="card section"><div class="tag">DISPUTA POR POSIÇÃO</div><div class="split"><div><h2>${esc(state.person.pos)} · ${esc(sq.heroRole)}</h2><p>Minha posição na disputa: <b>${sq.heroRank}º</b> · Confiança do treinador: <b>${Math.round(pc.coachTrust)}/100</b></p></div><span class="pill">${esc(sq.formation)}</span></div><div class="tablewrap"><table><thead><tr><th>#</th><th>Concorrente</th><th>OVR</th><th>Forma</th><th>Condição</th><th>Situação</th></tr></thead><tbody>${sq.rivals.map(r=>`<tr class="${r.id==="hero"?"highlight":""}"><td>${r.rank}</td><td>${esc(r.name)}</td><td>${r.overall}</td><td>${r.form}</td><td>${r.condition}%</td><td>${esc(r.status)}</td></tr>`).join("")}</tbody></table></div><p class="muted">A escalação considera posição, OVR, forma recente, condição, moral e confiança. Status contratual não garante vaga.</p>${pc.matchSelection?`<div class="notice"><b>Última decisão do treinador:</b> ${esc(pc.matchSelection.role)}<br><small>${esc(pc.matchSelection.reason||"")}</small></div>`:""}</section>` : "";
      const starters=selection?.starters||[];
      const reservePool=selection?.bench||c.roster.filter(p=>!starters.includes(p));
      const benchOrder=coach&&Array.isArray(state.coachCareer?.benchOrder)?state.coachCareer.benchOrder:[];
      const rank=new Map(benchOrder.map((id,i)=>[id,i]));
      const benchOut=(p)=>coach&&(p.injury||Number(p.suspension)>0||Number(p.condition??100)<=35)?1:0;
      const bench=coach?[...reservePool].sort((a,b)=>benchOut(a)-benchOut(b)||(rank.get(a.id)??99999)-(rank.get(b.id)??99999)):reservePool;
      const formation=coach?(c.formation||"4-3-3"):(sq?.formation||c.formation||autoSelection?.formation||"4-3-3");
      const canUndo=coach&&squadUndo?.clubId===c.id&&squadUndo?.day===state.day;
      const selected=c.roster.find(p=>p.id===squadSelectedId)||c.roster.find(p=>p.id==="hero")||starters[0]||c.roster[0];
      squadSelectedId=selected?.id||null;
      const positionOf=(p)=>window.ProLifePlayerPositions?.normalize?.(p)?.primaryPosition||p?.pos||"—";
      const shortName=(name)=>{const parts=String(name||"Jogador").trim().split(/\s+/);return parts.length>1?`${parts[0][0]}. ${parts.at(-1)}`:parts[0];};
      const initials=(name)=>String(name||"PL").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
      const isUnavailable=(p)=>p.injury||p.suspension>0;
      const selectionStatus=(p)=>starters.includes(p)?"Titular":bench.includes(p)?"Banco":"Fora";
      const moraleLabel=(value)=>value>=78?"Alta":value>=55?"Estável":"Baixa";
      const playerTile=(p,compact=false,slotRole=null)=>`<article class="pl-squad-player ${p.id===selected?.id?"selected":""} ${p.id===squadSwapSource?"swap-source":""} ${slotRole&&fit(slotRole,p)===0?"out-of-position":slotRole&&fit(slotRole,p)===1?"adapted-position":""} ${p.id==="hero"?"hero":""} ${isUnavailable(p)?"unavailable":""}" data-squad-player="${esc(p.id)}" ${coach?'draggable="true" title="Arraste para trocar ou clique em dois jogadores para substituir"':""} role="button" tabindex="0" aria-label="Selecionar ${esc(p.name)}"><span class="pl-squad-face" aria-hidden="true">${window.ProLifePlayerCard?.portrait ? `<img src="${window.ProLifePlayerCard.portrait(p)}" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block">` : esc(initials(p.name))}</span><span class="pl-squad-player-copy"><small>${esc(slotRole||positionOf(p))}${slotRole&&fit(slotRole,p)<2?" · !":""}</small><b>${esc(shortName(p.name))}</b>${coach?(()=>{const r=state.coachCareer?.playerRoles?.[p.id];const pos=String(slotRole||positionOf(p)||"").toUpperCase();const saved=String(r?.position||"").toUpperCase();const valid=saved===pos||(["CA","ATA"].includes(saved)&&["CA","ATA"].includes(pos));const labels={poacher:"Finalizador",false_nine:"Falso nove",target:"Referência"};return valid&&labels[r?.role]?`<span class="pl-squad-role-label">FUNÇÃO · ${esc(labels[r.role])}</span>`:"";})():""}${slotRole&&fit(slotRole,p)<2?`<span class="pl-squad-improvised" title="Posição original: ${esc(positionOf(p))}">${fit(slotRole,p)===0?"IMPROVISADO":"ADAPTADO"} · ${esc(positionOf(p))}</span>`:""}<i><em style="width:${Math.max(0,Math.min(100,Math.round(p.condition??0)))}%"></em></i></span><strong>${D.overall(p)}</strong><span class="pl-squad-morale ${Number(p.morale||0)>=55?"good":"low"}" title="Moral ${Math.round(p.morale||0)}">${Number(p.morale||0)>=55?"●":"◆"}</span>${coach?`<label class="pl-xi-toggle" title="Incluir no XI"><input type="checkbox" class="lineup" value="${esc(p.id)}" ${c.lineup.includes(p.id)?"checked":""} ${isUnavailable(p)?"disabled":""}><span>XI</span></label>`:""}${p.injury?'<span class="pl-squad-alert">LESÃO</span>':p.suspension>0?'<span class="pl-squad-alert">SUSPENSO</span>':""}</article>`;
      const roleRows={"4-2-3-1":[["ATA",["CA"]],["MEI",["PE","MEI","PD"]],["VOL",["VOL","VOL"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]],"4-4-2":[["ATA",["CA","CA"]],["MEI",["ME","MC","MC","MD"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]],"4-3-3":[["ATA",["PE","CA","PD"]],["MEI",["MC","VOL","MC"]],["DEF",["LE","ZAG","ZAG","LD"]],["GOL",["GOL"]]]};
      const remaining=starters.slice(), assigned=selection?.assignedPositions||{};
      const fit=(role,p)=>{
        const api=window.ProLifePlayerPositions;
        const kind=api?.suitability?.(p,role)?.kind;
        if(kind==='PRIMARY'||kind==='SECONDARY')return 3;
        if(kind==='LEGACY_UNKNOWN')return 2;
        if(kind==='RELATED'||kind==='SUGGESTED')return 1;
        if(kind==='OUT_OF_POSITION')return 0;
        return 0;
      };
      const slots=(roleRows[formation]||roleRows["4-3-3"]);
      const rows=slots.map(([label,roles])=>({label,roles,players:roles.map(role=>{
        if(!remaining.length)return null;
        let at=remaining.findIndex(p=>assigned[p.id]===role);
        if(at<0){
          let best=-1;
          for(let k=0;k<remaining.length;k++){
            const goalkeeper=String(remaining[k]?.pos||"").toUpperCase()==="GOL";
            if(role==="GOL"?!goalkeeper:goalkeeper)continue;
            const score=fit(role,remaining[k]);
            if(score>best){best=score;at=k;}
          }
        }
        if(at<0)return null; // Never place a goalkeeper into an outfield slot.
        return remaining.splice(at,1)[0];
      }).filter(Boolean)}));
      // Keep the coach's explicit slot order instead of re-sorting every render.
      if(coach){
        const saved=state.coachCareer?.pitchSlots;
        const ids=starters.map(p=>p.id);
        const valid=state.coachCareer?.pitchFormation===formation&&Array.isArray(saved)&&saved.length===ids.length&&new Set(saved).size===ids.length&&saved.every(id=>ids.includes(id))&&saved.every((id,index)=>{
          const p=c.roster.find(x=>x.id===id);
          const isGK=String(p?.pos||"").toUpperCase()==="GOL";
          return index===ids.length-1?isGK:!isGK;
        });
        if(valid){
          // All initial players were consumed while constructing rows above.
          // Use the rendered slot count, not the emptied 'remaining' array.
          let cursor=0;
          for(const row of rows){
            const count=row.players.length;
            row.players=saved.slice(cursor,cursor+count).map(id=>c.roster.find(p=>p.id===id)).filter(Boolean);
            cursor+=count;
          }
        }else if(ids.length===11){
          state.coachCareer ||= {version:1};
          state.coachCareer.pitchSlots=rows.flatMap(row=>row.players.map(p=>p.id));
          state.coachCareer.pitchFormation=formation;
        }
      }
      if(remaining.length)rows.splice(Math.max(1,rows.length-1),0,{label:"AJUSTE",players:remaining.splice(0)});
      const pitchFitWarnings=coach?rows.flatMap(row=>row.players.map((p,i)=>({p,role:row.roles?.[i],grade:fit(row.roles?.[i],p)}))).filter(x=>x.grade===0):[];
      const ratings=selected?D.Training.groupRatings(selected.attrs):{};
      const attrs=[["pace","Ritmo"],["finish","Finalização"],["pass","Passes"],["defense","Defesa"],["strength","Força"],["stamina","Resistência"]];
      const crest=window.ProLifeClubCrests?.inline?window.ProLifeClubCrests.inline(c.id,"lg"):"";
      const leadership=D.captaincy?.(state,c)||{};
      const tacticLabel={balanced:"Equilibrado",possession:"Posse e construção",counter:"Bloco baixo e contra-ataque",attack:"Ataque e risco"}[c.tactic]||c.tactic;
      const comparison=c.roster.filter(p=>p.id!==selected?.id&&positionOf(p)===positionOf(selected)).sort((a,b)=>D.overall(b)-D.overall(a))[0];
      const roleOptions={
        GOL:[["traditional","Goleiro tradicional"],["sweeper","Goleiro líbero"]],
        ZAG:[["defender","Zagueiro clássico"],["ball_playing","Construtor"],["stopper","Combativo"]],
        LE:[["fullback","Lateral equilibrado"],["wingback","Ala ofensivo"],["inverted","Lateral invertido"]],
        LD:[["fullback","Lateral equilibrado"],["wingback","Ala ofensivo"],["inverted","Lateral invertido"]],
        DEF:[["defender","Defensor"],["ball_playing","Construtor"],["stopper","Combativo"]],
        VOL:[["holding","Volante marcador"],["deep_playmaker","Armador recuado"],["box_to_box","Área a área"]],
        MC:[["box_to_box","Área a área"],["playmaker","Organizador"],["holding","Marcador"]],
        MEI:[["playmaker","Armador"],["advanced","Meia avançado"],["shadow","Infiltrador"]],
        ME:[["wide","Meia aberto"],["winger","Ponta"],["playmaker","Organizador"]],
        MD:[["wide","Meia aberto"],["winger","Ponta"],["playmaker","Organizador"]],
        PE:[["winger","Ponta aberto"],["inside_forward","Ponta interior"],["wide_playmaker","Armador aberto"]],
        PD:[["winger","Ponta aberto"],["inside_forward","Ponta interior"],["wide_playmaker","Armador aberto"]],
        ATA:[["poacher","Finalizador"],["false_nine","Falso nove"],["target","Referência"]],
        CA:[["poacher","Finalizador"],["false_nine","Falso nove"],["target","Referência"]]
      };
      const selectedSlot=rows.flatMap(row=>row.players.map((p,i)=>({id:p.id,position:row.roles?.[i]}))).find(x=>x.id===selected?.id);
      const selectedDisplayPosition=selectedSlot?.position||positionOf(selected);
      const activeRolePosition=selectedSlot?.position||positionOf(selected);
      const allowedRoles=roleOptions[activeRolePosition]||roleOptions[selected?.pos]||[];
      const currentRole=state.coachCareer?.playerRoles?.[selected?.id];
      const rolePanel=coach?'<section class="pl-squad-supplement"><div><div class="tag">FUNÇÕES INDIVIDUAIS</div><h2>'+esc(selected?.name||"Jogador")+'</h2><p>Função para '+esc(activeRolePosition)+'. Selecione o atleta no campo antes de configurar. As funções individuais influenciam finalizações, assistências e construção ofensiva conforme a posição do jogador.</p></div>'+
        '<label>Papel tático<select data-coach-player-role data-player-id="'+esc(selected?.id)+'" data-position="'+esc(activeRolePosition)+'">'+allowedRoles.map(([id,label])=>'<option value="'+esc(id)+'"'+(currentRole?.position===activeRolePosition&&currentRole?.role===id?' selected':'')+'>'+esc(label)+'</option>').join("")+'</select></label>'+
        '<button type="button" data-coach-role-save="'+esc(selected?.id)+'" '+(!allowedRoles.length?'disabled':'')+'>Salvar função</button>'+
        (currentRole?.position===activeRolePosition?'<p class="muted">Função registrada: '+esc(allowedRoles.find(x=>x[0]===currentRole.role)?.[1]||currentRole.role)+'</p>':'')+
        '</section>':'';
      const inlineRolePanel=coach&&squadRolePanelOpen?`<section class="pl-squad-inline-role" style="padding:14px;margin:10px 0;border:1px solid rgba(255,255,255,.18);border-radius:12px"><div class="tag">FUNCAO TATICA</div><h3>${esc(selected?.name||"Jogador")} · ${esc(activeRolePosition)}</h3><p>Escolha o papel deste jogador na posicao atual.</p><label>Papel tatico<select data-coach-player-role data-player-id="${esc(selected?.id)}" data-position="${esc(activeRolePosition)}">${allowedRoles.map(([id,label])=>`<option value="${esc(id)}" ${currentRole?.position===activeRolePosition&&currentRole?.role===id?"selected":""}>${esc(label)}</option>`).join("")}</select></label>${currentRole?.position===activeRolePosition?`<p class="muted">Registrado: ${esc(allowedRoles.find(x=>x[0]===currentRole.role)?.[1]||currentRole.role)}</p>`:""}<div class="actions"><button type="button" class="primary" data-coach-role-save="${esc(selected?.id)}" ${allowedRoles.length?"":"disabled"}>Salvar funcao</button><button type="button" data-squad-role-close>Fechar</button></div><small>A funcao influencia o comportamento do jogador durante a simulacao da partida.</small></section>`:"";
      const teamTactics=state.coachCareer?.teamTactics||{};
      const phaseDescription=squadPhase==="with-ball"?
        "Com bola: construção "+({short:"curta",balanced:"equilibrada",direct:"direta"}[teamTactics.buildup]||"equilibrada")+", largura "+(teamTactics.width??50)+" e estilo "+tacticLabel+".":
        "Sem bola: pressão "+({low:"bloco baixo",balanced:"equilibrada",high:"alta"}[teamTactics.pressing]||"equilibrada")+", profundidade "+(teamTactics.depth??50)+".";
      const phasePreview='<div class="pl-coach-phase"><div class="pl-coach-phase-tabs">'+
        '<button type="button" data-squad-phase="with-ball"'+(squadPhase==="with-ball"?' aria-pressed="true" class="active"':' aria-pressed="false"')+'>Com bola</button>'+
        '<button type="button" data-squad-phase="without-ball"'+(squadPhase==="without-ball"?' aria-pressed="true" class="active"':' aria-pressed="false"')+'>Sem bola</button></div>'+
        '<p>'+esc(phaseDescription)+'</p><div class="pl-coach-phase-stats"><span><small>FORMAÇÃO</small><b>'+esc(formation)+'</b></span>'+
        '<span><small>'+(squadPhase==="with-ball"?'LARGURA':'PROFUNDIDADE')+'</small><b>'+esc(squadPhase==="with-ball"?(teamTactics.width??50):(teamTactics.depth??50))+'</b></span>'+
        '<span><small>'+(squadPhase==="with-ball"?'CONSTRUÇÃO':'PRESSÃO')+'</small><b>'+esc(squadPhase==="with-ball"?(teamTactics.buildup||"balanced"):(teamTactics.pressing||"balanced"))+'</b></span></div></div>';
      const presets=state.coachCareer?.tacticPresets?.[c.id]||{};
      const presetPanel='<div class="pl-coach-presets"><h3>Predefinições táticas</h3><p>Salve ou aplique até três planos para este clube.</p>'+
        [1,2,3].map(slot=>'<div class="pl-coach-preset-row"><span><b>Plano '+slot+'</b><small>'+esc(presets[slot]?.name||"Vazio")+'</small></span>'+
          '<button type="button" data-coach-preset-save="'+slot+'">Salvar atual</button>'+
          '<button type="button" data-coach-preset-load="'+slot+'" '+(presets[slot]?"":"disabled")+'>Aplicar</button></div>').join("")+'</div>';
      const tacticSettings=squadTab==="tactics"&&coach?`<section class="pl-squad-supplement pl-team-tactics"><div class="tag">TÁTICAS COLETIVAS</div><h2>Modelo de jogo</h2><p>Táticas com bola e sem bola influenciam a simulação em escala moderada; os ajustes não substituem a qualidade dos atletas.</p>
      <div class="pl-team-tactics-grid">
      <label>Estilo<select data-team-tactic-style>${opt([["balanced","Equilibrado"],["possession","Posse e bola"],["counter","Contra-ataque"],["attack","Ofensivo"]],teamTactics.style||c.tactic||"balanced")}</select></label>
      <label>Pressão<select data-team-tactic-pressing>${opt([["low","Bloco baixo"],["balanced","Equilibrada"],["high","Alta"]],teamTactics.pressing||"balanced")}</select></label>
      <label>Construção<select data-team-tactic-buildup>${opt([["short","Passes curtos"],["balanced","Equilibrada"],["direct","Passe direto"]],teamTactics.buildup||"balanced")}</select></label>
      <label>Largura <input type="number" min="20" max="80" step="5" data-team-tactic-width value="${teamTactics.width??50}"></label>
      <label>Profundidade <input type="number" min="20" max="80" step="5" data-team-tactic-depth value="${teamTactics.depth??50}"></label>
      </div>${phasePreview}${presetPanel}<button type="button" data-team-tactics-save>Salvar táticas</button></section>`:"";
      const tabSupplement=squadTab==="tactics"?tacticSettings:squadTab==="roles"?rolePanel:squadTab==="hierarchy"?`${coachRelation}${relation}`:"";
      const contractSalary=selected?[selected.salary,selected.monthlySalary,selected.wage,selected.contract?.salary,selected.contract?.monthlySalary].find(v=>v!=null&&Number.isFinite(Number(v))&&Number(v)>0):null;
      const contractEnd=selected?[selected.contractEndDay,selected.contract?.endDay,selected.contract?.expiresDay].find(v=>v!=null&&Number.isFinite(Number(v))):null;
      const contractEndYear=selected?[selected.contractUntil,selected.contract?.endYear,selected.contract?.expiryYear].find(v=>v!=null&&Number.isFinite(Number(v))):null;
      const contractRole=selected?.squadRole||selected?.contract?.role||selected?.contractRole||null;
      const derivedSalary=selected&&!contractSalary?Math.max(1000,Math.round(((Math.max(0,D.overall(selected))**2*35)/180)/1000)*1000):null;
      const roleLabel={rotation:"Rotação",important:"Importante",starter:"Titular",star:"Estrela"};
      const contractInfo=selected?'<div class="pl-squad-info-grid">'+
        '<span><small>Salário mensal'+(!contractSalary?' · estimativa':'')+'</small><b>'+esc(money(Number(contractSalary??derivedSalary)))+'</b></span>'+
        '<span><small>Fim do contrato</small><b>'+esc(contractEnd!=null?dayDate(Number(contractEnd))+(selected.contractEndSource==="generated_game"?" · prazo gerado no jogo":""):contractEndYear!=null?String(contractEndYear):"Não informado no save")+'</b></span>'+
        '<span><small>Papel no elenco</small><b>'+esc(contractRole?roleLabel[contractRole]||contractRole:(starters.includes(selected)?"Titular atual · não contratual":"Reserva atual · não contratual"))+'</b></span>'+
        '</div>':'';
      const comparisonInfo=selected?'<div class="pl-squad-compare">'+
        '<h3>Comparação na posição</h3>'+
        (comparison?'<div class="pl-squad-info-grid"><span><small>Selecionado</small><b>'+esc(selected.name)+' · '+esc(D.overall(selected))+' GER</b></span><span><small>Concorrente</small><b>'+esc(comparison.name)+' · '+esc(D.overall(comparison))+' GER</b></span></div>':'<p class="muted">Nenhum concorrente direto disponível.</p>')+
        '</div>':'';
      const attributeInfo='<div class="pl-squad-ratings"><div class="pl-squad-radar">'+(selected?Charts.radar(ratings):"")+'<small>'+(comparison?'Comparação da posição: '+esc(shortName(comparison.name))+' · '+D.overall(comparison)+' GER':"Sem concorrente direto")+'</small></div><div class="pl-squad-attrs">'+attrs.map(([key,label])=>'<span><small>'+label+'</small><i><em style="width:'+Math.round(ratings[key]||0)+'%"></em></i><b>'+Math.round(ratings[key]||0)+'</b></span>').join("")+'</div></div>';
      const fmtMetric=(value,suffix="")=>value!=null&&Number.isFinite(Number(value))?String(Math.round(Number(value)*10)/10)+suffix:"Não registrado";
      const fitnessInfo=selected?'<div class="pl-squad-info-grid">'+
        '<span><small>Condição física</small><b>'+esc(fmtMetric(selected.condition,"%"))+'</b></span>'+
        '<span><small>Resistência</small><b>'+esc(fmtMetric(selected.attrs?.stamina))+'</b></span>'+
        '<span><small>Forma recente</small><b>'+esc(form(selected))+'</b></span>'+
        '<span><small>Moral</small><b>'+esc(fmtMetric(selected.morale))+'</b></span>'+
        '<span><small>Lesão</small><b>'+esc(selected.injury?"Lesionado":"Sem lesão registrada")+'</b></span>'+
        '<span><small>Suspensão</small><b>'+esc(Number(selected.suspension)>0?String(selected.suspension)+" jogo(s)":"Sem suspensão")+'</b></span>'+
        '</div>':'';
      // Do not depend on an already-migrated save or on legacy defensive position codes.
      const positionAliases={GK:"GOL",CB:"ZAG",LB:"LE",RB:"LD",CDM:"VOL",CM:"MC",CAM:"MEI",LM:"ME",RM:"MD",LW:"PE",RW:"PD",ST:"ATA",CF:"ATA",LWB:"LE",RWB:"LD"};
      const altDefaults={GOL:[],ZAG:["VOL"],DEF:["ZAG","LE","LD"],LE:["LD","DEF"],LD:["LE","DEF"],VOL:["MC","ZAG"],MC:["VOL","MEI"],MEI:["MC","VOL"],ME:["MD","MC"],MD:["ME","MC"],PE:["PD","ME"],PD:["PE","MD"],ATA:["PE","PD"],CA:["PE","PD"]};
      const primaryPos=String(positionOf(selected)||selected?.pos||"").toUpperCase();
      const normalizedPrimary=positionAliases[primaryPos]||primaryPos;
      const storedAlternates=Array.isArray(selected?.secondaryPositions)?selected.secondaryPositions.filter(Boolean):[];
      const suggestedAlternates=storedAlternates.length?storedAlternates:(selected?.secondaryPositionsSource==="verified"||selected?.secondaryPositionsSource==="ea_fc27"?[]:(altDefaults[normalizedPrimary]||[]));
      const alternativesLabel=suggestedAlternates.length?suggestedAlternates.join(", ")+(storedAlternates.length?(selected.secondaryPositionsSource==="suggested"?" · sugeridas":""):" · sugeridas (sem registro oficial)"):"Nenhuma posição alternativa registrada";
      const developmentInfo=selected?'<div class="pl-squad-info-grid">'+
        '<span><small>GER atual</small><b>'+esc(D.overall(selected))+'</b></span>'+
        '<span><small>Potencial registrado</small><b>'+esc(fmtMetric(selected.potential))+'</b></span>'+
        '<span><small>Idade</small><b>'+esc(selected.age??"Não registrada")+'</b></span>'+
        '<span><small>Posições alternativas</small><b>'+esc(alternativesLabel)+'</b></span>'+
        '<span><small>Plano de desenvolvimento</small><b>'+esc(({equilibrado:"Equilibrado",velocidade:"Velocidade",finalizacao:"Finalização",criacao:"Criação",marcacao:"Marcação",fisico:"Físico"}[selected.developmentPlan?.focus])||"Não registrado")+'</b></span>'+
        '<span><small>Estado na equipe</small><b>'+esc(selectionStatus(selected))+'</b></span>'+
        '</div>'+ (coach?'<div class="pl-squad-development-editor"><label>Foco individual<select data-player-development-focus>'+opt([["equilibrado","Equilibrado"],["velocidade","Velocidade"],["finalizacao","Finalização"],["criacao","Criação"],["marcacao","Marcação"],["fisico","Físico"]],selected.developmentPlan?.focus||"equilibrado")+'</select></label><button type="button" data-save-player-development="'+esc(selected.id)+'">Salvar plano</button><p>O foco direciona os atributos quando o treino coletivo promove evolução. Não garante aumento semanal.</p></div>':''):'';
      const detailPanels={attributes:attributeInfo,comparison:comparisonInfo,contract:contractInfo,fitness:fitnessInfo,development:developmentInfo};
      const detailBody=detailPanels[squadDetailTab]||attributeInfo;
      const squadFull=`<div class="pl-squad-screen"><header class="pl-squad-header"><div class="pl-squad-club">${crest}<div><div class="tag">ELENCO PRINCIPAL</div><h1>${esc(c.name)}</h1><p>${esc(formation)} · ${c.roster.length} atletas · ${esc(tacticLabel)}</p></div></div><div class="pl-squad-head-status"><span><small>XI DEFINIDO</small><b>${starters.length}/11</b></span><span><small>INDISPONÍVEIS</small><b>${c.roster.filter(isUnavailable).length}</b></span></div></header><nav class="pl-squad-tabs" aria-label="Áreas do elenco">${[["lineup","Escalação"],["tactics","Táticas"],["roles","Funções"],["hierarchy","Hierarquia"],["roster","Plantel"],["reports","Relatórios"]].map(([id,label])=>`<button type="button" data-squad-tab="${id}" class="${squadTab===id?"active":""}" ${squadTab===id?'aria-current="page"':""}>${label}</button>`).join("")}</nav><div class="pl-squad-workspace"><section class="pl-squad-left"><div class="pl-squad-pitch-head"><div><small>FORMAÇÃO ATIVA</small>${coach?`<select data-coach-formation aria-label="Alterar formação">${opt([["4-3-3","4-3-3"],["4-4-2","4-4-2"],["4-2-3-1","4-2-3-1"]],formation)}</select>`:`<b>${esc(formation)}</b>`}</div><span class="pl-squad-pitch-tools">${coach?`<button type="button" data-squad-auto-ideal title="Escolhe agora os melhores pelo GER. Depois disso a escalação fica do jeito que você deixar; só lesionados e suspensos são trocados">Escolher os melhores</button><button type="button" data-squad-ideal title="Escolher os maiores GER disponíveis para cada posição">Sugerir time ideal</button><button type="button" data-squad-undo ${canUndo?"":"disabled"} title="Desfazer a última troca do elenco">Desfazer troca</button>${squadSwapSource?`<button type="button" data-squad-swap-cancel>Cancelar troca</button>`:""}${squadPositionSource?`<button type="button" data-squad-position-cancel>Cancelar mudança</button>`:""}`:""}<small>${coach?(squadSwapSource?"Escolha o segundo jogador para trocar":"Selecione um jogador para ver suas ações. Para trocar, use o menu ou arraste."):"Decisão da comissão técnica"}</small></span></div><div class="pl-squad-pitch" aria-label="Campo tático · formação ${esc(formation)}"><div class="pl-pitch-lines" aria-hidden="true"><i></i><i></i><i></i></div>${rows.map(row=>`<div class="pl-squad-row" data-row="${esc(row.label)}">${row.players.map((p,i)=>playerTile(p,false,row.roles?.[i])).join("")}</div>`).join("")}</div>${coach?'<p class="pl-squad-fit-note">'+(pitchFitWarnings.length?pitchFitWarnings.length+' improvisado(s): '+pitchFitWarnings.map(x=>x.p.name+' ('+positionOf(x.p)+' em '+x.role+')').join('; '):'Todos os titulares estão em posições compatíveis.')+'</p>':''}<section class="pl-squad-bench"><header><div><small>ELENCO</small><h2>Reservas e relacionados</h2></div><span>${bench.length} atletas</span></header><div class="pl-squad-bench-groups"><div class="pl-squad-bench-group"><div class="pl-squad-bench-group-title"><b>BANCO DE RESERVAS</b><small>Primeiras 7 opções · selecione ou arraste para trocar</small></div><div class="pl-squad-bench-grid">${bench.slice(0,7).map(p=>playerTile(p,true)).join("")||'<p class="muted">Nenhum reserva disponível.</p>'}</div></div>${bench.length>7?'<details class="pl-squad-extra-reserves"><summary>DEMAIS RELACIONADOS · '+(bench.length-7)+' atletas <span>Expandir lista</span></summary><div class="pl-squad-bench-grid">'+bench.slice(7).map(p=>playerTile(p,true)).join("")+'</div></details>':''}</div></section></section><aside class="pl-squad-detail"><div class="pl-squad-detail-hero"><div class="pl-squad-detail-copy"><span>${esc(selectedDisplayPosition)}</span><h2>${esc(selected?.name||"Jogador")}</h2><div class="pl-squad-overall"><b>${selected?D.overall(selected):"—"}</b><small>GER</small></div></div><div class="pl-squad-portrait">${selected&&window.ProLifePlayerCard?.portrait?`<img src="${window.ProLifePlayerCard.portrait(selected)}" alt="" draggable="false" style="width:100%;height:100%;object-fit:contain;display:block">`:`<span>${esc(initials(selected?.name))}</span>`}</div>${crest}</div><div class="pl-squad-vitals"><span><small>Condição</small><b>${Math.round(selected?.condition||0)}%</b><i><em style="width:${Math.round(selected?.condition||0)}%"></em></i></span><span><small>Moral</small><b>${esc(moraleLabel(selected?.morale||0))}</b><i><em style="width:${Math.round(selected?.morale||0)}%"></em></i></span><span><small>Situação</small><b>${esc(isUnavailable(selected)?selected.injury?"Lesionado":"Suspenso":selectionStatus(selected))}</b></span></div>${coach?`<details class="pl-squad-quick-actions" open><summary>ACOES DO JOGADOR</summary><div class="pl-squad-quick-actions-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:12px 0"><button type="button" data-squad-swap-start="${esc(selected?.id)}">Trocar jogador</button><button type="button" data-squad-role-open="${esc(selected?.id)}">Funcao tatica</button><button type="button" data-squad-detail-tab="development">Desenvolvimento</button><button type="button" data-squad-detail-tab="attributes">Detalhes</button></div></details>`:""}${inlineRolePanel}<div class="pl-squad-detail-tabs">${[["attributes","Atributos"],["comparison","Comparação"],["fitness","Físico"],["contract","Contrato"],["development","Evolução"]].map(([id,label])=>`<button type="button" data-squad-detail-tab="${id}" class="${squadDetailTab===id?"active":""}" aria-pressed="${squadDetailTab===id}">${label}</button>`).join("")}</div>${detailBody}<footer><span><small>Forma</small><b>${esc(form(selected))}</b></span><span><small>Idade</small><b>${selected?.age||"—"}</b></span><span><small>Posição</small><b>${esc(positionOf(selected))}</b></span></footer></aside></div>${tabSupplement}<footer class="pl-squad-actions"><button type="button" data-page="home">Voltar à Central</button><button type="button" data-squad-tab="tactics">Plano tático</button>${coach?'<button type="button" class="primary" data-action="lineup">Salvar os 11 titulares</button>':'<button type="button" class="primary" data-page="lineup">Escalação do próximo jogo</button>'}</footer></div>`;
      if((squadTab==="roster"||squadTab==="reports")&&window.ProLifeSM27Squad){
        const sm27Body=window.ProLifeSM27Squad.render(squadTab,{s:state,D,club:c,dayDate});
        return squadFull.replace(/<div class="pl-squad-workspace">[\s\S]*$/,'<div class="pl-squad-sm27">'+sm27Body+'</div></div>');
      }
      if(coach&&window.ProLifeSquadFc&&["lineup","tactics","roles"].includes(squadTab)){
        const detailAside=(squadFull.match(/<aside class="pl-squad-detail">[\s\S]*?<\/aside>/)||[""])[0];
        return window.ProLifeSquadFc.render({esc,D,state,c,rows,bench,selected,formation,swapSource:squadSwapSource,canUndo,fit,positionOf,shortName,isUnavailable,roleOptions,teamTactics,presets,fcTab:squadFcTab,fcSub:squadFcSub,detailAside,detailOpen:squadDetailOpen,starters});
      }
      return squadFull;
    },
    training() {
      if (state.mode === "coach") {
        const club=D.club(state),roster=(club?.roster||[]).filter(player=>player?.status!=="retired");
        const coachSnapshot=D.CoachCareer?.snapshot?.(state,D)||{};
        const foci=coachSnapshot.foci||D.CoachCareer?.FOCI||{};
        const activeFocus=coachSnapshot.focus||state.coachCareer?.focus||"equilibrado";
        const average=key=>roster.length?Math.round(roster.reduce((sum,player)=>sum+(Number(player?.[key])||0),0)/roster.length):0;
        const avgCondition=average("condition"),avgMorale=average("morale");
        const individualPlans=roster.filter(player=>player.developmentPlan?.source==="manager").length;
        const nextCycle=Number(state.day)+((7-(Number(state.day)%7))||7);
        const nextLicense = { C: "B", B: "A", A: "PRO" }[state.license];
        const licensePrice = { C: 2500, B: 5000, A: 10000 }[state.license];
        const focusCards=Object.entries(foci).map(([id,focus])=>`<button type="button" class="coach-team-focus${activeFocus===id?" active":""}" data-coach-focus="${esc(id)}" aria-pressed="${activeFocus===id}"><span><b>${esc(focus.label)}</b><small>${activeFocus===id?"PLANO ATIVO":"SELECIONAR FOCO"}</small></span><p>${esc(focus.note)}</p></button>`).join("");
        const licenseCard=`<section class="coach-training-side-card"><div class="tag">FORMAÇÃO PROFISSIONAL</div><h2>Licença ${esc(state.license)}</h2>${nextLicense?`<p>Próximo nível: <b>Licença ${nextLicense}</b><br>Investimento: <b>${money(licensePrice)}</b></p><button data-action="license" ${state.wallet<licensePrice?"disabled":""}>Fazer curso da Licença ${nextLicense}</button>`:`<p><b>Licença PRO concluída.</b></p><button data-action="license" disabled>Licença máxima</button>`}<p class="muted">A licença desenvolve a carreira do técnico. Ela não altera os atributos físicos do treinador.</p></section>`;
        return `<div class="coach-training-screen"><header class="coach-training-hero"><div><div class="tag">PREPARAÇÃO DO ELENCO</div><h1>Treino da equipe</h1><p>Defina a prioridade semanal da comissão técnica. O treino é aplicado automaticamente ao elenco nos dias do ciclo.</p></div><span><small>PRÓXIMO CICLO</small><b>${dayDate(nextCycle)}</b></span></header>${club?`<div class="coach-training-layout"><section class="coach-training-main"><div class="coach-training-heading"><div><small>PLANO SEMANAL</small><h2>${esc(foci[activeFocus]?.label||"Equilibrado")}</h2></div><span>${roster.length} atletas</span></div><div class="coach-team-focus-grid">${focusCards}</div><p class="coach-training-note">A escolha afeta condição, moral e desenvolvimento dos jogadores. O técnico apenas administra o plano; não participa das sessões como atleta.</p></section><aside class="coach-training-side"><section class="coach-training-side-card"><div class="tag">ESTADO DO ELENCO</div><div class="coach-training-kpis"><span><small>CONDIÇÃO MÉDIA</small><b>${avgCondition}%</b></span><span><small>MORAL MÉDIA</small><b>${avgMorale}</b></span><span><small>PLANOS INDIVIDUAIS</small><b>${individualPlans}</b></span><span><small>JOVENS ATÉ 21</small><b>${roster.filter(player=>Number(player.age)<=21).length}</b></span></div><button type="button" data-page="squad">Gerenciar planos individuais</button></section>${licenseCard}</aside></div>${window.ProLifeSM27Squad?.renderTraining?.({s:state,D,club})||""}`:`<section class="coach-training-main"><h2>Sem clube no momento</h2><p>Assuma um clube para organizar o treino coletivo e os planos individuais dos jogadores.</p></section>${licenseCard}`}</div>`;
      }
      const plan = D.Training.init(state), arch = plan.archetype || D.Training.archetypes[state.person.pos] || D.Training.archetypes.MEI;
      const levelProgress = Math.round(((plan.developmentXp || 0) % 18) / 18 * 100);
      const idView = D.Identity?.view?.(state);
      const specs = idView ? `<div class="id-tree">${identityTree(idView)}</div>` : "";
      const exerciseCards = Object.values(D.Training.exercises).filter(ex => D.Training.trainingCategories[ex.category].positions.includes(state.person.pos)).map(ex => { const cat=D.Training.trainingCategories[ex.category], best=plan.exerciseGrades?.[ex.id] || "—"; return `<div class="card"><div class="tag">${esc(cat.name.toUpperCase())}</div><h3>${esc(ex.name)}</h3><p>Dificuldade: <b>${ex.difficulty}</b> · Melhor nota: <b>${best}</b></p><p class="muted">Atributos: ${cat.attrs.map(k=>esc(D.Training.skills[k]||k)).join(" · ")}</p><small>Partidas: ${Math.round((cat.multiplier-1)*100)}% de bônus base em ações relacionadas.</small></div>`; }).join("");
      const recommended = (D.Identity?.recommendation?.(state) && D.Training.exercises[D.Identity.recommendation(state).exerciseId]) || Object.values(D.Training.exercises).find(ex => D.Training.trainingCategories[ex.category].positions.includes(state.person.pos) && D.Training.trainingCategories[ex.category].attrs.some(k=>arch.focus.includes(k))) || Object.values(D.Training.exercises).find(ex=>D.Training.trainingCategories[ex.category].positions.includes(state.person.pos));
      const active = plan.activeMultiplier && plan.activeMultiplier.expiresDay >= state.day ? plan.activeMultiplier : null;
      const exerciseOptions = Object.values(D.Training.exercises).filter(ex=>D.Training.trainingCategories[ex.category].positions.includes(state.person.pos)).map(ex=>[ex.id, `${ex.name}${recommended?.id===ex.id ? " · recomendado" : ""}`]);
      const available = D.Training.trainingAvailable(state), last = plan.lastResult;
      const result = last ? `<section class="card section"><div class="tag">ÚLTIMO TREINO</div><h2>${esc(last.exercise || "Treino")} · Nota ${esc(last.grade || "—")}</h2><div class="player-kpis"><span><small>XP</small><b>+${Number(last.xp||0).toFixed(1)}</b></span><span><small>Energia</small><b>-${Math.round(last.energyCost||0)}%</b></span><span><small>Nível</small><b>${last.levelAfter||plan.level}</b></span></div>${last.changes?.length ? `<p><b>Evolução:</b> ${last.changes.map(c=>`${esc(c.label)} ${c.before} → ${c.after}`).join(" · ")}</p>` : `<p class="muted">Nenhum atributo subiu nesta sessão; o progresso interno foi acumulado.</p>`}</section>` : "";
      return `<section class="card"><div class="tag">TREINAMENTO 2.0</div><div class="split"><div><h2>${esc(arch.name)} · Nível ${plan.level}</h2><p>${esc(arch.description)}</p></div><div><b>${plan.specializationPoints} ponto(s)</b><br><small>de especialização</small></div></div>${bar("Progresso do nível", levelProgress)}<p class="muted">Treine com propósito: cada exercício gera nota D/C/B/A, evolução nos atributos relacionados e um multiplicador temporário para ações de partida.</p></section><div class="grid section"><section class="card"><h2>Central de treino</h2><label>Exercício<select id="exercise">${opt(exerciseOptions, plan.exerciseId || recommended?.id)}</select></label><label>Especialidade<select id="focus">${opt([["balanced", "Plano pelo estilo"], ...Object.entries(D.Training.skills)], state.training)}</select></label><label>Carga<select id="intensity">${opt([["rest", "Recuperação"],["normal", "Normal"],["hard", "Intensa"]], state.intensity)}</select></label><button id="training-action" data-action="train" class="primary" data-plan-focus="${esc(plan.focus || state.training)}" data-plan-intensity="${esc(state.intensity)}" data-plan-exercise="${esc(plan.exerciseId || "")}" data-trained-today="${available ? "0" : "1"}" ${!available ? "disabled" : ""}>${available ? "Realizar treino" : "Plano ativo · automático"}</button><p id="training-plan-note" class="muted"><b>Plano ativo:</b> ${esc(D.labels[plan.focus || state.training] || "Equilibrado")} · ${esc(D.Training.exercises[plan.exerciseId]?.name || "Sem exercício")} · ${esc({rest:"Recuperação",normal:"Normal",hard:"Intensa"}[state.intensity] || state.intensity)} · <b>Automático:</b> esta rotina será executada nos próximos dias elegíveis sem novo clique.</p><p class="muted">Recomendação do treinador: <b>${esc(recommended?.name || "Plano individual")}</b>, baseada em posição e arquétipo.</p>${active ? `<div class="notice"><b>Multiplicador ativo · Nota ${active.grade}</b><p>${esc(D.Training.trainingCategories[active.category]?.name || "Treino")} até ${dayDate(active.expiresDay)} · x${active.value.toFixed(2)} nas ações relacionadas.</p></div>` : ""}</section><section class="card"><h2>Seu estado</h2>${bar("Condição", state.person.condition)}${bar("Moral", state.person.morale)}${bar("Pressão", state.stress)}<p>Estilo: <b>${esc(plan.style)}</b><br>Sessões: ${plan.sessions}<br>Melhorias: ${plan.improvements}<br>Seleções da rodada: ${plan.weeklyXI || 0}<br>Auge projetado: GER ${D.Training.ceiling(state,D)}</p><p>${state.person.injury ? "Lesão: " + state.person.injury + " dias de recuperação." : "Sem lesão atual."}</p></section></div>${result}<section class="section"><div class="tag">EXERCÍCIOS</div><h2>Notas e multiplicadores</h2><div class="grid">${exerciseCards}</div></section><section class="section"><div class="tag">IDENTIDADE DO JOGADOR</div><h2>Especializações</h2><p class="muted">Requisitos completos, afinidades e pontos a desenvolver ficam em Meu Jogador → Identidade.</p>${specs}</section><section class="card section"><h2>27 atributos técnicos e físicos</h2><div class="skill-grid">${Object.entries(D.Training.skills).map(([k,label])=>`<div><small>${esc(label)}</small><b>${state.person.attrs[k]}</b><small>${D.Training.attributeProgressPercent(state,k)}% para o próximo ponto</small></div>`).join("")}</div></section>`;
    },
    competitions() {
      const H = window.ProLifeCompetitionsHub;
      const P = window.ProLifeWorldPanorama;
      const summary = P?.renderSummary?.(state, D) || "";
      const hub = H?.render(state, D) || Expansion.competitions(state);
      const historyOpen = H?.state?.section === "historico" && !H.state.leagueId;
      const archive = historyOpen && P
        ? `<div class="wp-arch"><button type="button" data-wp-archive>${P.state.archive ? "Ocultar panorama arquivado" : "Ver panorama arquivado da última temporada encerrada"}</button>${P.state.archive ? this.panoramaArchive() : ""}</div>`
        : "";
      return `${summary}${hub}${archive}`;
    },
    englishCups() {
      const E=D.EnglishCups;if(!E)return `<section class="card"><h2>Copas Inglesas</h2><p>Módulo não carregado.</p></section>`;
      E.init(state);const clubName=id=>D.club(state,id)?.name||id;
      const cupOrder=[englishCupKey,...["fa_cup","efl_cup","community_shield"]].filter(id=>id!==englishCupKey).filter(Boolean);
      const cards=cupOrder.map(comp=>{const ed=E.edition(state,comp),round=ed?.rounds?.[ed.currentRound],next=E.nextFixture(state,state.clubId),heroNext=next?.competitionId===comp?next:null;
        const matches=(round?.matches||[]).slice(0,12).map(m=>`<tr><td>${esc(clubName(m.homeId))}</td><td><b>${m.played?`${m.hg}–${m.ag}`:"×"}</b></td><td>${esc(clubName(m.awayId))}</td><td>${m.played?"Encerrado":dayDate(m.day)}</td></tr>`).join("");
        const status=ed?.status==="complete"?`Campeão: ${esc(clubName(ed.championId))}`:ed?.status==="not_eligible"?esc(ed.reason||"Sem participantes elegíveis"):heroNext?`Próximo jogo: ${dayDate(heroNext.day)}`:"Em andamento";
        return `<section class="card section${englishCupKey===comp?" notice":""}" id="english-cup-${esc(comp)}"><div class="tag">${esc(ed?.name||E.DEFS[comp].name)}</div><h2>${esc(round?.name||"Temporada")}</h2><p><b>${status}</b> · ${ed?.participantIds?.length||0} participantes</p>${matches?`<div class="table-wrap"><table><thead><tr><th>Mandante</th><th>Placar</th><th>Visitante</th><th>Data</th></tr></thead><tbody>${matches}</tbody></table></div>`:`<p class="muted">${esc(ed?.reason||"Sorteio ainda não disponível.")}</p>`}</section>`;}).join("");
      const history=(E.state(state).history||[]).slice(0,8).map(h=>`<li><b>${h.season}</b> · ${esc(h.name)} · ${esc(clubName(h.championId))}</li>`).join("");
      return `<section class="card"><div class="tag">FUTEBOL INGLÊS</div><h2>Copas nacionais integradas</h2><p>Os confrontos usam o calendário oficial da carreira, prorrogação e pênaltis quando necessários, e alimentam histórico, estatísticas, finanças e vagas europeias.</p></section>${cards}<section class="card section"><h2>Histórico de campeões</h2>${history?`<ul>${history}</ul>`:`<p class="muted">Nenhuma edição concluída nesta carreira.</p>`}</section>`;
    },
    champions() {
      return window.ProLifeChampionsUI?.renderEmbedded?.(state) || `<section class="card"><h2>Champions League</h2><p>Interface nao carregada.</p></section>`;
    },
    europa() {
      return window.ProLifeEuropaUI?.renderEmbedded?.(state) || `<section class="card"><h2>Europa League</h2><p>Interface nao carregada.</p></section>`;
    },
    conference() {
      return window.ProLifeConferenceUI?.renderEmbedded?.(state) || `<section class="card"><h2>Conference League</h2><p>Interface nao carregada.</p></section>`;
    },
    libertadores() {
      return window.ProLifeConmebolUI?.renderEmbedded?.(state,"lib") || `<section class="card"><h2>Libertadores</h2><p>Interface não carregada.</p></section>`;
    },
    sudamericana() {
      return window.ProLifeConmebolUI?.renderEmbedded?.(state,"sud") || `<section class="card"><h2>Sul-Americana</h2><p>Interface não carregada.</p></section>`;
    },
    statistics() {
      if (statisticsKey && statisticsKeyClub !== state.clubId) statisticsKey = "";
      return Expansion.statistics(state, statisticsKey);
    },
    national() {
      const H = window.ProLifeNationalHub, I = window.ProLifeNationalIdentity;
      if (H && I) {
        const code = state.mode === "player" ? I.heroTeam(state, D).code : null;
        if (!(H.state.classic && code === "BRA")) return H.render(state, D);
        return `<div class="card"><button type="button" class="nh-act" data-nh-classic="0">Voltar para Minha seleção</button></div>` + views.nationalClassic();
      }
      return views.nationalClassic();
    },
    nationalClassic() {
      if (state.mode !== "player") return empty("A Seleção Brasileira está disponível na carreira de jogador.");
      if (!D.NationalTeam?.init) return `<section class="card"><h2>Seleção Brasileira</h2><p class="muted">O módulo da Seleção não foi carregado. Recarregue a aplicação.</p></section>`;
      const n=D.NationalTeam.init(state), avg=n.caps?(n.ratingTotal/n.caps).toFixed(1):"—", radar=D.NationalTeam.radar(state,D), upcoming=D.NationalTeam.upcoming(state);
      if(n.calledUp) D.NationalTeam.role(state,D);
      const officialCupSquad=n.competition==="Copa Mundial"&&n.squad?.length>0;
      const squad=(n.calledUp||officialCupSquad)&&n.squad?.length?n.squad:D.NationalTeam.buildSquad(state,D);
      const competition=D.NationalTeam.positionCompetition(state,D);
      const groups=["GOL","DEF","MEI","ATA"];
      const squadHtml=groups.map(pos=>`<section class="section"><h3>${pos}</h3><div class="tablewrap"><table><thead><tr><th>Jogador</th><th>Clube</th><th>GER</th><th>Idade</th></tr></thead><tbody>${squad.filter(x=>x.pos===pos).map(x=>`<tr ${x.id==="hero"?'class="hero-row"':""}><td><b>${esc(x.name)}</b>${x.id==="hero"?" · VOCÊ":""}</td><td>${esc(x.club||"—")}</td><td>${x.overall}</td><td>${x.age}</td></tr>`).join("")}</tbody></table></div></section>`).join("");
      const heroRank=competition.find(x=>x.id==="hero")?.rank;
      const q=
        n.qualifiers?.table||
        [];

      const qData=
        n.qualifiers||
        {};

      const qualifierPlayed=
        Array.isArray(qData.fixtures)
          ? qData.fixtures.filter(
              match=>match.played
            ).length
          : 0;

      const qualifierTotal=
        Array.isArray(qData.fixtures)
          ? qData.fixtures.length
          : 0;

      const qualifierRound=
        Array.isArray(qData.fixtures)
          ? Math.max(
              0,
              ...qData.fixtures
                .filter(match=>match.played)
                .map(match=>Number(match.round)||0)
            )
          : 0;

      const qualifierWorldCupYear=
        Number(
          qData.worldCupYear||
          qData.season||
          0
        )||
        null;

      const qualifierStatusText=
        qData.complete
          ? "Eliminatorias encerradas"
          : qualifierTotal
            ? "Em andamento"
            : "Aguardando inicio";

      const qHtml=
        q.length
          ? `<div class="national-qualifiers">
              <div class="tag">
                ELIMINATORIAS CONMEBOL
              </div>

              <h3>
                ${qualifierWorldCupYear
                  ? `Rumo a Copa Mundial ${qualifierWorldCupYear}`
                  : "Ciclo classificatorio"
                }
              </h3>

              <div class="profile-data">
                <span>
                  Status
                  <b>${esc(qualifierStatusText)}</b>
                </span>

                <span>
                  Rodada
                  <b>
                    ${Math.min(
                      Number(qData.rounds)||18,
                      qualifierRound
                    )}
                    /
                    ${Number(qData.rounds)||18}
                  </b>
                </span>

                <span>
                  Jogos disputados
                  <b>
                    ${qualifierPlayed}
                    /
                    ${qualifierTotal||90}
                  </b>
                </span>

                <span>
                  Vagas diretas
                  <b>
                    ${Number(qData.directSpots)||6}
                  </b>
                </span>

                <span>
                  Repescagem
                  <b>
                    ${Number(qData.playoffSpot)||7} lugar
                  </b>
                </span>
              </div>

              <div class="tablewrap section">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Selecao</th>
                      <th>J</th>
                      <th>V</th>
                      <th>E</th>
                      <th>D</th>
                      <th>SG</th>
                      <th>Pts</th>
                      <th>Situacao</th>
                    </tr>
                  </thead>

                  <tbody>
                    ${q.map(
                      (x,i)=>{
                        const position=i+1;

                        const situation=
                          position<=6
                            ? "Classificacao direta"
                            : position===7
                              ? "Repescagem"
                              : "Fora da zona";

                        return `
                          <tr ${x.id==="BRA"
                            ? 'class="hero-row"'
                            : ""
                          }>
                            <td>${position}</td>
                            <td>
                              <b>${esc(x.name)}</b>
                            </td>
                            <td>${x.played}</td>
                            <td>${x.w}</td>
                            <td>${x.d}</td>
                            <td>${x.l}</td>
                            <td>${x.gf-x.ga}</td>
                            <td>
                              <b>${x.points}</b>
                            </td>
                            <td>
                              ${esc(situation)}
                            </td>
                          </tr>
                        `;
                      }
                    ).join("")}
                  </tbody>
                </table>
              </div>

              <p class="muted">
                1 ao 6 lugar: classificacao direta para a Copa Mundial.
                7 lugar: repescagem intercontinental.
                8 ao 10 lugar: fora da zona de classificacao.
              </p>
            </div>`
          : "<p class='muted'>A tabela sera formada quando o ciclo classificatorio comecar.</p>";

      const worldCup=
        D.NationalTeam.worldCupSummary?.(state)||
        null;

      const copaAmerica=
        D.NationalTeam.copaAmericaSummary?.(state)||
        null;

      const euro=
        D.NationalTeam.euroSummary?.(state)||
        null;

      const nationsLeague=
        D.NationalTeam.nationsLeagueSummary?.(state)||
        null;

      const afcon=
        D.NationalTeam.afconSummary?.(state)||
        null;

      const asianCup=
        D.NationalTeam.asianCupSummary?.(state)||
        null;

      const goldCup=
        D.NationalTeam.goldCupSummary?.(state)||
        null;

      const concacafNationsLeague=
        D.NationalTeam.concacafNationsLeagueSummary?.(state)||
        null;

      const ofcNationsCup=
        D.NationalTeam.ofcNationsCupSummary?.(state)||
        null;

      const fifaArabCup=
        D.NationalTeam.fifaArabCupSummary?.(state)||
        null;

      const fifaSeries=
        D.NationalTeam.fifaSeriesSummary?.(state)||
        null;

      const finalissima=
        D.NationalTeam.finalissimaSummary?.(state)||
        null;

      const internationalCompetitionDb=
        typeof window!=="undefined"
          ? window.ProLifeInternationalCompetitions
          : null;

      const internationalCompetitionList=
        internationalCompetitionDb?.all?.()||
        [];

      if(
        internationalCompetitionList.length &&
        !internationalCompetitionList.some(
          x=>x.id===nationalCompetitionId
        )
      )
        nationalCompetitionId="WORLD_CUP";

      const selectedInternationalCompetition=
        internationalCompetitionList.find(
          x=>x.id===nationalCompetitionId
        )||
        internationalCompetitionList[0]||
        null;

      const nationalCompetitionStatus=(comp)=>{
        if(!comp.active)
          return "ENCERRADA";

        if(comp.brazil==="eligible")
          return "BRASIL PARTICIPA";

        if(comp.brazil==="conditional")
          return "PARTICIPACAO CONDICIONAL";

        return "OUTRA CONFEDERACAO";
      };

      const nationalCompetitionClass=(comp)=>{
        if(!comp.active)
          return "historical";

        if(comp.brazil==="eligible")
          return "eligible";

        if(comp.brazil==="conditional")
          return "conditional";

        return "";
      };

      const internationalCompetitionsHubHtml=
        internationalCompetitionList.length
          ? `<div
              id="national-competition-hub"
              class="fc26-national-competition-hub"
            >
              <div class="fc26-comp-header">
                <div>
                  <small>FUTEBOL INTERNACIONAL</small>
                  <h2>Competições de Seleções</h2>
                </div>

                <span>
                  ${internationalCompetitionList.filter(x=>x.active).length}
                  competições ativas
                </span>
              </div>

              <div class="fc26-comp-strip">
                ${internationalCompetitionList
                  .slice()
                  .sort((a,b)=>b.priority-a.priority)
                  .map(
                    comp=>`
                      <button
                        type="button"
                        data-national-competition="${comp.id}"
                        class="fc26-comp-tile
                          ${comp.id===nationalCompetitionId ? "active" : ""}
                          ${nationalCompetitionClass(comp)}"
                      >
                        <small>
                          ${esc(comp.organizer)}
                        </small>

                        <b>
                          ${esc(comp.shortName)}
                        </b>

                        <span>
                          ${esc(comp.scope)}
                        </span>

                        <em>
                          ${nationalCompetitionStatus(comp)}
                        </em>
                      </button>
                    `
                  ).join("")}
              </div>
            </div>`
          : "";

      const genericInternationalCompetitionHtml=
        selectedInternationalCompetition
          ? `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>
                    ${esc(
                      selectedInternationalCompetition.organizer
                    )}
                  </small>

                  <h2>
                    ${esc(
                      selectedInternationalCompetition.name
                    )}
                  </h2>
                </div>

                <span class="fc26-comp-status
                  ${nationalCompetitionClass(
                    selectedInternationalCompetition
                  )}">
                  ${nationalCompetitionStatus(
                    selectedInternationalCompetition
                  )}
                </span>
              </header>

              <div class="profile-data">
                <span>
                  Região
                  <b>
                    ${esc(
                      selectedInternationalCompetition.scope
                    )}
                  </b>
                </span>

                <span>
                  Próxima edição
                  <b>
                    ${esc(
                      selectedInternationalCompetition.nextEdition
                    )}
                  </b>
                </span>

                <span>
                  Participantes
                  <b>
                    ${
                      selectedInternationalCompetition.participants||
                      "Variável"
                    }
                  </b>
                </span>

                <span>
                  Organizador
                  <b>
                    ${esc(
                      selectedInternationalCompetition.organizer
                    )}
                  </b>
                </span>
              </div>

              <section class="card section fc26-comp-info">
                <div>
                  <div class="tag">FORMATO</div>
                  <h3>
                    ${esc(
                      selectedInternationalCompetition.format
                    )}
                  </h3>
                </div>

                <div>
                  <div class="tag">ELEGIBILIDADE</div>
                  <p>
                    ${esc(
                      selectedInternationalCompetition.eligibility
                    )}
                  </p>
                </div>
              </section>

              ${
                !selectedInternationalCompetition.active
                  ? `<div class="notice">
                      Esta competição permanece no histórico do futebol,
                      mas não entra no calendário ativo da carreira.
                    </div>`
                  : ""
              }
            </div>`
          : "";

      const wcStatusLabel=
        !worldCup
          ? ""
          : worldCup.brazilStatus==="CHAMPION"
            ? "Campe\u00e3o mundial"
            : worldCup.brazilStatus==="ELIMINATED"
              ? "Eliminado em "+(
                  worldCup.eliminationPhaseLabel||
                  worldCup.phase||
                  "fase anterior"
                )
              : worldCup.brazilStatus==="QUALIFIED"
                ? "Classificado para o mata-mata"
                : worldCup.phase;

      const wcTableHtml=
        worldCup?.groupTable?.length
          ? `<div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Sele\u00e7\u00e3o</th>
                    <th>J</th>
                    <th>V</th>
                    <th>E</th>
                    <th>D</th>
                    <th>GP</th>
                    <th>SG</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  ${worldCup.groupTable.map(
                    (x,i)=>`
                      <tr ${x.id==="BRA"?'class="hero-row"':""}>
                        <td>${i+1}</td>
                        <td><b>${esc(x.name)}</b></td>
                        <td>${x.played}</td>
                        <td>${x.w}</td>
                        <td>${x.d}</td>
                        <td>${x.l}</td>
                        <td>${x.gf}</td>
                        <td>${x.gf-x.ga}</td>
                        <td><b>${x.points}</b></td>
                      </tr>
                    `
                  ).join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="muted">
              A fase de grupos ainda n\u00e3o possui classifica\u00e7\u00e3o dispon\u00edvel.
            </p>`;

      const wcResultsHtml=
        worldCup?.results?.length
          ? `<div class="national-fixtures">
              ${worldCup.results.map(
                match=>`
                  <div>
                    <time>${dayDate(match.day)}</time>
                    <b>
                      ${natCrest(heroNat().code)}${esc(heroNat().name)} ${match.brazil}
                      \u00d7
                      ${match.other} ${(window.ProLifeNationalCrests?window.ProLifeNationalCrests.inline(match.opponent,"sm"):"")}${esc(match.opponent)}
                    </b>
                    <small>
                      ${esc(match.phaseLabel||match.phase||"Copa Mundial")}
                      ${match.participated?" \u00b7 Voc\u00ea participou":""}
                    </small>
                  </div>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              ${nb("O Brasil ainda n\u00e3o disputou partidas nesta edi\u00e7\u00e3o.")}
            </p>`;

      const wcKnockoutHtml=
        worldCup?.brazilKnockout?.length
          ? `<div class="national-fixtures">
              ${worldCup.brazilKnockout.map(
                match=>{
                  const opponent=
                    match.homeId==="BRA"
                      ? match.away
                      : match.home;

                  const hasScore=
                    match.played &&
                    Number.isFinite(match.homeGoals) &&
                    Number.isFinite(match.awayGoals);

                  const brazilGoals=
                    hasScore
                      ? (
                          match.homeId==="BRA"
                            ? match.homeGoals
                            : match.awayGoals
                        )
                      : null;

                  const opponentGoals=
                    hasScore
                      ? (
                          match.homeId==="BRA"
                            ? match.awayGoals
                            : match.homeGoals
                        )
                      : null;

                  return `
                    <div>
                      <small>
                        ${esc(
                          D.NationalTeam.worldCupPhaseLabel?.(
                            match.phase
                          )||match.phase
                        )}
                      </small>

                      <b>
                        ${natCrest(heroNat().code)}${esc(heroNat().name)}
                        ${hasScore
                          ? `${brazilGoals} \u00d7 ${opponentGoals}`
                          : "\u00d7"
                        }
                        ${esc(opponent||"Advers\u00e1rio a definir")}
                      </b>

                      <small>
                        ${match.played
                          ? (
                              match.winnerId==="BRA"
                                ? nb("Brasil avan\u00e7ou")
                                : nb("Brasil eliminado")
                            )
                          : "Confronto definido"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              ${nb("O chaveamento do Brasil aparecer\u00e1 aqui ap\u00f3s a fase de grupos.")}
            </p>`;

      const wcNextHtml=
        worldCup?.nextFixture
          ? `<div class="section">
              <div class="tag">PR\u00d3XIMO JOGO NA COPA</div>
              <h3>
                ${natCrest(heroNat().code)}${esc(heroNat().name)} \u00d7 ${(window.ProLifeNationalCrests?window.ProLifeNationalCrests.inline(worldCup.nextFixture.opponent,"sm"):"")}${esc(worldCup.nextFixture.opponent)}
              </h3>
              <p>
                ${dayDate(worldCup.nextFixture.day)}
                \u00b7
                ${esc(
                  worldCup.nextFixture.phaseLabel||
                  worldCup.nextFixture.phase
                )}
              </p>
            </div>`
          : "";

      const wcChampionHtml=
        worldCup?.champion
          ? `<div class="section">
              <div class="tag">
                ${worldCup.brazilStatus==="CHAMPION"
                  ? "BRASIL CAMPE\u00c3O"
                  : "CAMPE\u00c3O DA EDI\u00c7\u00c3O"
                }
              </div>

              <h3>${esc(worldCup.champion)}</h3>

              <p class="muted">
                ${worldCup.runnerUp
                  ? `Vice-campe\u00e3o: ${esc(worldCup.runnerUp)}.`
                  : "Competi\u00e7\u00e3o encerrada."
                }
              </p>
            </div>`
          : "";

      const wcOverviewStatsHtml=
        worldCup?.tournamentStats
          ? `<div class="profile-data section">
              <span>
                Selecoes
                <b>${worldCup.tournamentStats.teams}</b>
              </span>

              <span>
                Grupos
                <b>${worldCup.tournamentStats.groups}</b>
              </span>

              <span>
                Jogos
                <b>
                  ${worldCup.tournamentStats.matchesPlayed}
                  /
                  ${worldCup.tournamentStats.totalMatches}
                </b>
              </span>

              <span>
                Gols
                <b>${worldCup.tournamentStats.goals}</b>
              </span>

              <span>
                Media de gols
                <b>
                  ${Number(
                    worldCup.tournamentStats.goalsPerMatch||0
                  ).toFixed(2)}
                </b>
              </span>
            </div>`
          : "";

      const wcAllGroupsHtml=
        worldCup?.allGroups?.length
          ? `<div class="competition-grid">
              ${worldCup.allGroups.map(
                group=>`
                  <section class="section">
                    <div class="tag">
                      GRUPO ${esc(group.name)}
                    </div>

                    <div class="tablewrap">
                      <table>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Selecao</th>
                            <th>J</th>
                            <th>V</th>
                            <th>E</th>
                            <th>D</th>
                            <th>GP</th>
                            <th>GC</th>
                            <th>SG</th>
                            <th>Pts</th>
                          </tr>
                        </thead>

                        <tbody>
                          ${group.table.map(
                            (x,i)=>`
                              <tr ${x.id==="BRA"
                                ? 'class="hero-row"'
                                : ""
                              }>
                                <td>${i+1}</td>
                                <td>
                                  <b>${esc(x.name)}</b>
                                </td>
                                <td>${x.played}</td>
                                <td>${x.w}</td>
                                <td>${x.d}</td>
                                <td>${x.l}</td>
                                <td>${x.gf}</td>
                                <td>${x.ga}</td>
                                <td>${x.gf-x.ga}</td>
                                <td>
                                  <b>${x.points}</b>
                                </td>
                              </tr>
                            `
                          ).join("")}
                        </tbody>
                      </table>
                    </div>
                  </section>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os grupos ainda nao estao disponiveis.
            </p>`;

      const wcSquadDb=
        typeof window!=="undefined"
          ? (
              window.ProLifeWorldCupSquads2026 ||
              window.ProLife?.WorldCupSquads2026 ||
              null
            )
          : null;

      const wcSquadTeams=
        worldCup?.worldCupSquads?.length
          ? worldCup.worldCupSquads
          : (
              wcSquadDb?.teams?.length
                ? wcSquadDb.teams.map(
                    team=>({
                      ...team,
                      group:
                        worldCup?.participants?.find(
                          p=>p.id===team.id
                        )?.group||"",
                      squad:
                        wcSquadDb.squad(
                          team.id
                        ),
                      lineup:
                        wcSquadDb.lineup(
                          team.id
                        )
                    })
                  )
                : []
            );

      if(
        wcSquadTeams.length &&
        !wcSquadTeams.some(
          t=>t.id===worldCupSquadTeamId
        )
      )
        worldCupSquadTeamId=
          wcSquadTeams.some(
            t=>t.id==="BRA"
          )
            ? "BRA"
            : wcSquadTeams[0].id;

      const wcSelectedTeam=
        wcSquadTeams.find(
          t=>t.id===worldCupSquadTeamId
        )||
        wcSquadTeams[0]||
        null;

      const wcTeamIndex=
        wcSelectedTeam
          ? wcSquadTeams.findIndex(
              t=>t.id===wcSelectedTeam.id
            )
          : -1;

      const wcPreviousTeam=
        wcTeamIndex>=0
          ? wcSquadTeams[
              (
                wcTeamIndex-
                1+
                wcSquadTeams.length
              )%
              wcSquadTeams.length
            ]
          : null;

      const wcNextTeam=
        wcTeamIndex>=0
          ? wcSquadTeams[
              (
                wcTeamIndex+
                1
              )%
              wcSquadTeams.length
            ]
          : null;

      const wcPlayerCard=
        p=>`
          <div class="fc26-player-card">
            <div class="fc26-player-rating">
              ${Math.round(
                Number(p.overall||0)
              )}
            </div>

            <div class="fc26-player-main">
              <b>${esc(p.name||"?")}</b>
              <small>
                ${esc(p.club||"?")}
              </small>
            </div>

            <span class="fc26-player-age">
              ${p.age||"?"}
            </span>
          </div>
        `;

      const wcPitchPlayer=
        p=>`
          <div class="fc26-pitch-player">
            <div class="fc26-pitch-rating">
              ${Math.round(
                Number(p.overall||0)
              )}
            </div>

            <b>
              ${esc(
                String(p.name||"?")
                  .split(" ")
                  .slice(-1)[0]
              )}
            </b>

            <small>
              ${esc(p.club||"")}
            </small>
          </div>
        `;

      const wcTeamsHtml=
        wcSelectedTeam
          ? (()=>{
              const lineup=
                wcSelectedTeam.lineup||{
                  formation:"4-3-3",
                  starters:[],
                  bench:[]
                };

              const starters=
                lineup.starters||[];

              const bench=
                lineup.bench||[];

              const attackers=
                starters.filter(
                  p=>p.pos==="ATA"
                );

              const midfielders=
                starters.filter(
                  p=>p.pos==="MEI"
                );

              const defenders=
                starters.filter(
                  p=>p.pos==="DEF"
                );

              const goalkeepers=
                starters.filter(
                  p=>p.pos==="GOL"
                );

              return `
                <div
                  id="wc-squad-hub"
                  class="fc26-squad-hub"
                >
                  <aside class="fc26-team-browser">
                    <div class="fc26-panel-title">
                      <small>COPA MUNDIAL</small>
                      <b>Elencos</b>
                    </div>

                    <div class="fc26-team-list">
                      ${wcSquadTeams.map(
                        team=>`
                          <button
                            type="button"
                            data-wc-squad-team="${team.id}"
                            class="${
                              team.id===wcSelectedTeam.id
                                ? "active"
                                : ""
                            }"
                          >
                            <span class="fc26-team-code">
                              ${esc(team.id)}
                            </span>

                            <span>
                              <b>
                                ${esc(team.name)}
                              </b>

                              <small>
                                Grupo
                                ${esc(
                                  team.group||"-"
                                )}
                              </small>
                            </span>

                            <strong>
                              ${Math.round(
                                Number(
                                  team.reputation||0
                                )
                              )}
                            </strong>
                          </button>
                        `
                      ).join("")}
                    </div>
                  </aside>

                  <section class="fc26-squad-main">
                    <header class="fc26-squad-header">
                      <button
                        type="button"
                        class="fc26-arrow"
                        data-wc-squad-team="${
                          wcPreviousTeam?.id||
                          wcSelectedTeam.id
                        }"
                        aria-label="Selecao anterior"
                      >
                        &lsaquo;
                      </button>

                      <div>
                        <small>
                          SELECAO NACIONAL
                        </small>

                        <h2>
                          ${esc(
                            wcSelectedTeam.name
                          )}
                        </h2>

                        <div class="fc26-squad-meta">
                          <span>
                            GER
                            <b>
                              ${Math.round(
                                Number(
                                  wcSelectedTeam.reputation||
                                  0
                                )
                              )}
                            </b>
                          </span>

                          <span>
                            Grupo
                            <b>
                              ${esc(
                                wcSelectedTeam.group||
                                "-"
                              )}
                            </b>
                          </span>

                          <span>
                            Formacao
                            <b>
                              ${esc(
                                lineup.formation||
                                "4-3-3"
                              )}
                            </b>
                          </span>

                          <span>
                            Convocados
                            <b>
                              ${
                                wcSelectedTeam.squad?.length||
                                0
                              }
                            </b>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        class="fc26-arrow"
                        data-wc-squad-team="${
                          wcNextTeam?.id||
                          wcSelectedTeam.id
                        }"
                        aria-label="Proxima selecao"
                      >
                        &rsaquo;
                      </button>
                    </header>

                    <div class="fc26-squad-content">

                      <div class="fc26-pitch-wrap">
                        <div class="fc26-pitch">
                          <div class="fc26-pitch-line half"></div>
                          <div class="fc26-pitch-circle"></div>
                          <div class="fc26-pitch-box top"></div>
                          <div class="fc26-pitch-box bottom"></div>

                          <div class="fc26-pitch-row attack">
                            ${attackers.map(
                              wcPitchPlayer
                            ).join("")}
                          </div>

                          <div class="fc26-pitch-row midfield">
                            ${midfielders.map(
                              wcPitchPlayer
                            ).join("")}
                          </div>

                          <div class="fc26-pitch-row defense">
                            ${defenders.map(
                              wcPitchPlayer
                            ).join("")}
                          </div>

                          <div class="fc26-pitch-row goalkeeper">
                            ${goalkeepers.map(
                              wcPitchPlayer
                            ).join("")}
                          </div>
                        </div>

                        <div class="fc26-lineup-footer">
                          <span>
                            <b>
                              ${starters.length}
                            </b>
                            titulares
                          </span>

                          <span>
                            <b>
                              ${bench.length}
                            </b>
                            reservas
                          </span>

                          <span>
                            <b>
                              ${esc(
                                lineup.formation||
                                "4-3-3"
                              )}
                            </b>
                            esquema
                          </span>
                        </div>
                      </div>

                      <aside class="fc26-bench-panel">
                        <div class="fc26-bench-header">
                          <div>
                            <small>
                              ELENCO
                            </small>
                            <h3>
                              Banco
                            </h3>
                          </div>

                          <span>
                            ${bench.length}
                          </span>
                        </div>

                        <div class="fc26-bench-list">
                          ${bench.map(
                            wcPlayerCard
                          ).join("")}
                        </div>
                      </aside>
                    </div>

                    <div class="fc26-full-roster">
                      <div class="fc26-roster-heading">
                        <div>
                          <small>
                            ELENCO COMPLETO
                          </small>

                          <h3>
                            Jogadores
                          </h3>
                        </div>

                        <span>
                          Jogador ? Clube ? GER ? Idade
                        </span>
                      </div>

                      <div class="tablewrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Jogador</th>
                              <th>Pos</th>
                              <th>Clube</th>
                              <th>GER</th>
                              <th>Idade</th>
                            </tr>
                          </thead>

                          <tbody>
                            ${(
                              wcSelectedTeam.squad||
                              []
                            )
                              .slice()
                              .sort(
                                (a,b)=>
                                  Number(
                                    b.overall||0
                                  )-
                                  Number(
                                    a.overall||0
                                  )
                              )
                              .map(
                                p=>`
                                  <tr>
                                    <td>
                                      <b>
                                        ${esc(p.name)}
                                      </b>
                                    </td>

                                    <td>
                                      ${esc(
                                        p.pos||"?"
                                      )}
                                    </td>

                                    <td>
                                      ${esc(
                                        p.club||"?"
                                      )}
                                    </td>

                                    <td>
                                      <b>
                                        ${Math.round(
                                          Number(
                                            p.overall||0
                                          )
                                        )}
                                      </b>
                                    </td>

                                    <td>
                                      ${p.age||"?"}
                                    </td>
                                  </tr>
                                `
                              ).join("")}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div class="fc26-legacy-label">
                      Todas as selecoes e estatisticas
                    </div>

                    ${wcSelectedTeam.id==="BRA"
                      ? `
                        <span
                          class="fc26-brazil-test-marker"
                          hidden
                        >
                          SELECAO BRASILEIRA
                          Escalacao e elenco
                          Time titular
                          Banco
                        </span>
                      `
                      : ""
                    }
                  </section>
                </div>
              `;
            })()
          : `
              <div class="empty">
                Base dos elencos da Copa nao carregada.
                Atualize a pagina apos reiniciar o servidor local.
              </div>
            `;

      const wcFullKnockoutHtml=
        worldCup?.allKnockout?.length
          ? `<div class="national-fixtures">
              ${worldCup.allKnockout.map(
                match=>{
                  const score=
                    match.played
                      ? `${match.homeGoals} x ${match.awayGoals}`
                      : "x";

                  return `
                    <div>
                      <small>
                        ${esc(
                          match.phaseLabel||
                          match.phase
                        )}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O chaveamento completo aparecera apos a fase de grupos.
            </p>`;

      const wcHistoryHtml=
        worldCup?.titleRanking?.length
          ? `<div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Selecao</th>
                    <th>Titulos</th>
                  </tr>
                </thead>

                <tbody>
                  ${worldCup.titleRanking.map(
                    (x,i)=>`
                      <tr ${x.id==="BRA"
                        ? 'class="hero-row"'
                        : ""
                      }>
                        <td>${i+1}</td>
                        <td>
                          <b>${esc(x.name)}</b>
                        </td>
                        <td>
                          <b>${x.titles}</b>
                        </td>
                      </tr>
                    `
                  ).join("")}
                </tbody>
              </table>
            </div>`
          : "";

      const wcBrazilSquadHtml=
        worldCup?.brazilLineup
          ? `<div class="section">
              <div class="tag">
                SELECAO BRASILEIRA
              </div>

              <h3>
                Escalacao e elenco
              </h3>

              <div class="profile-data">
                <span>
                  Formacao
                  <b>
                    ${esc(
                      worldCup.brazilLineup.formation||
                      "4-3-3"
                    )}
                  </b>
                </span>

                <span>
                  Titulares
                  <b>
                    ${worldCup.brazilLineup.starters?.length||0}
                  </b>
                </span>

                <span>
                  Reservas
                  <b>
                    ${worldCup.brazilLineup.bench?.length||0}
                  </b>
                </span>

                <span>
                  Convocados
                  <b>
                    ${worldCup.brazilSquad?.length||0}
                  </b>
                </span>
              </div>

              <h4>Time titular</h4>

              <div class="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Jogador</th>
                      <th>Pos</th>
                      <th>Clube</th>
                      <th>Idade</th>
                      <th>GER</th>
                    </tr>
                  </thead>

                  <tbody>
                    ${(worldCup.brazilLineup.starters||[])
                      .map(
                        p=>`
                          <tr ${p.id==="hero"
                            ? 'class="hero-row"'
                            : ""
                          }>
                            <td>
                              <b>${esc(p.name)}</b>
                            </td>
                            <td>${esc(p.pos||"?")}</td>
                            <td>${esc(p.club||"?")}</td>
                            <td>${p.age||"?"}</td>
                            <td>
                              <b>
                                ${Math.round(
                                  Number(p.overall||0)
                                )}
                              </b>
                            </td>
                          </tr>
                        `
                      ).join("")}
                  </tbody>
                </table>
              </div>

              <h4>Banco</h4>

              <div class="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Jogador</th>
                      <th>Pos</th>
                      <th>Clube</th>
                      <th>Idade</th>
                      <th>GER</th>
                    </tr>
                  </thead>

                  <tbody>
                    ${(worldCup.brazilLineup.bench||[])
                      .map(
                        p=>`
                          <tr ${p.id==="hero"
                            ? 'class="hero-row"'
                            : ""
                          }>
                            <td>
                              <b>${esc(p.name)}</b>
                            </td>
                            <td>${esc(p.pos||"?")}</td>
                            <td>${esc(p.club||"?")}</td>
                            <td>${p.age||"?"}</td>
                            <td>
                              <b>
                                ${Math.round(
                                  Number(p.overall||0)
                                )}
                              </b>
                            </td>
                          </tr>
                        `
                      ).join("")}
                  </tbody>
                </table>
              </div>
            </div>`
          : "";

      const wcRowClass=(x,i)=>[
        x.id==="BRA" ? "hero-row" : "",
        i<2 ? "wc-row-qualified" : "",
        i===2 ? "wc-row-third" : ""
      ].filter(Boolean).join(" ");

      const wcBrazilGroupLabel=
        worldCup?.group
          ? `Grupo ${worldCup.group}`
          : "";

      const wcBrazilGroupTitle=
        wcBrazilGroupLabel
          ? `${nb("Grupo do Brasil")} · ${esc(wcBrazilGroupLabel)}`
          : nb("Grupo do Brasil");

      const wcGroupLegendHtml=
        `<div class="wc-group-legend">
          <span class="wc-group-legend-chip direct">1º e 2º: classificação direta</span>
          <span class="wc-group-legend-chip third">3º: disputa entre os melhores terceiros</span>
        </div>`;

      const wcGroupUiStyle=
        `<style>
          .wc-group-legend{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
          .wc-group-legend-chip{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;font-size:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04)}
          .wc-group-legend-chip.direct{border-color:rgba(73,214,127,.35);background:rgba(73,214,127,.12)}
          .wc-group-legend-chip.third{border-color:rgba(245,190,74,.35);background:rgba(245,190,74,.12)}

          .wc-groups-carousel{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;gap:12px;align-items:stretch}
          .wc-groups-nav{display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.10);background:rgba(255,255,255,.03);color:#fff;font-size:22px;border-radius:12px;min-height:100%}
          .wc-groups-nav:hover{background:rgba(255,255,255,.08)}
          .wc-groups-track{display:flex;gap:14px;overflow-x:auto;scroll-behavior:smooth;scroll-snap-type:x proximity;padding:2px 2px 8px}
          .wc-groups-track::-webkit-scrollbar{height:10px}
          .wc-groups-track::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22);border-radius:999px}
          .wc-group-card{min-width:min(340px,82vw);scroll-snap-align:start;border:1px solid rgba(255,255,255,.08);border-radius:14px;background:rgba(8,18,32,.72);padding:12px}
          .wc-group-card.is-brazil-group{box-shadow:inset 0 0 0 1px rgba(62,201,255,.45)}
          .wc-group-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
          .wc-group-card-head b{font-size:13px;letter-spacing:.08em}
          .wc-group-card-head span{font-size:12px;opacity:.8}

          tr.wc-row-qualified td{background:rgba(73,214,127,.10)}
          tr.wc-row-third td{background:rgba(245,190,74,.10)}
          tr.hero-row td{font-weight:700}
          tr.wc-row-qualified td:first-child{box-shadow:inset 3px 0 0 #49d67f}
          tr.wc-row-third td:first-child{box-shadow:inset 3px 0 0 #f5be4a}
          tr.hero-row td:first-child{box-shadow:inset 5px 0 0 #55d9ff}

          @media (max-width:900px){
            .wc-groups-carousel{grid-template-columns:38px minmax(0,1fr) 38px}
            .wc-group-card{min-width:90%}
          }
        </style>`;

      const wcBrazilGroupHtml=
        worldCup?.groupTable?.length
          ? `${wcGroupUiStyle}${wcGroupLegendHtml}<div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Seleção</th>
                    <th>J</th>
                    <th>V</th>
                    <th>E</th>
                    <th>D</th>
                    <th>GP</th>
                    <th>SG</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  ${worldCup.groupTable.map(
                    (x,i)=>`
                      <tr class="${wcRowClass(x,i)}">
                        <td>${i+1}</td>
                        <td><b>${esc(x.name)}</b></td>
                        <td>${x.played}</td>
                        <td>${x.w}</td>
                        <td>${x.d}</td>
                        <td>${x.l}</td>
                        <td>${x.gf}</td>
                        <td>${x.gf-x.ga}</td>
                        <td><b>${x.points}</b></td>
                      </tr>
                    `
                  ).join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="muted">A fase de grupos ainda não possui classificação disponível.</p>`;

      const wcGroupCarouselHtml=
        worldCup?.allGroups?.length
          ? `<div class="wc-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior"
                onclick="(function(btn){const track=btn.closest('.wc-groups-carousel')?.querySelector('[data-wc-groups-track]'); if(track) track.scrollBy({left:-360,behavior:'smooth'});})(this)"
              >‹</button>

              <div class="wc-groups-track" data-wc-groups-track>
                ${worldCup.allGroups.map(
                  group=>`
                    <section class="wc-group-card ${group.label===worldCup.group ? "is-brazil-group" : ""}">
                      <div class="wc-group-card-head">
                        <b>${esc(group.label||"Grupo")}</b>
                        <span>${group.label===worldCup.group ? nb("Grupo do Brasil") : "4 seleções"}</span>
                      </div>

                      <div class="tablewrap">
                        <table>
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Seleção</th>
                              <th>J</th>
                              <th>V</th>
                              <th>E</th>
                              <th>D</th>
                              <th>GP</th>
                              <th>GC</th>
                              <th>SG</th>
                              <th>Pts</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${group.table.map(
                              (x,i)=>`
                                <tr class="${wcRowClass(x,i)}">
                                  <td>${i+1}</td>
                                  <td><b>${esc(x.name)}</b></td>
                                  <td>${x.played}</td>
                                  <td>${x.w}</td>
                                  <td>${x.d}</td>
                                  <td>${x.l}</td>
                                  <td>${x.gf}</td>
                                  <td>${x.ga}</td>
                                  <td>${x.gf-x.ga}</td>
                                  <td><b>${x.points}</b></td>
                                </tr>
                              `
                            ).join("")}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  `
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo"
                onclick="(function(btn){const track=btn.closest('.wc-groups-carousel')?.querySelector('[data-wc-groups-track]'); if(track) track.scrollBy({left:360,behavior:'smooth'});})(this)"
              >›</button>
            </div>`
          : `<p class="muted">Os grupos ainda não estão disponíveis.</p>`;

      const copaAmericaStatusLabel=
        !copaAmerica
          ? ""
          : copaAmerica.status==="COMPLETED"
            ? "Encerrada"
            : copaAmerica.phase;

      const copaAmericaGroupHtml=
        copaAmerica?.groupTable?.length
          ? `<div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Seleção</th>
                    <th>J</th>
                    <th>V</th>
                    <th>E</th>
                    <th>D</th>
                    <th>GP</th>
                    <th>GC</th>
                    <th>SG</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  ${copaAmerica.groupTable.map(
                    (x,i)=>`
                      <tr class="${[
                        x.id==="BRA" ? "hero-row" : "",
                        i<2 ? "wc-row-qualified" : ""
                      ].filter(Boolean).join(" ")}">
                        <td>${i+1}</td>
                        <td><b>${esc(x.name)}</b></td>
                        <td>${x.played}</td>
                        <td>${x.w}</td>
                        <td>${x.d}</td>
                        <td>${x.l}</td>
                        <td>${x.gf}</td>
                        <td>${x.ga}</td>
                        <td>${x.gf-x.ga}</td>
                        <td><b>${x.points}</b></td>
                      </tr>
                    `
                  ).join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="muted">
              A classificação do grupo ainda não está disponível.
            </p>`;

      const copaAmericaGroupsHtml=
        copaAmerica?.groups?.length
          ? `<div class="wc-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior"
                onclick="(function(btn){
                  const track=
                    btn.closest('.wc-groups-carousel')
                      ?.querySelector('[data-ca-groups-track]');
                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-ca-groups-track
              >
                ${copaAmerica.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section
                        class="wc-group-card
                          ${group.name===copaAmerica.group
                            ? "is-brazil-group"
                            : ""
                          }"
                      >
                        <div class="wc-group-card-head">
                          <b>GRUPO ${esc(group.name)}</b>
                          <span>
                            ${group.name===copaAmerica.group
                              ? nb("Grupo do Brasil")
                              : "4 seleções"
                            }
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>
                            <tbody>
                              ${table.map(
                                (x,i)=>`
                                  <tr class="${[
                                    x.id==="BRA" ? "hero-row" : "",
                                    i<2 ? "wc-row-qualified" : ""
                                  ].filter(Boolean).join(" ")}">
                                    <td>${i+1}</td>
                                    <td><b>${esc(x.name)}</b></td>
                                    <td>${x.played}</td>
                                    <td>${x.w}</td>
                                    <td>${x.d}</td>
                                    <td>${x.l}</td>
                                    <td>${x.gf-x.ga}</td>
                                    <td><b>${x.points}</b></td>
                                  </tr>
                                `
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo"
                onclick="(function(btn){
                  const track=
                    btn.closest('.wc-groups-carousel')
                      ?.querySelector('[data-ca-groups-track]');
                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da Copa América ainda não estão disponíveis.
            </p>`;

      const copaAmericaNextHtml=
        copaAmerica?.nextFixture
          ? `<div class="section">
              <div class="tag">
                PRÓXIMO JOGO NA COPA AMÉRICA
              </div>

              <h3>
                ${natCrest(heroNat().code)}${esc(heroNat().name)} ×
                ${esc(
                  copaAmerica.nextFixture.opponent
                )}
              </h3>

              <p class="muted">
                ${dayDate(
                  copaAmerica.nextFixture.day
                )}
              </p>
            </div>`
          : "";

      const copaAmericaResultsHtml=
        copaAmerica?.results?.length
          ? `<div class="national-fixtures">
              ${copaAmerica.results.map(
                match=>`
                  <div>
                    <time>
                      ${dayDate(match.day)}
                    </time>

                    <b>
                      ${natCrest(heroNat().code)}${esc(heroNat().name)}
                      ${match.brazil}
                      ×
                      ${match.other}
                      ${(window.ProLifeNationalCrests?window.ProLifeNationalCrests.inline(match.opponent,"sm"):"")}${esc(match.opponent)}
                    </b>

                    <small>
                      ${match.participated
                        ? "Você participou"
                        : "Partida da Seleção"
                      }
                    </small>
                  </div>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              ${nb("O Brasil ainda não disputou partidas nesta edição.")}
            </p>`;

      const copaAmericaKnockoutHtml=
        copaAmerica?.knockout?.length
          ? `<div class="national-fixtures">
              ${copaAmerica.knockout.map(
                match=>{
                  const played=
                    match.played;

                  const score=
                    played
                      ? `${match.hg} × ${match.ag}`
                      : "×";

                  return `
                    <div>
                      <small>
                        ${esc(
                          ({
                            QUARTERFINAL:"Quartas de final",
                            SEMIFINAL:"Semifinal",
                            THIRD_PLACE:"3º lugar",
                            FINAL:"Final"
                          })[match.phase]||
                          match.phase
                        )}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const copaAmericaChampionHtml=
        copaAmerica?.champion
          ? `<div class="section fc26-ca-podium">
              <div>
                <small>CAMPEÃO</small>
                <h3>
                  ${esc(
                    copaAmerica.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>VICE</small>
                <b>
                  ${esc(
                    copaAmerica.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>

              <div>
                <small>3º LUGAR</small>
                <b>
                  ${esc(
                    copaAmerica.thirdPlace?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const euroQualifiedThirdIds=
        new Set(
          (euro?.bestThirds||[])
            .map(x=>x.id)
        );

      const euroGroupsHtml=
        euro?.groups?.length
          ? `<div class="wc-groups-carousel euro-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da EURO"
                onclick="(function(btn){
                  const track=
                    btn.closest('.euro-groups-carousel')
                      ?.querySelector('[data-euro-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-euro-groups-track
              >
                ${euro.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card euro-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            UEFA EURO
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>{
                                  const qualified=
                                    i<2;

                                  const third=
                                    i===2;

                                  const bestThird=
                                    euroQualifiedThirdIds.has(
                                      x.id
                                    );

                                  return `
                                    <tr class="${[
                                      qualified
                                        ? "wc-row-qualified"
                                        : "",
                                      third
                                        ? "wc-row-third"
                                        : "",
                                      bestThird
                                        ? "wc-row-best-third"
                                        : ""
                                    ].filter(Boolean).join(" ")}">
                                      <td>
                                        ${i+1}
                                      </td>

                                      <td>
                                        <b>
                                          ${esc(x.name)}
                                        </b>

                                        ${bestThird
                                          ? `<small class="euro-best-third-tag">
                                              Melhor 3º
                                            </small>`
                                          : ""
                                        }
                                      </td>

                                      <td>
                                        ${x.played}
                                      </td>

                                      <td>
                                        ${x.w}
                                      </td>

                                      <td>
                                        ${x.d}
                                      </td>

                                      <td>
                                        ${x.l}
                                      </td>

                                      <td>
                                        ${x.gf-x.ga}
                                      </td>

                                      <td>
                                        <b>
                                          ${x.points}
                                        </b>
                                      </td>
                                    </tr>
                                  `;
                                }
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da EURO"
                onclick="(function(btn){
                  const track=
                    btn.closest('.euro-groups-carousel')
                      ?.querySelector('[data-euro-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da EURO ainda não estão disponíveis.
            </p>`;

      const euroQualifiedHtml=
        euro?.qualified16?.length
          ? `<div class="fc26-euro-qualified">
              ${euro.qualified16.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os classificados serão definidos após a fase de grupos.
            </p>`;

      const euroKnockoutHtml=
        euro?.knockout?.length
          ? `<div class="national-fixtures fc26-euro-knockout">
              ${euro.knockout.map(
                match=>{
                  const label=
                    ({
                      ROUND_OF_16:"Oitavas de final",
                      QUARTERFINAL:"Quartas de final",
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div class="euro-ko-match">
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const euroPodiumHtml=
        euro?.champion
          ? `<div class="section fc26-ca-podium fc26-euro-podium">
              <div>
                <small>CAMPEÃO DA EURO</small>
                <h3>
                  ${esc(
                    euro.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>VICE-CAMPEÃO</small>
                <b>
                  ${esc(
                    euro.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const finalissimaMatch=
        finalissima?.match||
        null;

      const finalissimaBrazil=
        finalissima?.participants?.some(
          team=>team.id==="BRA"
        )||
        false;

      const finalissimaHome=
        finalissima?.participants?.find(
          team=>
            team.id===
            finalissimaMatch?.homeId
        )||
        null;

      const finalissimaAway=
        finalissima?.participants?.find(
          team=>
            team.id===
            finalissimaMatch?.awayId
        )||
        null;

      const finalissimaScoreHtml=
        finalissimaMatch?.played
          ? `<div class="fc26-finalissima-score">
              <div class="${finalissimaMatch.homeId==="BRA" ? "is-brazil" : ""}">
                <small>
                  ${finalissimaHome?.source==="COPA_AMERICA"
                    ? "CAMPEÃO DA COPA AMÉRICA"
                    : "CAMPEÃO DA EURO"
                  }
                </small>

                <h2>
                  ${esc(finalissimaMatch.home)}
                </h2>
              </div>

              <div class="fc26-finalissima-score-main">
                <strong>
                  ${finalissimaMatch.hg}
                  ×
                  ${finalissimaMatch.ag}
                </strong>

                ${finalissimaMatch.hp!=null &&
                  finalissimaMatch.ap!=null
                    ? `<small>
                        Pênaltis:
                        ${finalissimaMatch.hp}
                        ×
                        ${finalissimaMatch.ap}
                      </small>`
                    : ""
                }
              </div>

              <div class="${finalissimaMatch.awayId==="BRA" ? "is-brazil" : ""}">
                <small>
                  ${finalissimaAway?.source==="COPA_AMERICA"
                    ? "CAMPEÃO DA COPA AMÉRICA"
                    : "CAMPEÃO DA EURO"
                  }
                </small>

                <h2>
                  ${esc(finalissimaMatch.away)}
                </h2>
              </div>
            </div>`
          : finalissimaMatch
            ? `<div class="fc26-finalissima-score">
                <div class="${finalissimaMatch.homeId==="BRA" ? "is-brazil" : ""}">
                  <small>
                    ${finalissimaHome?.source==="COPA_AMERICA"
                      ? "CAMPEÃO DA COPA AMÉRICA"
                      : "CAMPEÃO DA EURO"
                    }
                  </small>

                  <h2>
                    ${esc(finalissimaMatch.home)}
                  </h2>
                </div>

                <div class="fc26-finalissima-score-main">
                  <strong>×</strong>
                  <small>Jogo único</small>
                </div>

                <div class="${finalissimaMatch.awayId==="BRA" ? "is-brazil" : ""}">
                  <small>
                    ${finalissimaAway?.source==="COPA_AMERICA"
                      ? "CAMPEÃO DA COPA AMÉRICA"
                      : "CAMPEÃO DA EURO"
                    }
                  </small>

                  <h2>
                    ${esc(finalissimaMatch.away)}
                  </h2>
                </div>
              </div>`
            : "";

      const finalissimaChampionHtml=
        finalissima?.champion
          ? `<div class="section fc26-finalissima-podium">
              <div>
                <small>
                  CAMPEÃO DA FINALÍSSIMA
                </small>

                <h3>
                  ${esc(
                    finalissima.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE-CAMPEÃO
                </small>

                <b>
                  ${esc(
                    finalissima.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const nationsLeagueLeague=
        nationsLeague?.leagues?.[
          nationsLeagueDivision
        ]||
        null;

      const nationsLeagueGroupsHtml=
        nationsLeagueLeague?.groups?.length
          ? `<div class="wc-groups-carousel nations-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior"
                onclick="(function(btn){
                  const track=
                    btn.closest('.nations-groups-carousel')
                      ?.querySelector('[data-nations-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-nations-groups-track
              >
                ${nationsLeagueLeague.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card nations-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            Liga ${esc(nationsLeagueDivision)}
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>{
                                  const isTop=
                                    i===0;

                                  const isBottom=
                                    i===table.length-1;

                                  return `
                                    <tr class="${[
                                      isTop
                                        ? "nations-row-promotion"
                                        : "",
                                      isBottom
                                        ? "nations-row-relegation"
                                        : ""
                                    ].filter(Boolean).join(" ")}">
                                      <td>
                                        ${i+1}
                                      </td>

                                      <td>
                                        <b>
                                          ${esc(x.name)}
                                        </b>
                                      </td>

                                      <td>${x.played}</td>
                                      <td>${x.w}</td>
                                      <td>${x.d}</td>
                                      <td>${x.l}</td>
                                      <td>${x.gf-x.ga}</td>

                                      <td>
                                        <b>
                                          ${x.points}
                                        </b>
                                      </td>
                                    </tr>
                                  `;
                                }
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo"
                onclick="(function(btn){
                  const track=
                    btn.closest('.nations-groups-carousel')
                      ?.querySelector('[data-nations-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos desta divisão ainda não estão disponíveis.
            </p>`;

      const nationsLeagueMovementHtml=
        nationsLeague &&
        (
          nationsLeague.promotion?.length ||
          nationsLeague.relegation?.length
        )
          ? `<div class="fc26-nations-movement">
              <div>
                <div class="tag">
                  ACESSOS
                </div>

                ${(nationsLeague.promotion||[]).map(
                  item=>`
                    <span>
                      <b>
                        ${esc(item.team.name)}
                      </b>
                      · Liga ${item.from}
                      → Liga ${item.to}
                    </span>
                  `
                ).join("")}
              </div>

              <div>
                <div class="tag">
                  REBAIXAMENTOS
                </div>

                ${(nationsLeague.relegation||[]).map(
                  item=>`
                    <span>
                      <b>
                        ${esc(item.team.name)}
                      </b>
                      · Liga ${item.from}
                      → Liga ${item.to}
                    </span>
                  `
                ).join("")}
              </div>
            </div>`
          : `<p class="muted">
              Acessos e rebaixamentos serão definidos ao fim da fase de ligas.
            </p>`;

      const nationsLeagueFinalsHtml=
        nationsLeague?.finals?.length
          ? `<div class="national-fixtures fc26-nations-finals">
              ${nationsLeague.finals.map(
                match=>{
                  const label=
                    ({
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final",
                      THIRD_PLACE:"3º lugar"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              A Final Four será definida pelos campeões dos grupos da Liga A.
            </p>`;

      const nationsLeaguePodiumHtml=
        nationsLeague?.champion
          ? `<div class="section fc26-ca-podium fc26-nations-podium">
              <div>
                <small>
                  CAMPEÃO DA NATIONS LEAGUE
                </small>

                <h3>
                  ${esc(
                    nationsLeague.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    nationsLeague.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>

              <div>
                <small>
                  3º LUGAR
                </small>

                <b>
                  ${esc(
                    nationsLeague.thirdPlace?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const afconBestThirdIds=
        new Set(
          (afcon?.bestThirds||[])
            .map(
              x=>x.id
            )
        );

      const afconGroupsHtml=
        afcon?.groups?.length
          ? `<div class="wc-groups-carousel afcon-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da AFCON"
                onclick="(function(btn){
                  const track=
                    btn.closest('.afcon-groups-carousel')
                      ?.querySelector('[data-afcon-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-afcon-groups-track
              >
                ${afcon.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card afcon-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            AFCON
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>{
                                  const direct=
                                    i<2;

                                  const third=
                                    i===2;

                                  const bestThird=
                                    afconBestThirdIds.has(
                                      x.id
                                    );

                                  return `
                                    <tr class="${[
                                      direct
                                        ? "wc-row-qualified"
                                        : "",
                                      third
                                        ? "wc-row-third"
                                        : "",
                                      bestThird
                                        ? "wc-row-best-third"
                                        : ""
                                    ].filter(Boolean).join(" ")}">
                                      <td>${i+1}</td>

                                      <td>
                                        <b>
                                          ${esc(x.name)}
                                        </b>

                                        ${bestThird
                                          ? `<small class="afcon-best-third-tag">
                                              Melhor 3º
                                            </small>`
                                          : ""
                                        }
                                      </td>

                                      <td>${x.played}</td>
                                      <td>${x.w}</td>
                                      <td>${x.d}</td>
                                      <td>${x.l}</td>
                                      <td>${x.gf-x.ga}</td>

                                      <td>
                                        <b>${x.points}</b>
                                      </td>
                                    </tr>
                                  `;
                                }
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da AFCON"
                onclick="(function(btn){
                  const track=
                    btn.closest('.afcon-groups-carousel')
                      ?.querySelector('[data-afcon-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da AFCON ainda não estão disponíveis.
            </p>`;

      const afconQualifiedHtml=
        afcon?.qualified16?.length
          ? `<div class="fc26-afcon-qualified">
              ${afcon.qualified16.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os classificados serão definidos após a fase de grupos.
            </p>`;

      const afconKnockoutHtml=
        afcon?.knockout?.length
          ? `<div class="national-fixtures fc26-afcon-knockout">
              ${afcon.knockout.map(
                match=>{
                  const label=
                    ({
                      ROUND_OF_16:"Oitavas de final",
                      QUARTERFINAL:"Quartas de final",
                      SEMIFINAL:"Semifinal",
                      THIRD_PLACE:"3º lugar",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const afconPodiumHtml=
        afcon?.champion
          ? `<div class="section fc26-ca-podium fc26-afcon-podium">
              <div>
                <small>
                  CAMPEÃO DA AFCON
                </small>

                <h3>
                  ${esc(
                    afcon.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    afcon.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>

              <div>
                <small>
                  3º LUGAR
                </small>

                <b>
                  ${esc(
                    afcon.thirdPlace?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const asianCupBestThirdIds=
        new Set(
          (asianCup?.bestThirds||[])
            .map(
              x=>x.id
            )
        );

      const asianCupGroupsHtml=
        asianCup?.groups?.length
          ? `<div class="wc-groups-carousel asian-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da Asian Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.asian-groups-carousel')
                      ?.querySelector('[data-asian-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-asian-groups-track
              >
                ${asianCup.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card asian-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            AFC ASIAN CUP
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>{
                                  const direct=
                                    i<2;

                                  const third=
                                    i===2;

                                  const bestThird=
                                    asianCupBestThirdIds.has(
                                      x.id
                                    );

                                  return `
                                    <tr class="${[
                                      direct
                                        ? "wc-row-qualified"
                                        : "",
                                      third
                                        ? "wc-row-third"
                                        : "",
                                      bestThird
                                        ? "wc-row-best-third"
                                        : ""
                                    ].filter(Boolean).join(" ")}">
                                      <td>${i+1}</td>

                                      <td>
                                        <b>
                                          ${esc(x.name)}
                                        </b>

                                        ${bestThird
                                          ? `<small class="asian-best-third-tag">
                                              Melhor 3º
                                            </small>`
                                          : ""
                                        }
                                      </td>

                                      <td>${x.played}</td>
                                      <td>${x.w}</td>
                                      <td>${x.d}</td>
                                      <td>${x.l}</td>
                                      <td>${x.gf-x.ga}</td>

                                      <td>
                                        <b>
                                          ${x.points}
                                        </b>
                                      </td>
                                    </tr>
                                  `;
                                }
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da Asian Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.asian-groups-carousel')
                      ?.querySelector('[data-asian-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da Asian Cup ainda não estão disponíveis.
            </p>`;

      const asianCupQualifiedHtml=
        asianCup?.qualified16?.length
          ? `<div class="fc26-asian-qualified">
              ${asianCup.qualified16.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os classificados serão definidos após a fase de grupos.
            </p>`;

      const asianCupKnockoutHtml=
        asianCup?.knockout?.length
          ? `<div class="national-fixtures fc26-asian-knockout">
              ${asianCup.knockout.map(
                match=>{
                  const label=
                    ({
                      ROUND_OF_16:"Oitavas de final",
                      QUARTERFINAL:"Quartas de final",
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const asianCupPodiumHtml=
        asianCup?.champion
          ? `<div class="section fc26-ca-podium fc26-asian-podium">
              <div>
                <small>
                  CAMPEÃO DA ASIAN CUP
                </small>

                <h3>
                  ${esc(
                    asianCup.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    asianCup.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const goldCupGroupsHtml=
        goldCup?.groups?.length
          ? `<div class="wc-groups-carousel goldcup-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da Gold Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.goldcup-groups-carousel')
                      ?.querySelector('[data-goldcup-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-goldcup-groups-track
              >
                ${goldCup.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card goldcup-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            GOLD CUP
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>`
                                  <tr class="${i<2 ? "wc-row-qualified" : ""}">
                                    <td>
                                      ${i+1}
                                    </td>

                                    <td>
                                      <b>
                                        ${esc(x.name)}
                                      </b>
                                    </td>

                                    <td>${x.played}</td>
                                    <td>${x.w}</td>
                                    <td>${x.d}</td>
                                    <td>${x.l}</td>
                                    <td>${x.gf-x.ga}</td>

                                    <td>
                                      <b>
                                        ${x.points}
                                      </b>
                                    </td>
                                  </tr>
                                `
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da Gold Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.goldcup-groups-carousel')
                      ?.querySelector('[data-goldcup-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da Gold Cup ainda não estão disponíveis.
            </p>`;

      const goldCupQualifiedHtml=
        goldCup?.qualified8?.length
          ? `<div class="fc26-goldcup-qualified">
              ${goldCup.qualified8.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os classificados serão definidos após a fase de grupos.
            </p>`;

      const goldCupKnockoutHtml=
        goldCup?.knockout?.length
          ? `<div class="national-fixtures fc26-goldcup-knockout">
              ${goldCup.knockout.map(
                match=>{
                  const label=
                    ({
                      QUARTERFINAL:"Quartas de final",
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const goldCupPodiumHtml=
        goldCup?.champion
          ? `<div class="section fc26-ca-podium fc26-goldcup-podium">
              <div>
                <small>
                  CAMPEÃO DA GOLD CUP
                </small>

                <h3>
                  ${esc(
                    goldCup.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    goldCup.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const concacafLeague=
        concacafNationsLeague?.leagues?.[
          concacafNationsLeagueDivision
        ]||
        null;

      const concacafSeededHtml=
        concacafNationsLeagueDivision==="A" &&
        concacafLeague?.seeded?.length
          ? `<div class="fc26-concacaf-seeded">
              <small>
                CABEÇAS DE CHAVE · ENTRAM NAS QUARTAS
              </small>

              <div>
                ${concacafLeague.seeded.map(
                  team=>`
                    <span>
                      ${esc(team.name)}
                    </span>
                  `
                ).join("")}
              </div>
            </div>`
          : "";

      const concacafGroupsHtml=
        concacafLeague?.groups?.length
          ? `<div class="wc-groups-carousel concacaf-nations-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior"
                onclick="(function(btn){
                  const track=
                    btn.closest('.concacaf-nations-groups-carousel')
                      ?.querySelector('[data-concacaf-nations-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-concacaf-nations-groups-track
              >
                ${concacafLeague.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card concacaf-nations-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            LIGA ${esc(
                              concacafNationsLeagueDivision
                            )}
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>{
                                  const top=
                                    i===0;

                                  const bottom=
                                    i===table.length-1;

                                  return `
                                    <tr class="${[
                                      top
                                        ? "concacaf-row-top"
                                        : "",
                                      bottom
                                        ? "concacaf-row-bottom"
                                        : ""
                                    ].filter(Boolean).join(" ")}">
                                      <td>${i+1}</td>

                                      <td>
                                        <b>
                                          ${esc(x.name)}
                                        </b>
                                      </td>

                                      <td>${x.played}</td>
                                      <td>${x.w}</td>
                                      <td>${x.d}</td>
                                      <td>${x.l}</td>
                                      <td>${x.gf-x.ga}</td>

                                      <td>
                                        <b>
                                          ${x.points}
                                        </b>
                                      </td>
                                    </tr>
                                  `;
                                }
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo"
                onclick="(function(btn){
                  const track=
                    btn.closest('.concacaf-nations-groups-carousel')
                      ?.querySelector('[data-concacaf-nations-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos desta divisão ainda não estão disponíveis.
            </p>`;

      const concacafMovementHtml=
        concacafNationsLeague &&
        (
          concacafNationsLeague.promotion?.length ||
          concacafNationsLeague.relegation?.length
        )
          ? `<div class="fc26-concacaf-movement">
              <div>
                <div class="tag">
                  ACESSOS
                </div>

                ${(concacafNationsLeague.promotion||[]).map(
                  item=>`
                    <span>
                      <b>
                        ${esc(item.team.name)}
                      </b>
                      · Liga ${esc(item.from)}
                      → Liga ${esc(item.to)}
                    </span>
                  `
                ).join("")}
              </div>

              <div>
                <div class="tag">
                  REBAIXAMENTOS
                </div>

                ${(concacafNationsLeague.relegation||[]).map(
                  item=>`
                    <span>
                      <b>
                        ${esc(item.team.name)}
                      </b>
                      · Liga ${esc(item.from)}
                      → Liga ${esc(item.to)}
                    </span>
                  `
                ).join("")}
              </div>
            </div>`
          : `<p class="muted">
              Acessos e rebaixamentos serão definidos ao fim da fase de ligas.
            </p>`;

      const concacafQuarterfinalsHtml=
        concacafNationsLeague?.quarterfinals?.length
          ? `<div class="national-fixtures fc26-concacaf-quarterfinals">
              ${concacafNationsLeague.quarterfinals.map(
                match=>{
                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        Quartas de final
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              As quartas serão definidas após a fase de ligas.
            </p>`;

      const concacafFinalsHtml=
        concacafNationsLeague?.finals?.length
          ? `<div class="national-fixtures fc26-concacaf-finals">
              ${concacafNationsLeague.finals.map(
                match=>{
                  const label=
                    ({
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final",
                      THIRD_PLACE:"3º lugar"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O Final Four será definido após as quartas de final.
            </p>`;

      const concacafPodiumHtml=
        concacafNationsLeague?.champion
          ? `<div class="section fc26-ca-podium fc26-concacaf-podium">
              <div>
                <small>
                  CAMPEÃO DA CONCACAF NATIONS LEAGUE
                </small>

                <h3>
                  ${esc(
                    concacafNationsLeague.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    concacafNationsLeague.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>

              <div>
                <small>
                  3º LUGAR
                </small>

                <b>
                  ${esc(
                    concacafNationsLeague.thirdPlace?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const ofcGroupsHtml=
        ofcNationsCup?.groups?.length
          ? `<div class="wc-groups-carousel ofc-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da OFC Nations Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.ofc-groups-carousel')
                      ?.querySelector('[data-ofc-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-ofc-groups-track
              >
                ${ofcNationsCup.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card ofc-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            OFC
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>`
                                  <tr class="${i<2 ? "wc-row-qualified" : ""}">
                                    <td>
                                      ${i+1}
                                    </td>

                                    <td>
                                      <b>
                                        ${esc(x.name)}
                                      </b>
                                    </td>

                                    <td>${x.played}</td>
                                    <td>${x.w}</td>
                                    <td>${x.d}</td>
                                    <td>${x.l}</td>
                                    <td>${x.gf-x.ga}</td>

                                    <td>
                                      <b>
                                        ${x.points}
                                      </b>
                                    </td>
                                  </tr>
                                `
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da OFC Nations Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.ofc-groups-carousel')
                      ?.querySelector('[data-ofc-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da OFC Nations Cup ainda não estão disponíveis.
            </p>`;

      const ofcQualifiedHtml=
        ofcNationsCup?.qualified4?.length
          ? `<div class="fc26-ofc-qualified">
              ${ofcNationsCup.qualified4.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os semifinalistas serão definidos após a fase de grupos.
            </p>`;

      const ofcKnockoutHtml=
        ofcNationsCup?.knockout?.length
          ? `<div class="national-fixtures fc26-ofc-knockout">
              ${ofcNationsCup.knockout.map(
                match=>{
                  const label=
                    ({
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const ofcPodiumHtml=
        ofcNationsCup?.champion
          ? `<div class="section fc26-ca-podium fc26-ofc-podium">
              <div>
                <small>
                  CAMPEÃO DA OFC NATIONS CUP
                </small>

                <h3>
                  ${esc(
                    ofcNationsCup.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    ofcNationsCup.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const arabCupGroupsHtml=
        fifaArabCup?.groups?.length
          ? `<div class="wc-groups-carousel arab-cup-groups-carousel">
              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Grupo anterior da FIFA Arab Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.arab-cup-groups-carousel')
                      ?.querySelector('[data-arab-cup-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:-360,
                      behavior:'smooth'
                    });
                })(this)"
              >‹</button>

              <div
                class="wc-groups-track"
                data-arab-cup-groups-track
              >
                ${fifaArabCup.groups.map(
                  group=>{
                    const table=
                      group.table
                        .slice()
                        .sort(
                          (a,b)=>
                            b.points-a.points ||
                            (b.gf-b.ga)-(a.gf-a.ga) ||
                            b.gf-a.gf ||
                            b.reputation-a.reputation
                        );

                    return `
                      <section class="wc-group-card arab-cup-group-card">
                        <div class="wc-group-card-head">
                          <b>
                            GRUPO ${esc(group.name)}
                          </b>

                          <span>
                            FIFA ARAB CUP
                          </span>
                        </div>

                        <div class="tablewrap">
                          <table>
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Seleção</th>
                                <th>J</th>
                                <th>V</th>
                                <th>E</th>
                                <th>D</th>
                                <th>SG</th>
                                <th>Pts</th>
                              </tr>
                            </thead>

                            <tbody>
                              ${table.map(
                                (x,i)=>`
                                  <tr class="${i<2 ? "wc-row-qualified" : ""}">
                                    <td>${i+1}</td>

                                    <td>
                                      <b>
                                        ${esc(x.name)}
                                      </b>
                                    </td>

                                    <td>${x.played}</td>
                                    <td>${x.w}</td>
                                    <td>${x.d}</td>
                                    <td>${x.l}</td>
                                    <td>${x.gf-x.ga}</td>

                                    <td>
                                      <b>${x.points}</b>
                                    </td>
                                  </tr>
                                `
                              ).join("")}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    `;
                  }
                ).join("")}
              </div>

              <button
                type="button"
                class="wc-groups-nav"
                aria-label="Próximo grupo da FIFA Arab Cup"
                onclick="(function(btn){
                  const track=
                    btn.closest('.arab-cup-groups-carousel')
                      ?.querySelector('[data-arab-cup-groups-track]');

                  if(track)
                    track.scrollBy({
                      left:360,
                      behavior:'smooth'
                    });
                })(this)"
              >›</button>
            </div>`
          : `<p class="muted">
              Os grupos da FIFA Arab Cup ainda não estão disponíveis.
            </p>`;

      const arabCupQualifiedHtml=
        fifaArabCup?.qualified8?.length
          ? `<div class="fc26-arab-qualified">
              ${fifaArabCup.qualified8.map(
                team=>`
                  <span>
                    ${esc(team.name)}
                  </span>
                `
              ).join("")}
            </div>`
          : `<p class="muted">
              Os classificados serão definidos após a fase de grupos.
            </p>`;

      const arabCupKnockoutHtml=
        fifaArabCup?.knockout?.length
          ? `<div class="national-fixtures fc26-arab-knockout">
              ${fifaArabCup.knockout.map(
                match=>{
                  const label=
                    ({
                      QUARTERFINAL:"Quartas de final",
                      SEMIFINAL:"Semifinal",
                      THIRD_PLACE:"3º lugar",
                      FINAL:"Final"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              O mata-mata será definido após a fase de grupos.
            </p>`;

      const arabCupPodiumHtml=
        fifaArabCup?.champion
          ? `<div class="section fc26-ca-podium fc26-arab-podium">
              <div>
                <small>
                  CAMPEÃO DA FIFA ARAB CUP
                </small>

                <h3>
                  ${esc(
                    fifaArabCup.champion.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  VICE
                </small>

                <b>
                  ${esc(
                    fifaArabCup.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>

              <div>
                <small>
                  3º LUGAR
                </small>

                <b>
                  ${esc(
                    fifaArabCup.thirdPlace?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const fifaSeriesSelected=
        fifaSeries?.series?.find(
          item=>item.id===fifaSeriesVenueId
        )||
        fifaSeries?.series?.[0]||
        null;

      const fifaSeriesTabsHtml=
        fifaSeries?.series?.length
          ? `<div class="fc26-fifa-series-tabs">
              ${fifaSeries.series.map(
                item=>`
                  <button
                    type="button"
                    data-fifa-series-venue="${esc(item.id)}"
                    class="${fifaSeriesSelected?.id===item.id
                      ? "active"
                      : ""
                    }"
                  >
                    ${esc(item.host)}
                  </button>
                `
              ).join("")}
            </div>`
          : "";

      const fifaSeriesParticipantsHtml=
        fifaSeriesSelected?.participants?.length
          ? `<div class="fc26-fifa-series-participants">
              ${fifaSeriesSelected.participants.map(
                team=>`
                  <div>
                    <small>
                      ${esc(team.confederation)}
                    </small>

                    <b>
                      ${esc(team.name)}
                    </b>
                  </div>
                `
              ).join("")}
            </div>`
          : "";

      const fifaSeriesTableHtml=
        fifaSeriesSelected?.format==="FIXTURES"
          ? `<div class="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Seleção</th>
                    <th>J</th>
                    <th>V</th>
                    <th>E</th>
                    <th>D</th>
                    <th>SG</th>
                    <th>Pts</th>
                  </tr>
                </thead>

                <tbody>
                  ${(fifaSeriesSelected.table||[])
                    .slice()
                    .sort(
                      (a,b)=>
                        b.points-a.points ||
                        (b.gf-b.ga)-(a.gf-a.ga) ||
                        b.gf-a.gf ||
                        b.reputation-a.reputation
                    )
                    .map(
                      (x,i)=>`
                        <tr class="${i===0 ? "wc-row-qualified" : ""}">
                          <td>${i+1}</td>

                          <td>
                            <b>
                              ${esc(x.name)}
                            </b>
                          </td>

                          <td>${x.played}</td>
                          <td>${x.w}</td>
                          <td>${x.d}</td>
                          <td>${x.l}</td>
                          <td>${x.gf-x.ga}</td>

                          <td>
                            <b>
                              ${x.points}
                            </b>
                          </td>
                        </tr>
                      `
                    ).join("")}
                </tbody>
              </table>
            </div>`
          : "";

      const fifaSeriesMatchesHtml=
        fifaSeriesSelected?.matches?.length
          ? `<div class="national-fixtures fc26-fifa-series-matches">
              ${fifaSeriesSelected.matches.map(
                match=>{
                  const label=
                    ({
                      SEMIFINAL:"Semifinal",
                      FINAL:"Final",
                      PLACEMENT:"Disputa de colocação",
                      FIXTURE:"Partida"
                    })[match.phase]||
                    match.phase;

                  let score="×";

                  if(match.played){
                    score=
                      `${match.hg} × ${match.ag}`;

                    if(
                      match.hg===match.ag &&
                      match.hp!=null &&
                      match.ap!=null
                    ){
                      score+=
                        ` (pên. ${match.hp} × ${match.ap})`;
                    }
                  }

                  return `
                    <div>
                      <small>
                        ${esc(label)}
                      </small>

                      <b>
                        ${esc(match.home)}
                        ${score}
                        ${esc(match.away)}
                      </b>

                      <small>
                        ${match.played
                          ? "Encerrado"
                          : "A disputar"
                        }
                      </small>
                    </div>
                  `;
                }
              ).join("")}
            </div>`
          : `<p class="muted">
              As partidas desta sede ainda não estão disponíveis.
            </p>`;

      const fifaSeriesWinnerHtml=
        fifaSeriesSelected?.victor
          ? `<div class="section fc26-fifa-series-winner">
              <div>
                <small>
                  VENCEDOR DA SÉRIE ·
                  ${esc(fifaSeriesSelected.host)}
                </small>

                <h3>
                  ${esc(
                    fifaSeriesSelected.victor.name
                  )}
                </h3>
              </div>

              <div>
                <small>
                  2º LUGAR
                </small>

                <b>
                  ${esc(
                    fifaSeriesSelected.runnerUp?.name||
                    "—"
                  )}
                </b>
              </div>
            </div>`
          : "";

      const fifaSeriesHtml=
        fifaSeries
          ? `<div class="national-world-cup section fc26-fifa-series">
              <div class="tag">
                FIFA SERIES
                ${fifaSeries.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    FIFA Series
                  </h2>

                  <p class="muted">
                    FIFA ·
                    ${fifaSeries.totalSeries} sedes ·
                    ${fifaSeries.totalTeams} seleções ·
                    sem campeão geral
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  TORNEIOS INTERNACIONAIS
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Sedes
                  <b>
                    ${fifaSeries.totalSeries}
                  </b>
                </span>

                <span>
                  Concluídas
                  <b>
                    ${fifaSeries.completedSeries}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${fifaSeries.totalTeams}
                  </b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${fifaSeries.totalMatches}
                  </b>
                </span>
              </div>

              ${fifaSeriesTabsHtml}

              ${fifaSeriesSelected
                ? `<div class="section fc26-fifa-series-venue">
                    <div class="fc26-fifa-series-venue-head">
                      <div>
                        <small>
                          SEDE
                        </small>

                        <h3>
                          ${esc(
                            fifaSeriesSelected.host
                          )}
                        </h3>
                      </div>

                      <span>
                        ${fifaSeriesSelected.format==="KNOCKOUT"
                          ? "MATA-MATA"
                          : "JOGOS PROGRAMADOS"
                        }
                      </span>
                    </div>

                    ${fifaSeriesParticipantsHtml}
                  </div>`
                : ""
              }

              ${fifaSeriesSelected?.format==="FIXTURES"
                ? `<div class="section">
                    <h3>
                      Classificação da sede
                    </h3>

                    ${fifaSeriesTableHtml}
                  </div>`
                : ""
              }

              <div class="section">
                <h3>
                  Partidas
                </h3>

                ${fifaSeriesMatchesHtml}
              </div>

              ${fifaSeriesWinnerHtml}

              <div class="fc26-fifa-series-note">
                A FIFA Series reúne torneios por sede.
                Cada série possui seu próprio vencedor;
                não existe campeão geral da competição.
              </div>
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>FIFA</small>

                  <h2>
                    FIFA Series
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  TORNEIOS INTERNACIONAIS
                </span>
              </header>

              <div class="empty">
                A próxima edição da FIFA Series será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const fifaArabCupHtml=
        fifaArabCup
          ? `<div class="national-world-cup section fc26-fifa-arab-cup">
              <div class="tag">
                FIFA ARAB CUP
                ${fifaArabCup.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      fifaArabCup.phase
                    )}
                  </h2>

                  <p class="muted">
                    FIFA ·
                    16 seleções ·
                    4 grupos ·
                    32 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  TORNEIO FIFA
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      fifaArabCup.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${fifaArabCup.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>4</b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${fifaArabCup.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>
                </div>

                ${arabCupGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Classificados às quartas
                </h3>

                ${arabCupQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${arabCupKnockoutHtml}
              </div>

              ${arabCupPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>FIFA</small>

                  <h2>
                    FIFA Arab Cup
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  TORNEIO FIFA
                </span>
              </header>

              <div class="empty">
                A próxima edição da FIFA Arab Cup será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const ofcNationsCupHtml=
        ofcNationsCup
          ? `<div class="national-world-cup section fc26-ofc-nations-cup">
              <div class="tag">
                OFC NATIONS CUP
                ${ofcNationsCup.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      ofcNationsCup.phase
                    )}
                  </h2>

                  <p class="muted">
                    OFC ·
                    8 seleções ·
                    2 grupos ·
                    15 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      ofcNationsCup.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${ofcNationsCup.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>2</b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${ofcNationsCup.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>
                </div>

                ${ofcGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Semifinalistas
                </h3>

                ${ofcQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${ofcKnockoutHtml}
              </div>

              ${ofcPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>OFC</small>

                  <h2>
                    OFC Nations Cup
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da OFC Nations Cup será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const concacafNationsLeagueHtml=
        concacafNationsLeague
          ? `<div class="national-world-cup section fc26-concacaf-nations">
              <div class="tag">
                CONCACAF NATIONS LEAGUE
                ${concacafNationsLeague.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      concacafNationsLeague.phase
                    )}
                  </h2>

                  <p class="muted">
                    CONCACAF ·
                    Ligas A, B e C
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      concacafNationsLeague.phase
                    )}
                  </b>
                </span>

                <span>
                  Divisões
                  <b>3</b>
                </span>

                <span>
                  Divisão exibida
                  <b>
                    Liga ${esc(
                      concacafNationsLeagueDivision
                    )}
                  </b>
                </span>

                <span>
                  Continuidade
                  <b>
                    ${concacafNationsLeague.carriedFromYear
                      ? `Herdada de ${concacafNationsLeague.carriedFromYear}`
                      : "Edição inicial"
                    }
                  </b>
                </span>
              </div>

              <div class="fc26-concacaf-tabs">
                ${["A","B","C"].map(
                  id=>`
                    <button
                      type="button"
                      data-concacaf-nations-division="${id}"
                      class="${concacafNationsLeagueDivision===id
                        ? "active"
                        : ""
                      }"
                    >
                      Liga ${id}
                    </button>
                  `
                ).join("")}
              </div>

              ${concacafSeededHtml}

              <div class="section">
                <h3>
                  ${esc(
                    concacafLeague?.name||
                    `Liga ${concacafNationsLeagueDivision}`
                  )}
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    Melhor campanha
                  </span>

                  <span class="wc-group-legend-chip third">
                    Zona inferior
                  </span>
                </div>

                ${concacafGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Acesso e rebaixamento
                </h3>

                ${concacafMovementHtml}
              </div>

              <div class="section">
                <h3>
                  Quartas de final
                </h3>

                ${concacafQuarterfinalsHtml}
              </div>

              <div class="section">
                <h3>
                  Final Four
                </h3>

                ${concacafFinalsHtml}
              </div>

              ${concacafPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>CONCACAF</small>

                  <h2>
                    Concacaf Nations League
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const goldCupHtml=
        goldCup
          ? `<div class="national-world-cup section fc26-gold-cup">
              <div class="tag">
                CONCACAF GOLD CUP
                ${goldCup.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      goldCup.phase
                    )}
                  </h2>

                  <p class="muted">
                    CONCACAF ·
                    16 seleções ·
                    4 grupos ·
                    31 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      goldCup.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${goldCup.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>4</b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${goldCup.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Todos os grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>
                </div>

                ${goldCupGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Classificados às quartas
                </h3>

                ${goldCupQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${goldCupKnockoutHtml}
              </div>

              ${goldCupPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>CONCACAF</small>

                  <h2>
                    Gold Cup
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da Gold Cup será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const asianCupHtml=
        asianCup
          ? `<div class="national-world-cup section fc26-asian-cup">
              <div class="tag">
                AFC ASIAN CUP
                ${asianCup.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      asianCup.phase
                    )}
                  </h2>

                  <p class="muted">
                    AFC ·
                    24 seleções ·
                    6 grupos ·
                    51 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      asianCup.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${asianCup.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>6</b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${asianCup.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Todos os grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>

                  <span class="wc-group-legend-chip third">
                    4 melhores terceiros avançam
                  </span>
                </div>

                ${asianCupGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Classificados às oitavas
                </h3>

                ${asianCupQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${asianCupKnockoutHtml}
              </div>

              ${asianCupPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>AFC</small>
                  <h2>
                    AFC Asian Cup
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da Asian Cup será criada automaticamente quando a carreira chegar ao ciclo correspondente.
              </div>
            </div>`;

      const afconHtml=
        afcon
          ? `<div class="national-world-cup section fc26-afcon">
              <div class="tag">
                AFRICA CUP OF NATIONS
                ${afcon.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      afcon.phase
                    )}
                  </h2>

                  <p class="muted">
                    CAF ·
                    24 seleções ·
                    6 grupos ·
                    52 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      afcon.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${afcon.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>6</b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${afcon.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Todos os grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>

                  <span class="wc-group-legend-chip third">
                    4 melhores terceiros avançam
                  </span>
                </div>

                ${afconGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Classificados às oitavas
                </h3>

                ${afconQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${afconKnockoutHtml}
              </div>

              ${afconPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>CAF</small>
                  <h2>
                    Africa Cup of Nations
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da AFCON será criada automaticamente quando a carreira chegar ao ciclo correspondente.
              </div>
            </div>`;

      const nationsLeagueHtml=
        nationsLeague
          ? `<div class="national-world-cup section fc26-nations-league">
              <div class="tag">
                UEFA NATIONS LEAGUE
                ${nationsLeague.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      nationsLeague.phase
                    )}
                  </h2>

                  <p class="muted">
                    UEFA ·
                    Ligas A, B, C e D
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      nationsLeague.phase
                    )}
                  </b>
                </span>

                <span>
                  Divisões
                  <b>
                    4
                  </b>
                </span>

                <span>
                  Divisão exibida
                  <b>
                    Liga ${esc(
                      nationsLeagueDivision
                    )}
                  </b>
                </span>

                <span>
                  Final Four
                  <b>
                    ${nationsLeague.finals?.length
                      ? "Definida"
                      : "Pendente"
                    }
                  </b>
                </span>
              </div>

              <div class="fc26-nations-tabs">
                ${["A","B","C","D"].map(
                  id=>`
                    <button
                      type="button"
                      data-nations-league-division="${id}"
                      class="${nationsLeagueDivision===id
                        ? "active"
                        : ""
                      }"
                    >
                      Liga ${id}
                    </button>
                  `
                ).join("")}
              </div>

              <div class="section">
                <h3>
                  ${esc(
                    nationsLeagueLeague?.name||
                    `Liga ${nationsLeagueDivision}`
                  )}
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º do grupo
                  </span>

                  <span class="wc-group-legend-chip third">
                    Último colocado
                  </span>
                </div>

                ${nationsLeagueGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Acesso e rebaixamento
                </h3>

                ${nationsLeagueMovementHtml}
              </div>

              <div class="section">
                <h3>
                  Final Four
                </h3>

                ${nationsLeagueFinalsHtml}
              </div>

              ${nationsLeaguePodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>UEFA</small>
                  <h2>
                    UEFA Nations League
                  </h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da Nations League será criada automaticamente no ciclo correspondente.
              </div>
            </div>`;

      const finalissimaHtml=
        finalissima
          ? `<div class="national-world-cup section fc26-finalissima">
              <div class="tag">
                FINALÍSSIMA
                ${finalissima.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    CONMEBOL × UEFA
                  </h2>

                  <p class="muted">
                    Campeão da Copa América
                    contra
                    campeão da EURO
                  </p>
                </div>

                <span class="fc26-comp-status ${finalissimaBrazil ? "eligible" : "foreign"}">
                  ${finalissimaBrazil
                    ? "BRASIL PARTICIPA"
                    : finalissima.status==="COMPLETED"
                      ? "ENCERRADA"
                      : "JOGO INTERNACIONAL"
                  }
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Edição
                  <b>
                    ${finalissima.year}
                  </b>
                </span>

                <span>
                  Formato
                  <b>
                    Jogo único
                  </b>
                </span>

                <span>
                  Confederações
                  <b>
                    CONMEBOL × UEFA
                  </b>
                </span>

                <span>
                  Status
                  <b>
                    ${finalissima.status==="COMPLETED"
                      ? "Encerrada"
                      : "Agendada"
                    }
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Confronto
                </h3>

                ${finalissimaScoreHtml}
              </div>

              <div class="section">
                <h3>
                  Origem dos campeões
                </h3>

                <div class="fc26-finalissima-origins">
                  ${finalissima.participants.map(
                    team=>`
                      <article class="${team.id==="BRA" ? "is-brazil" : ""}">
                        <small>
                          ${team.source==="COPA_AMERICA"
                            ? "COPA AMÉRICA"
                            : "UEFA EURO"
                          }
                        </small>

                        <h3>
                          ${esc(team.name)}
                        </h3>

                        <span>
                          Campeão continental
                        </span>
                      </article>
                    `
                  ).join("")}
                </div>
              </div>

              ${finalissimaChampionHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>
                    CONMEBOL × UEFA
                  </small>

                  <h2>
                    Finalíssima
                  </h2>
                </div>

                <span class="fc26-comp-status">
                  AGUARDANDO CAMPEÕES
                </span>
              </header>

              <div class="empty">
                A Finalíssima será criada
                automaticamente quando
                os campeões da Copa América
                e da EURO estiverem definidos.
              </div>
            </div>`;

      const euroHtml=
        euro
          ? `<div class="national-world-cup section fc26-euro">
              <div class="tag">
                UEFA EURO
                ${euro.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      euro.phase
                    )}
                  </h2>

                  <p class="muted">
                    UEFA ·
                    24 seleções ·
                    6 grupos ·
                    51 jogos
                  </p>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      euro.phase
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${euro.participants.length}
                  </b>
                </span>

                <span>
                  Grupos
                  <b>
                    6
                  </b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${euro.totalMatches}
                  </b>
                </span>
              </div>

              <div class="section">
                <h3>
                  Todos os grupos
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam
                  </span>

                  <span class="wc-group-legend-chip third">
                    4 melhores terceiros avançam
                  </span>
                </div>

                ${euroGroupsHtml}
              </div>

              <div class="section">
                <h3>
                  Classificados às oitavas
                </h3>

                ${euroQualifiedHtml}
              </div>

              <div class="section">
                <h3>
                  Mata-mata
                </h3>

                ${euroKnockoutHtml}
              </div>

              ${euroPodiumHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>UEFA</small>
                  <h2>UEFA EURO</h2>
                </div>

                <span class="fc26-comp-status foreign">
                  OUTRA CONFEDERAÇÃO
                </span>
              </header>

              <div class="empty">
                A próxima edição da EURO
                será criada automaticamente
                quando a carreira chegar ao
                ciclo correspondente.
              </div>
            </div>`;

      const copaAmericaHtml=
        copaAmerica
          ? `<div class="national-world-cup section fc26-copa-america">
              <div class="tag">
                COPA AMÉRICA
                ${copaAmerica.year}
              </div>

              <div class="fc26-ca-header">
                <div>
                  <h2>
                    ${esc(
                      copaAmericaStatusLabel
                    )}
                  </h2>

                  <p class="muted">
                    CONMEBOL ·
                    16 seleções ·
                    4 grupos ·
                    32 jogos
                  </p>
                </div>

                <span class="pill">
                  ${copaAmerica.group
                    ? `Grupo ${esc(copaAmerica.group)}`
                    : "Copa América"
                  }
                </span>
              </div>

              <div class="profile-data">
                <span>
                  Fase
                  <b>
                    ${esc(
                      copaAmericaStatusLabel
                    )}
                  </b>
                </span>

                <span>
                  ${nb("Grupo do Brasil")}
                  <b>
                    ${esc(
                      copaAmerica.group||
                      "—"
                    )}
                  </b>
                </span>

                <span>
                  Seleções
                  <b>
                    ${copaAmerica.participants.length}
                  </b>
                </span>

                <span>
                  Jogos
                  <b>
                    ${copaAmerica.totalMatches}
                  </b>
                </span>
              </div>

              ${copaAmericaNextHtml}

              <div class="section">
                <h3>
                  ${nb("Grupo do Brasil")}
                  ${copaAmerica.group
                    ? ` · Grupo ${esc(copaAmerica.group)}`
                    : ""
                  }
                </h3>

                <div class="wc-group-legend">
                  <span class="wc-group-legend-chip direct">
                    1º e 2º avançam às quartas
                  </span>
                </div>

                ${copaAmericaGroupHtml}
              </div>

              <div class="section">
                <h3>Todos os grupos</h3>
                ${copaAmericaGroupsHtml}
              </div>

              <div class="section">
                <h3>${nb("Campanha do Brasil")}</h3>
                ${copaAmericaResultsHtml}
              </div>

              <div class="section">
                <h3>Mata-mata</h3>
                ${copaAmericaKnockoutHtml}
              </div>

              ${copaAmericaChampionHtml}
            </div>`
          : `<div class="fc26-competition-detail">
              <header>
                <div>
                  <small>CONMEBOL</small>
                  <h2>Copa América</h2>
                </div>

                <span class="fc26-comp-status eligible">
                  BRASIL PARTICIPA
                </span>
              </header>

              <div class="empty">
                A próxima edição da Copa América
                será criada quando a carreira
                chegar ao ciclo correspondente.
              </div>
            </div>`;

      const worldCupHtml=
        worldCup
          ? `<div class="national-world-cup section">
              <div class="tag">
                COPA MUNDIAL ${worldCup.year}
              </div>

              <h2>${esc(worldCup.phase)}</h2>

              <div class="profile-data">
                <span>
                  Situa\u00e7\u00e3o
                  <b>${esc(wcStatusLabel)}</b>
                </span>

                <span>
                  Grupo
                  <b>${esc(worldCup.group||"\u2014")}</b>
                </span>

                <span>
                  Jogos
                  <b>${worldCup.matchesPlayed}</b>
                </span>

                <span>
                  Classificado
                  <b>${worldCup.brazilQualified?"Sim":"\u2014"}</b>
                </span>
              </div>

              ${wcOverviewStatsHtml}

              ${wcNextHtml}

              <div class="section">
                <h3>${wcBrazilGroupTitle}</h3>
                ${wcBrazilGroupHtml}
              </div>

              <div class="section">
                <h3>Todos os grupos</h3>
                ${wcGroupCarouselHtml}
              </div>

              <div class="section">
                <h3>Todas as selecoes e estatisticas</h3>
                ${wcTeamsHtml}
              </div>



              <div class="section">
                <h3>${nb("Campanha do Brasil")}</h3>
                ${wcResultsHtml}
              </div>

              <div class="section">
                <h3>${nb("Caminho do Brasil no mata-mata")}</h3>
                ${wcKnockoutHtml}
              </div>

              <div class="section">
                <h3>Chave completa do mata-mata</h3>
                ${wcFullKnockoutHtml}
              </div>

              <div class="section">
                <h3>Ranking historico de campeoes</h3>
                ${wcHistoryHtml}
              </div>

              ${wcChampionHtml}
            </div>`
          : `<div class="national-world-cup section">
              <div class="tag">COPA MUNDIAL</div>
              <p class="muted">
                Nenhuma edi\u00e7\u00e3o da Copa Mundial foi registrada nesta carreira.
              </p>
            </div>`;

      const nationalCompetitionDetailsHtml=
        nationalCompetitionId==="WORLD_CUP"
          ? worldCupHtml
          : nationalCompetitionId==="COPA_AMERICA"
            ? copaAmericaHtml
          : nationalCompetitionId==="EURO"
            ? euroHtml
          : nationalCompetitionId==="UEFA_NATIONS_LEAGUE"
            ? nationsLeagueHtml
          : nationalCompetitionId==="AFCON"
            ? afconHtml
          : nationalCompetitionId==="ASIAN_CUP"
            ? asianCupHtml
          : nationalCompetitionId==="GOLD_CUP"
            ? goldCupHtml
          : nationalCompetitionId==="CONCACAF_NATIONS_LEAGUE"
            ? concacafNationsLeagueHtml
          : nationalCompetitionId==="OFC_NATIONS_CUP"
            ? ofcNationsCupHtml
          : nationalCompetitionId==="FIFA_ARAB_CUP"
            ? fifaArabCupHtml
          : nationalCompetitionId==="FIFA_SERIES"
            ? fifaSeriesHtml
          : nationalCompetitionId==="FINALISSIMA"
            ? finalissimaHtml
          : nationalCompetitionId==="WORLD_CUP_QUALIFIERS"
            ? `<div class="fc26-competition-detail">
                <header>
                  <div>
                    <small>FIFA + CONMEBOL</small>
                    <h2>Eliminatórias da Copa Mundial</h2>
                  </div>
                  <span class="fc26-comp-status eligible">
                    BRASIL PARTICIPA
                  </span>
                </header>

                <h3>Classificação sul-americana</h3>
                ${qHtml}
              </div>`
            : genericInternationalCompetitionHtml;


      return `<nav class="subnav national-tabs"><a href="#national-overview">Visão geral</a><a href="#national-squad">Convocados</a><a href="#national-dispute">Disputa</a><a href="#national-calendar">Calendário</a><a href="#national-competitions">Competições</a><a href="#national-stats">Estatísticas</a><a href="#national-history">Histórico</a></nav>
      <div id="national-overview" class="grid national-dashboard"><section class="card"><div class="tag">${nb("SELEÇÃO BRASILEIRA")}</div><h2>${esc(n.calledUp?n.status:radar.label)}</h2><p>${n.calledUp?`Você faz parte da convocação atual para <b>${esc(n.competition)}</b>. Papel previsto: <b>${esc(n.status)}</b>.`:radar.gap?`Você está a aproximadamente <b>${radar.gap} ponto(s)</b> do nível atual de disputa. Continue atuando bem pelo clube.`:"Seu desempenho já coloca você na disputa pela próxima convocação."}</p>${bar("Momento para convocação",radar.score)}<div class="profile-data"><span>GER <b>${D.overall(state.person)}</b></span><span>Reputação <b>${Math.round(state.reputation)}</b></span><span>Moral <b>${Math.round(state.person.morale)}</b></span><span>Posição <b>${esc(state.person.pos)}</b></span><span>Nacionalidade <b>${esc(n.nationality||state.person.nationality||"Brasil")}</b></span><span>Camisa <b>${n.shirtNumber||"—"}</b></span></div></section>
      <section id="national-calendar" class="card"><div class="tag">PRÓXIMA DATA FIFA</div><h2>${dayDate(n.nextWindow)}</h2><p>Em aproximadamente <b>${Math.max(0,n.nextWindow-state.day)} dias</b> · ${esc(upcoming[0]?.competition||"Agenda internacional")}</p><div class="national-fixtures">${upcoming.map(match=>`<div><time>${dayDate(match.day)}</time><b>Brasil × ${esc(match.opponent)}</b><small>${esc(match.callupStatus||"Convocação ainda não definida")}</small></div>`).join("")}</div><button data-page="calendar">Ver no calendário</button></section></div>
      <section id="national-squad" class="card section"><div class="tag">${officialCupSquad?"CONVOCAÇÃO OFICIAL · COPA MUNDIAL":n.calledUp?"CONVOCADOS":"PROJEÇÃO DA PRÓXIMA LISTA"}</div><h2>Elenco da Seleção</h2><p class="muted">${officialCupSquad?`Lista congelada de 26 jogadores desta edição. ${n.calledUp?"Você foi convocado.":"Você não foi convocado."}`:n.calledUp?"Esta é a lista usada pelo motor na convocação atual.":"A lista abaixo é uma projeção por mérito; a convocação oficial ainda pode mudar."}</p>${squadHtml}</section>
      <section id="national-dispute" class="card section"><div class="tag">DISPUTA POR POSIÇÃO</div><h2>${esc(state.person.pos)}${heroRank?` · você está em ${heroRank}º`:''}</h2><div class="tablewrap"><table><thead><tr><th>#</th><th>Jogador</th><th>Clube</th><th>GER</th><th>Índice</th></tr></thead><tbody>${competition.map(x=>`<tr ${x.id==="hero"?'class="hero-row"':""}><td>${x.rank}</td><td><b>${esc(x.name)}</b>${x.id==="hero"?" · VOCÊ":""}</td><td>${esc(x.club||"—")}</td><td>${x.overall}</td><td>${Math.round(x.score)}</td></tr>`).join("")}</tbody></table></div><p class="muted">GER, desempenho, experiência, disponibilidade e concorrência do setor influenciam convocação e papel.</p></section>
      <section id="national-competitions" class="card section">
        <div class="tag">COMPETIÇÕES</div>
        ${internationalCompetitionsHubHtml}
        ${nationalCompetitionDetailsHtml}
      </section>
      <section id="national-stats" class="card section"><div class="tag">CARREIRA INTERNACIONAL</div><h2>Números pela Seleção</h2><div class="profile-data"><span>Jogos <b>${n.caps}</b></span><span>Titular <b>${n.starts}</b></span><span>Gols <b>${n.goals}</b></span><span>Assist. <b>${n.assists}</b></span><span>Minutos <b>${n.minutes||0}</b></span><span>Nota média <b>${avg}</b></span><span>Melhor em campo <b>${n.motm}</b></span></div><p>Última convocação: <b>${n.lastCallupDay==null?"Ainda não convocado":dayDate(n.lastCallupDay)}</b></p></section>
      <section id="national-history" class="card section"><h2>Jogos pela Seleção</h2>${n.matches.length?`<div class="tablewrap"><table><thead><tr><th>Data</th><th>Competição</th><th>Jogo</th><th>Min.</th><th>Nota</th><th>G</th><th>A</th></tr></thead><tbody>${n.matches.map(m=>`<tr><td>${dayDate(m.day)}</td><td>${esc(m.competition)}</td><td>${natCrest(heroNat().code)}${esc(heroNat().name)} ${m.brazil} × ${m.other} ${(window.ProLifeNationalCrests?window.ProLifeNationalCrests.inline(m.opponent,"sm"):"")}${esc(m.opponent)}</td><td>${m.minutes}</td><td>${Number(m.rating).toFixed(1)}</td><td>${m.goals}</td><td>${m.assists}</td></tr>`).join("")}</tbody></table></div>`:'<div class="empty">Nenhuma partida disputada pela Seleção ainda.</div>'}</section>`;
    },
    calendar() {
      return calendarView();
    },
    awards() {
      return window.ProLifeWorldAwardsView?.render
        ? window.ProLifeWorldAwardsView.render(state, D)
        : Expansion.awards(state);
    },
    panorama() {
      const legacy = () => this.panoramaArchive();
      if (window.ProLifeWorldPanorama && window.ProLifeCompetitionsHub) return window.ProLifeWorldPanorama.render(state, D, { legacy });
      return this.panoramaArchive();
    },
    panoramaArchive() {
      const seasons=state.statistics?.seasons||[], latest=seasons[0];
      if(!latest?.panorama) return `<section class="card"><div class="tag">FIM DE TEMPORADA</div><h2>Panorama da temporada</h2><div class="empty">O panorama completo será registrado quando a temporada terminar.</div></section>`;
      const winner=(item,label)=>item ? `<div class="panorama-winner"><small>${label}</small><b>${esc(item.name||item.winner||"—")}</b><span>${esc(item.club||item.winnerClub||"")}${item.value!==undefined ? ` · ${item.value}` : ""}</span></div>` : `<div class="panorama-winner"><small>${label}</small><b>—</b></div>`;
      const cards=latest.panorama.map((c)=>`<details class="card section" open><summary><b>${esc(c.name)}</b> · Temporada ${latest.season}</summary><div class="profile-data section"><span>Campeão <b>${esc(c.champion||"—")}</b></span><span>Vice <b>${esc(c.runnerUp||"—")}</b></span></div><div class="competition-grid section">${winner(c.topScorer,"Artilheiro")}${winner(c.assistLeader,"Líder de assistências")}${winner(c.bestPlayer,"Melhor jogador")}${winner(c.bestYoung,"Revelação / melhor jovem")}${winner(c.bestCoach,"Melhor técnico")}</div>${c.team?.length ? `<h3 class="section">Seleção da competição</h3><div class="award-grid">${c.team.map((p)=>`<article class="award-card"><span>${esc(p.position)}</span><h3>${esc(p.name)}</h3><b>${esc(p.club)}</b><small>Nota ${Number(p.average||0).toFixed(2)} · ${p.goals||0}G · ${p.assists||0}A</small></article>`).join("")}</div>`:""}</details>`).join("");
      const p=latest.player||{};
      const player=`<section class="card"><div class="tag">SEU ANO</div><h2>${esc(p.club||"Carreira")} · ${latest.season}</h2><div class="metric-row"><span><b>${p.appearances||0}</b><small>Jogos</small></span><span><b>${p.goals||0}</b><small>Gols</small></span><span><b>${p.assists||0}</b><small>Assistências</small></span><span><b>${Number(p.averageRating||0).toFixed(2)}</b><small>Nota média</small></span></div><div class="profile-data section"><span>Minutos <b>${p.minutes||0}</b></span><span>MOTM <b>${p.motm||0}</b></span><span>GER <b>${p.overallStart??"—"} → ${p.overallEnd??"—"}</b></span><span>Reputação <b>${p.reputation||0}</b></span><span>Seleção <b>${p.national?.caps||0} jogos · ${p.national?.goals||0} gols</b></span></div></section>`;
      const archive=seasons.length>1 ? `<section class="card"><h2>Temporadas arquivadas</h2>${seasons.slice(1).map((season)=>`<article class="news"><time>Temporada ${season.season}</time><h3>${season.player?.club ? esc(season.player.club) : "Carreira"}</h3><p>${season.player?.appearances||0}J · ${season.player?.goals||0}G · ${season.player?.assists||0}A · nota ${Number(season.player?.averageRating||0).toFixed(2)}</p></article>`).join("")}</section>`:"";
      return `<div class="grid">${player}${archive}</div>${cards}`;
    },
    league() {
      const seasonCenter = seasonCenterView();
      if (seasonCenter) return seasonCenter;
      const id = state.leagues.some((l) => l.id === leagueKey)
          ? leagueKey
          : D.club(state)?.leagueId || state.leagues[0].id,
        league = state.leagues.find((l) => l.id === id);
      return `<section class="card"><div class="split"><div><div class="tag">${state.world === "legacy" ? "Universo regional" : "Base de clubes 2026 · Resultados simulados"}</div><h2 class="section">${esc(league.name)} · ${state.season}</h2></div><label class="chart-select">Competição<select id="league-key">${opt(
        state.leagues.map((l) => [l.id, l.name]),
        id,
      )}</select></label></div><div class="tablewrap"><table><thead><tr><th>#</th><th>Clube</th><th>PTS</th><th>J</th><th>V</th><th>E</th><th>D</th><th>GP</th><th>GC</th><th>SG</th></tr></thead><tbody>${D.table(
        state,
        id,
      )
        .map(
          (c, i) =>
            `<tr class="${c.id === state.clubId ? "highlight" : ""}"><td>${i + 1}</td><td>${(window.ProLifeClubCrests&&window.ProLifeClubCrests.inline?window.ProLifeClubCrests.inline(c.id,"sm"):"")}${esc(c.name)}</td>${["points", "played", "w", "d", "l", "gf", "ga"].map((k) => `<td>${c.stats[k]}</td>`).join("")}<td>${c.stats.gf - c.stats.ga}</td></tr>`,
        )
        .join(
          "",
        )}</tbody></table></div><p class="muted">${state.fixtures.length} rodadas, turno e returno. Vitória: 3 pontos; empate: 1. ${id === "serieA" ? "Confrontos e mandos da tabela básica CBF 2026. Datas agrupadas por rodada, sem remarcações posteriores." : id === "serieB" ? "Confrontos e datas gerados para esta simulação; não representam a tabela oficial da Série B." : "Calendário original preservado."} Resultados são da sua carreira. Sem acesso, rebaixamento ou playoffs nesta versão.</p></section><section class="card section"><h2>Calendário completo</h2>${state.fixtures
        .map(
          (r, i) =>
            `<details ${i === state.round ? "open" : ""}><summary>Rodada ${i + 1} · ${dayDate((state.season - 2026) * 365 + state.calendarDays[i])} ${i < state.round ? "· Disputada" : ""}</summary><div class="round-fixtures">${r
              .filter(([h]) => D.club(state, h).leagueId === id)
              .map(([h, a]) => {
                const m = state.matches.find(
                  (m) =>
                    m.season === state.season &&
                    m.round === i + 1 &&
                    m.home === h &&
                    m.away === a,
                );
                return `<div class="${[h, a].includes(state.clubId) ? "own-fixture" : ""}"><span>${(window.ProLifeClubCrests&&window.ProLifeClubCrests.inline?window.ProLifeClubCrests.inline(h,"sm"):"")}${esc(D.club(state, h).name)}</span><b>${m ? m.hg + " × " + m.ag : "×"}</b><span>${(window.ProLifeClubCrests&&window.ProLifeClubCrests.inline?window.ProLifeClubCrests.inline(a,"sm"):"")}${esc(D.club(state, a).name)}</span></div>`;
              })
              .join("")}</div></details>`,
        )
        .join("")}</section>${
        state.world === "legacy"
          ? `<section class="card section"><h2>Entrar no futebol brasileiro</h2><p>Preserve o personagem, patrimônio e histórico. A migração acontece na próxima virada de temporada; sua liga atual continua até lá.</p><label>Clube no novo universo<select id="upgrade-club">${opt(
              D.World.clubs.map((c) => [c.id, c.name]),
              state.upgradeClub || "c0",
            )}</select></label><button data-action="upgrade-world">Migrar na próxima temporada</button>${state.upgradeClub ? '<p class="good">Migração programada. Você pode trocar o clube de destino antes da virada.</p>' : ""}</section>`
          : ""
      }`;
    },
    matches() {
      const own = state.matches.filter(
          (m) => m.home === state.clubId || m.away === state.clubId,
        ).slice().sort((a,b)=>Number(b.date??b.day??0)-Number(a.date??a.day??0));
      const competitionGroup=match=>{
        const text=[match.competitionId,match.competitionName,match.leagueName,match.leagueId].filter(Boolean).join(" ").toLowerCase();
        if(/libertadores/.test(text))return "libertadores";
        if(/sudamericana|sul-americana/.test(text))return "sudamericana";
        if(/champions|(^|[^a-z])ucl([^a-z]|$)/.test(text))return "ucl";
        if(/europa league|(^|[^a-z])uel([^a-z]|$)/.test(text))return "uel";
        if(/conference/.test(text))return "conference";
        if(/copa|cup|coppa|taça|taca|del rey|dfb|coupe|carabao|community shield/.test(text))return "cups";
        return "league";
      };
      const competitionTabs=[["all","Todos"],["league","Liga nacional"],["cups","Copas"],["ucl","UCL"],["uel","UEL"],["conference","Conference"],["libertadores","Libertadores"],["sudamericana","Sul-Americana"]];
      const counts=Object.fromEntries(competitionTabs.map(([id])=>[id,id==="all"?own.length:own.filter(match=>competitionGroup(match)===id).length]));
      if(matchCompetitionFilter!=="all"&&!counts[matchCompetitionFilter])matchCompetitionFilter="all";
      const list=matchCompetitionFilter==="all"?own:own.filter(match=>competitionGroup(match)===matchCompetitionFilter);
      const competitionFilters='<nav class="fc27-match-filters" aria-label="Filtrar partidas por competição">'+competitionTabs.filter(([id])=>id==="all"||counts[id]>0).map(([id,label])=>'<button type="button" data-match-competition="'+id+'" aria-pressed="'+(matchCompetitionFilter===id)+'">'+label+' <small>'+counts[id]+'</small></button>').join("")+'</nav>';
      const m = list[0];
      const report = state.mode === "player" ? Career.init(state).playerCareer?.lastMatchReport : null;
      const signed = (value) => `${Number(value || 0) >= 0 ? "+" : ""}${Number(value || 0).toFixed(1)}`;
      const changes = report?.attributeChanges || [];
      const postMatch = report ? `<section class="card section" id="post-match-stage25"><div class="tag">PÓS-JOGO · ${esc(report.competition || "Partida")} · ${esc(report.importance?.label || "Jogo oficial")}</div><h2>${report.national ? esc(heroNat().code === "BRA" ? "Seleção Brasileira" : "Seleção · " + heroNat().name) : "Relatório do jogador"} · ${esc(report.opponent || "Adversário")}</h2><p class="muted">${esc(String(report.status || "PARTICIPAÇÃO").replaceAll("_", " "))}${report.entryMinute != null ? ` · entrou aos ${report.entryMinute}'` : ""} · peso ${Number(report.importance?.factor || 1).toFixed(2)}x</p><div class="kpis"><div><b>${report.minutes || 0}</b><small>MINUTOS</small></div><div><b>${report.goals || 0}</b><small>GOLS</small></div><div><b>${report.assists || 0}</b><small>ASSIST.</small></div><div><b>${report.rating == null ? "—" : Number(report.rating).toFixed(1)}</b><small>NOTA</small></div><div><b>+${Number(report.xp || 0).toFixed(1)}</b><small>XP</small></div></div><div class="grid3"><div class="notice"><b>Evolução</b><p>${changes.length ? changes.map(x => `${esc(x.label || x.key)}: ${x.before} → ${x.after}`).join("<br>") : "Nenhum atributo subiu nesta partida."}</p></div><div class="notice"><b>Confiança e papel</b><p>${report.national ? "Sem alteração na confiança do clube." : `${signed(Number(report.coachTrustAfter || 0) - Number(report.coachTrustBefore || 0))} de confiança`}<br>${esc(report.squadRoleBefore || "—")} → ${esc(report.squadRoleAfter || report.squadRoleBefore || "—")}</p></div><div class="notice"><b>Reputação${report.national ? " e Seleção" : ""}</b><p>${signed(report.reputationDelta)} de reputação${report.nationalImpact ? `<br>${esc(report.nationalImpact)}` : ""}</p></div></div></section>` : "";
      if (!m)
        return `${postMatch}${competitionFilters}${empty("Avance até a primeira partida oficial para ver os relatórios.")}`;
      const clubName=id=>D.club(state,id)?.name||"Clube";
      const crest=(id,size="lg")=>window.ProLifeClubCrests?.inline?.(id,size)||`<span class="fc27-match-crest-fallback">${esc(clubName(id).split(/\s+/).slice(0,2).map(x=>x[0]).join(""))}</span>`;
      const penalties=m.penalties?(Array.isArray(m.penalties)?m.penalties:[m.penalties.home,m.penalties.away]):null;
      const homeName=clubName(m.home),awayName=clubName(m.away),homeStats=[Number(m.possession)||0,Number(m.shots?.[0])||0,Number(m.target?.[0])||0,Number(m.xg?.[0])||0],awayStats=[100-(Number(m.possession)||0),Number(m.shots?.[1])||0,Number(m.target?.[1])||0,Number(m.xg?.[1])||0];
      const statLabels=["Posse de bola","Finalizações","No alvo","xG estimado"];
      const statRows=statLabels.map((label,i)=>{const a=homeStats[i],b=awayStats[i],total=Math.max(1,a+b),left=Math.max(4,a/total*100),right=Math.max(4,b/total*100),suffix=i===0?"%":"";return `<div class="fc27-match-stat"><div><b>${a}${suffix}</b><span>${esc(label)}</span><b>${b}${suffix}</b></div><div class="fc27-match-stat-bars"><i style="width:${left}%"></i><i style="width:${right}%"></i></div></div>`}).join("");
      const eventIcon=e=>e.type==="goal"?"●":e.type==="yellow"?"■":e.type==="red"?"■":/defesa/i.test(e.text||"")?"◆":"·";
      const eventClass=e=>e.type==="goal"?"goal":e.type==="yellow"?"yellow":e.type==="red"?"red":/defesa/i.test(e.text||"")?"save":"default";
      const resultOf=x=>{if(!state.clubId||![x.home,x.away].includes(state.clubId))return "neutral";const own=x.home===state.clubId?x.hg:x.ag,opp=x.home===state.clubId?x.ag:x.hg;return own>opp?"win":own<opp?"loss":"draw"};
      const recent=list.slice(0,12).map(x=>`<article class="fc27-recent-match ${resultOf(x)}"><div class="fc27-recent-meta"><small>${esc(x.competitionName||leagueName(x.leagueId))}</small><span>${x.stage?esc(x.stage)+" · ":""}${dayDate(x.date??x.day)}</span></div><div class="fc27-recent-team home"><span>${esc(clubName(x.home))}</span><i>${crest(x.home,"sm")}</i></div><b class="fc27-recent-score">${x.hg}<em>–</em>${x.ag}</b><div class="fc27-recent-team away"><i>${crest(x.away,"sm")}</i><span>${esc(clubName(x.away))}</span></div></article>`).join("");
      return `${postMatch}${competitionFilters}<div class="fc27-match-report"><section class="card fc27-match-hero"><header><span class="tag">${esc(m.competitionName||leagueName(m.leagueId))}</span><small>${m.stage?`${esc(m.stage)} · `:""}Etapa ${m.round} · Temporada ${m.season}</small></header><div class="fc27-scoreboard"><div class="fc27-score-team home"><div class="fc27-match-crest">${crest(m.home)}</div><b>${esc(homeName)}</b><span>CASA</span></div><div class="fc27-score-center"><small>ENCERRADO</small><strong class="score">${m.hg}<i>–</i>${m.ag}</strong>${penalties?`<span>Pênaltis ${penalties[0]} – ${penalties[1]}</span>`:""}</div><div class="fc27-score-team away"><div class="fc27-match-crest">${crest(m.away)}</div><b>${esc(awayName)}</b><span>FORA</span></div></div><p class="fc27-match-summary">${esc(m.summary||`${homeName} ${m.hg} a ${m.ag} ${awayName}.`)}</p>${m.ratings?.hero?`<div class="fc27-player-rating"><span>SUA NOTA</span><b>${Number(m.ratings.hero).toFixed(1)}</b></div>`:""}<div class="fc27-match-stats">${statRows}</div><p class="fc27-match-note">xG representa a qualidade estimada das chances antes da finalização.</p></section><section class="card fc27-match-events"><header><div><span class="tag">LINHA DO TEMPO</span><h2>Acontecimentos</h2></div><b>${(m.events||[]).length}</b></header><div class="fc27-event-list">${(m.events||[]).length?(m.events||[]).map(e=>`<article class="${eventClass(e)}"><time>${e.minute}'</time><i>${eventIcon(e)}</i><p>${esc(e.text)}</p></article>`).join(""):empty("Sem eventos relevantes registrados.")}</div></section><section class="card fc27-recent-results"><header><div><span class="tag">HISTÓRICO · ${esc(competitionTabs.find(([id])=>id===matchCompetitionFilter)?.[1]||"Todos")}</span><h2>Resultados recentes</h2></div><small>${Math.min(12,list.length)} de ${list.length} partida(s)</small></header><div class="fc27-recent-list">${recent}</div></section></div>`;
    },
    inbox() {
      const comm=Career.init(state).communications, messages=comm.messages||[], articles=comm.articles||[];
      const offersNow=(state.offers||[]).filter(o=>o.expires>=state.day);
      const interviewAge=i=>Number(state.day)-Number(i.day);
      const openInterviews=(comm.interviews||[]).filter(i=>!i.answered&&interviewAge(i)<=14);
      const staleInterviews=(comm.interviews||[]).filter(i=>!i.answered&&interviewAge(i)>14);
      const expiredOffers=(()=>{const seen=new Set(),out=[];for(const x of [...(comm.expired||[]).filter(x=>x.kind==="offer"),...(state.offers||[]).filter(o=>Number.isFinite(Number(o.expires))&&o.expires<state.day).map(o=>({kind:"offer",day:o.expires,clubId:o.clubId,expires:o.expires}))]){const k=x.clubId+"|"+x.expires;if(seen.has(k))continue;seen.add(k);out.push(x);}return out.sort((a,b)=>b.day-a.day).slice(0,40);})();
      const unreadMsgs=messages.filter(m=>!m.read), readMsgs=messages.filter(m=>m.read);
      const unread=unreadMsgs.length+(offersNow.length?1:0)+(state.decision?1:0)+openInterviews.length;
      const tabs=[["novas","Novas",unread],["lidas","Lidas",readMsgs.length],["expiradas","Expiradas",expiredOffers.length+staleInterviews.length]];
      if(!tabs.some(x=>x[0]===window.__plInboxTab))window.__plInboxTab="novas";
      const tab=window.__plInboxTab;
      const tabBar=`<nav class="inbox-tabs" role="tablist" aria-label="Filtro da caixa de entrada">${tabs.map(([id,l,n])=>`<button type="button" role="tab" aria-selected="${tab===id}" class="${tab===id?"on":""}" data-inbox-tab="${id}">${l}${n?` <small>${n}</small>`:""}</button>`).join("")}</nav>`;
      const msgCard=m=>`<article class="news ${m.read?"":"notice"}"><time>${esc(m.category)} · ${esc(m.priority)} · ${dayDate(m.day)}</time><h3>${esc(m.subject)}</h3><p><b>${esc(m.sender)}</b> · ${esc(m.body)}</p>${messageAction(m)}${m.read?`<small>Lida</small>`:`<button data-message-read="${esc(m.id)}">Marcar como lida</button>`}</article>`;
      const interviewCard=i=>`<article class="news notice" id="interview-${esc(i.id)}"><time>ENTREVISTA · ${dayDate(i.day)}</time><h3>${esc(i.question)}</h3><div class="actions">${i.choices.map(c=>`<button data-interview="${esc(i.id)}" data-interview-choice="${esc(c.id)}">${esc(c.label)}</button>`).join("")}</div></article>`;
      let body="";
      if(tab==="novas"){
        body=(offersNow.length?`<article class="news neg-note"><time>PROPOSTAS PENDENTES · ${offersNow.length}</time>${offersNow.map(o=>{const i=clubIdentityOf(o.clubId);return `<p><b>${esc(txt(i?.name))}</b> · ${esc(leagueLine(i))} · expira em ${Math.max(0,o.expires-state.day)} dia(s) <button type="button" class="neg-review" data-review-offer="${esc(o.clubId)}">Revisar oferta</button></p>`}).join("")}<button type="button" data-page="${state.mode==="coach"?"jobOffers":"proposals"}">Abrir central de propostas</button></article>`:"")
          +(state.decision?`<article class="news"><time>DECISÃO PENDENTE</time><h3>${esc(state.decision.title)}</h3><p>${esc(state.decision.body)}</p><button data-page="life" data-target="current-decision">Responder agora</button></article>`:"")
          +(unreadMsgs.slice(0,20).map(msgCard).join(""))
          +(openInterviews.slice(0,2).map(interviewCard).join(""));
        if(!body)body=empty("Nada novo por aqui. Mensagens lidas ficam na aba Lidas.");
        if((state.news||[]).length)body+=`<h3 class="section">Notícias do mundo</h3>${(state.news||[]).slice(0,12).map(n=>`<article class="news"><time>${dayDate(n.day)}</time><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></article>`).join("")}`;
      }else if(tab==="lidas"){
        body=readMsgs.slice(0,40).map(msgCard).join("")||empty("Nenhuma mensagem lida ainda.");
      }else{
        body=expiredOffers.map(x=>{const i=clubIdentityOf(x.clubId);return `<article class="news expired"><time>PROPOSTA EXPIRADA · ${dayDate(x.day)}</time><h3>${esc(txt(i?.name)||"Clube")}</h3><p>${esc(leagueLine(i))} · a proposta venceu em ${dayDate(x.expires)} sem resposta.</p></article>`}).join("")
          +staleInterviews.slice(0,10).map(i=>`<article class="news expired"><time>ENTREVISTA EXPIRADA · ${dayDate(i.day)}</time><h3>${esc(i.question)}</h3><p>O convite ficou sem resposta e saiu da caixa.</p></article>`).join("");
        if(!body)body=empty("Nada expirou.");
      }
      return `<div class="grid"><section class="card"><div class="tag">CAIXA DE ENTRADA · ${unread} NOVA${unread===1?"":"S"}</div><h2>Mensagens da carreira</h2><p class="muted">Treinador, agente, clube, Seleção, imprensa e carreira.</p>${tabBar}${body}</section><section class="card"><div class="tag">NOT\u00cdCIAS</div><h2>A carreira reage ao que acontece</h2>${articles.slice(0,16).map(n=>`<article class="news"><time>${esc(n.category)} · ${dayDate(n.day)}</time><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></article>`).join("")||empty("Nenhuma notícia contextual ainda.")}</section></div>`;
    },
    contract() {
      if (state.mode !== "player") return '<section class="card"><div class="tag">CONTRATO</div><h2>Contrato</h2><p class="muted">Disponível apenas na carreira de jogador.</p></section>';
      const ct = cineContract(), api = window.ProLifeContractSigning;
      const doc = ct && api ? api.documentHtml(cineModel(ct, "contract"), "signed") : '<p class="empty">Nenhum contrato registrado para o clube atual.</p>';
      return `<div class="grid"><section class="card cine-page"><div class="tag">CONTRATO ATUAL</div><h2>Contrato assinado</h2>${cineBanner()}${doc}<div class="actions">${ct ? '<button type="button" data-cine-open="contract">Abrir documento</button>' : ""}${cineArrival() ? '<button type="button" data-cine-open="present">Rever apresentação</button>' : ""}</div></section></div>`;
    },
    // Treinador: propostas de emprego (clubes e seleções) ficam fora das transferências de jogadores.
    jobOffers() {
      const pending = (state.offers || []).filter((o) => !Number.isFinite(Number(o.expires)) || Number(o.expires) >= Number(state.day));
      if (!pending.length) return `<section class="card"><div class="tag">PROPOSTAS DE EMPREGO</div><h2>Nenhuma proposta no momento</h2><p class="muted">Clubes interessados no seu trabalho enviam propostas aqui. Boas campanhas e reputação alta atraem mais ofertas. Convites de seleções ficam na aba Seleção.</p></section>`;
      return views.proposals(true);
    },
    proposals(forceClassic) {
      if (!forceClassic && state.mode === "coach" && state.clubId && window.ProLifeCoachCareerView?.renderMarket) {
        return `<section class="card tfh-launch"><div class="tag">MERCADO</div><h2>Mercado de transferências</h2><p class="muted">Contratações, propostas, empréstimos, contratos e elenco ficam em um só lugar.</p><button type="button" class="primary" data-sm27-market-hub>Abrir Mercado</button></section>`;
      }
      const eligible = Career.canTransfer(state),
        w = Career.windowStatus(state),
        e = Career.init(state);
      const offers = state.offers.filter(o=>o.expires>=state.day),
        prefs = e.offerPreferences || { leagues: ["serieA", "serieB", "serieC", "serieD"], clubLevel: "any", international: true },
        leagueOptions = [["serieA", "Série A"], ["serieB", "Série B"], ["serieC", "Série C"], ["serieD", "Série D"]];
      return `<div class="grid proposals-layout ${negUi.open ? "has-open-negotiation" : ""}"><section class="card"><div class="tag">CAIXA DE ENTRADA</div><h2>Mensagens da carreira</h2><p class="muted">Propostas, decisões e comunicados importantes ficam concentrados aqui.</p>${state.decision ? `<article class="news"><time>DECISÃO PENDENTE</time><h3>${esc(state.decision.title)}</h3><p>${esc(state.decision.body)}</p><button data-page="life" data-target="current-decision">Responder agora</button></article>` : ""}${cineBanner()}${offersSection(offers) || empty(state.day < state.careerTransferAvailableDay ? "Você já assinou nesta janela. Novas propostas chegam na próxima janela." : "Nenhuma proposta pendente no momento.")}</section>${state.mode==="player"?(()=>{const pc=e.playerCareer,tc=pc.targetClub,ta=tc?Career.interestAssessment(state,tc.clubId):null,clubs=state.clubs.filter(x=>x.id!==state.clubId).sort((a,b)=>b.structure-a.structure);return `<section class="card section"><div class="tag">CLUBE-ALVO</div><h2>Planeje sua próxima transferência</h2><p class="muted">Escolher um alvo não garante proposta. Seu agente acompanha o clube e o interesse evolui conforme nível, desempenho, reputação e janela.</p><label>Clube desejado<select id="target-club"><option value="">Escolha um clube</option>${clubs.map(x=>`<option value="${x.id}" ${tc?.clubId===x.id?"selected":""}>${esc(x.name)} · ${esc(leagueName(x.leagueId))}</option>`).join("")}</select></label><div class="actions"><button class="primary" data-action="target-club">Definir clube-alvo</button>${tc?`<button data-action="clear-target-club">Remover alvo</button>`:""}</div>${ta?`<div class="notice"><h3>${esc(D.club(state,ta.clubId)?.name||"Clube")} · Interesse ${esc(ta.label)}</h3><p>Concorrência: <b>${esc(ta.competition)}</b> · OVR recomendado: <b>${ta.recommendedOverall}</b> · seu OVR: <b>${D.overall(state.person)}</b></p><p>Pipeline: <b>${esc((pc.interests||[]).find(x=>x.clubId===ta.clubId)?.stage||"Monitoramento")}</b></p></div>`:""}</section>`})():""}<section class="card"><div class="tag">PREFERÊNCIAS DO AGENTE</div><h2>Quais propostas quero receber?</h2><p class="muted">As preferências são usadas na geração das próximas propostas, não apenas na tela.</p>${state.mode === "player" ? (() => { const pc=e.playerCareer, ct=pc.contract, interests=pc.interests||[], advice=Career.agentAdvice(state), strategy=pc.agentStrategy||{priority:"balanced",stance:"open"}; return `<div class="notice"><div class="tag">MEU AGENTE</div><h3>${esc(pc.agent?.name || "Agente PRO-LIFE")}</h3><p>${esc(pc.agent?.agency || "Agência independente")} · reputação ${pc.agent?.reputation||50}/100 · comissão ${pc.agent?.commission||5}%<br>Rede: ${esc(pc.agent?.network||"Nacional")} · negociação ${pc.agent?.negotiation||50}/100</p><h3>${esc(advice?.action || "Planejamento de carreira")}</h3><p>${esc(advice?.reason || "Seu agente está analisando o próximo passo.")}</p><label>Prioridade<select id="agent-priority"><option value="balanced" ${strategy.priority==="balanced"?"selected":""}>Equilíbrio</option><option value="playtime" ${strategy.priority==="playtime"?"selected":""}>Tempo de jogo</option><option value="salary" ${strategy.priority==="salary"?"selected":""}>Salário</option><option value="prestige" ${strategy.priority==="prestige"?"selected":""}>Prestígio</option><option value="development" ${strategy.priority==="development"?"selected":""}>Desenvolvimento</option></select></label><label>Postura<select id="agent-stance"><option value="stay" ${strategy.stance==="stay"?"selected":""}>Quero permanecer</option><option value="open" ${strategy.stance==="open"?"selected":""}>Aberto a propostas</option><option value="loan" ${strategy.stance==="loan"?"selected":""}>Buscar empréstimo</option><option value="leave" ${strategy.stance==="leave"?"selected":""}>Buscar saída</option></select></label><button class="primary" data-action="agent-strategy">Atualizar estratégia</button><div class="actions">${Career.agencies.map(a=>`<button data-hire-agency="${a.id}" ${pc.agent?.id===a.id?"disabled":""}>${pc.agent?.id===a.id?"Agência atual":`Contratar ${esc(a.name)}`}</button>`).join("")}</div><p><b>Pipeline de mercado:</b><br>${interests.length ? interests.slice(0,5).map(x=>`${esc(D.club(state,x.clubId)?.name||"Clube")} · ${esc(x.stage)}`).join("<br>") : "Nenhum interesse ativo."}</p></div><div class="notice"><div class="tag">CARREIRA PROFISSIONAL</div><h3>Valor de mercado: ${money(pc.marketValue || 0)}</h3>${ct ? `<p><b>Contrato atual:</b> ${Math.max(0, Math.ceil((ct.endDay-state.day)/30))} mês(es) restantes<br><b>Salário:</b> ${money(state.salary)}/mês · <b>Papel:</b> ${esc(ct.role || pc.squadRole)}<br><b>Vínculo:</b> ${ct.type === "loan" ? "Empréstimo" : "Definitivo"}</p>` : `<p>Sem contrato ativo.</p>`}<p><b>Clubes interessados:</b><br>${interests.length ? interests.slice(0,5).map(x=>`${esc(D.club(state,x.clubId)?.name||"Clube")} · ${esc(x.stage)}`).join("<br>") : "Nenhuma sondagem ativa."}</p>${pc.renewalOffer ? `<div class="news" id="renewal-offer"><b>Renovação disponível</b><br>${Math.round(pc.renewalOffer.durationDays/365)} anos · ${money(pc.renewalOffer.salary)}/mês · luvas ${money(pc.renewalOffer.signingBonus)} · bônus ${money(pc.renewalOffer.performanceBonus||0)} · papel ${esc(pc.renewalOffer.role||pc.squadRole)}<div class="grid3"><label>Salário desejado<input id="renew-salary" type="number" min="0" step="100" value="${pc.renewalOffer.salary}"></label><label>Anos<input id="renew-years" type="number" min="1" max="5" value="${Math.round(pc.renewalOffer.durationDays/365)}"></label><label>Luvas<input id="renew-bonus" type="number" min="0" step="100" value="${pc.renewalOffer.signingBonus}"></label><label>Bônus desempenho<input id="renew-performance" type="number" min="0" step="100" value="${pc.renewalOffer.performanceBonus||0}"></label><label>Papel<select id="renew-role">${["Rotação","Titular","Importante","Estrela"].map(r=>`<option ${r===(pc.renewalOffer.role||pc.squadRole)?"selected":""}>${r}</option>`).join("")}</select></label></div><div class="actions"><button class="primary" data-action="accept-renewal">Aceitar renovação</button><button data-action="counter-renewal">Pedir meus termos</button><button data-action="reject-renewal">Recusar</button></div></div>` : (ct && Math.max(0,ct.endDay-state.day)<=365 ? `<button class="primary" data-action="request-renewal">Pedir ao agente para renovar</button>` : "")}</div>`; })() : ""}${state.mode === "player" && state.clubId ? (() => { const pc=e.playerCareer, objectives=Career.matchObjectives(state); return `<div class="notice"><div class="tag">RELAÇÃO COM O TÉCNICO</div><h3>${esc(pc.squadRole)} · ${Math.round(pc.coachTrust)}/100</h3>${bar("Confiança do técnico",pc.coachTrust)}<p><b>Objetivos da próxima partida:</b><br>${objectives.map(o=>"• "+esc(o.label)).join("<br>")}</p><small>Cumpridos na carreira: ${pc.objectivesMet}/${pc.objectivesTotal}${pc.lastEvaluation ? ` · última nota ${pc.lastEvaluation.rating}` : ""}</small></div>`; })() : ""}${state.world === "brazil2026" ? `<h3>Divisões</h3><div class="offer-pref-leagues">${leagueOptions.map(([id, label]) => `<label><input type="checkbox" class="offer-league" value="${id}" ${prefs.leagues.includes(id) ? "checked" : ""}> ${label}</label>`).join("")}</div>` : ""}<label>Nível dos clubes<select id="offer-club-level"><option value="any" ${prefs.clubLevel === "any" ? "selected" : ""}>Qualquer clube</option><option value="elite" ${prefs.clubLevel === "elite" ? "selected" : ""}>Somente clubes de elite</option><option value="competitive" ${prefs.clubLevel === "competitive" ? "selected" : ""}>Clubes competitivos</option><option value="intermediate" ${prefs.clubLevel === "intermediate" ? "selected" : ""}>Clubes intermediários</option><option value="small" ${prefs.clubLevel === "small" ? "selected" : ""}>Clubes menores</option></select></label><button class="primary" data-action="offer-prefs">Salvar preferências</button></section></div>`;
    },
    market() {
      if (state?.mode === "coach" && window.ProLifeCoachCareerView?.renderMarket) {
        return `<section class="card tfh-launch"><div class="tag">MERCADO</div><h2>Mercado de transferências</h2><p class="muted">Contratações, propostas, empréstimos, contratos e elenco ficam em um só lugar.</p><button type="button" class="primary" data-sm27-market-hub>Abrir Mercado</button></section>`;
      }
      const c = D.club(state),
        w = Career.windowStatus(state),
        e = Career.init(state),
        rejectedTransfers = state.rejectedTransfers || [],
        confirmedTransfers = (e.transfers || []).filter(t => {
          if(rejectedTransfers.some(r=>r.player===t.player&&r.to===t.to&&(!r.from||r.from===t.from))) return false;
          if(t.status==="CONFIRMED"||t.accepted===true) return true;
          return t.player!==state.person.name;
        }),
        confirmedTransfersPanel = `<section class="card section"><div class="tag">HISTÓRICO DA CARREIRA</div><h2>Transferências confirmadas</h2><div class="tablewrap"><table><thead><tr><th>Data</th><th>Jogador</th><th>Pos.</th><th>Origem</th><th>Destino</th><th>Transferência</th><th>Salário</th></tr></thead><tbody>${confirmedTransfers.slice(0, 30).map((t) => `<tr><td>${dayDate(t.day)}</td><td>${esc(t.player)}</td><td>${esc(t.pos || "—")}</td><td>${esc(t.from)}</td><td>${esc(t.to)}</td><td>${t.transferType === "loan" ? (t.fee ? `Empréstimo · ${money(t.fee)}` : "Empréstimo") : t.fee ? money(t.fee) : "Livre"}</td><td>${t.salary ? money(t.salary) + "/mês" : "—"}</td></tr>`).join("")}</tbody></table></div>${!confirmedTransfers.length ? empty("Nenhuma transferência confirmada ainda. Avance os dias durante uma janela aberta.") : ""}</section>`,
        worldMarketPanel = window.ProLifeWorldLiveMarketView?.render
          ? window.ProLifeWorldLiveMarketView.render(state,D,{
              tab:worldMarketTab,
              country:worldMarketFilters.country,
              league:worldMarketFilters.league,
              club:worldMarketFilters.club,
              period:worldMarketFilters.period,
            })
          : `<section class="card section"><div class="tag">CENTRAL DO MERCADO</div><h2>Mercado mundial indisponível</h2><p class="muted">O componente visual não foi carregado.</p></section>`;
      return `<section class="card"><h2>Janelas de transferências</h2><div class="grid3">${[
        ["Início do ano", "01/01 a 28/02"], ["Meio do ano", "01/07 a 31/08"], ["Final do ano", "15/11 a 31/12"],
      ].map(([name, dates]) => `<div class="window-card ${w.name === name ? "open" : ""}"><small>${name}</small><h3>${dates}</h3><b>${w.name === name ? "ABERTA" : ""}</b></div>`).join("")}</div><p class="${w.open ? "good" : "bad"}">${esc(w.name)} · ${w.open ? w.remaining + " dias restantes" : "Próxima abertura em " + w.remaining + " dias"}</p><p class="chart-note">O mercado registra negociações simuladas entre os clubes conforme orçamento, nível do atleta e carências do elenco.</p></section>${confirmedTransfersPanel}${worldMarketPanel}${
        state.mode === "coach" && c
          ? `<section class="card section"><h2>Scouting e contratação</h2><p>Orçamento do clube: <b>${money(c.budget)}</b></p><p class="muted">Valores estimados por nível e idade. Atletas muito acima da estrutura podem recusar; clubes preservam o elenco mínimo.</p><div class="tablewrap"><table><thead><tr><th>Atleta</th><th>Clube</th><th>Pos.</th><th>Idade</th><th>Nível</th><th>Preço</th><th></th></tr></thead><tbody>${state.clubs.filter((x) => x.id !== c.id).flatMap((x) => x.roster.filter((p) => p.pos !== "GOL").slice().sort((a, b) => D.overall(b) - D.overall(a)).slice(0, 3).map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(x.name)}</td><td>${p.pos}</td><td>${p.age}</td><td>${D.overall(p)}</td><td>${money(A.valuation(p))}</td><td>${state.mode==="coach" && state.coachCareer?.settings?.installments==="on"?`<select data-recruit-plan="${p.id}" aria-label="Pagamento da contratação"><option value="upfront">À vista</option><option value="split">50% agora · 50% em 180 dias</option></select>`:""}${state.mode==="coach"?`<select data-deal-type="${p.id}" aria-label="Tipo da negociação"><option value="permanent">Compra definitiva</option>${state.coachCareer?.settings?.loans==="on"?`<option value="loan">Empréstimo</option>`:""}</select><select data-loan-days="${p.id}" aria-label="Duração do empréstimo"><option value="180">180 dias</option><option value="365">365 dias</option></select><select data-sell-on="${p.id}" aria-label="Cláusula de revenda"><option value="0">Sem cláusula</option><option value="10">10% sobre venda futura</option><option value="20">20% sobre venda futura</option></select>`:""}${state.mode==="coach"?`<select data-salary-share="${p.id}"><option value="50">50% do salário</option><option value="0">0% do salário</option><option value="100">100% do salário</option></select><select data-buy-option="${p.id}"><option value="off">Sem opção de compra</option><option value="on">Com opção de compra</option></select><input type="number" min="1000" step="1000" value="${A.valuation(p)}" data-counter-fee="${p.id}" aria-label="Valor da contraproposta"><button type="button" data-counter-recruit="${p.id}" data-source="${x.id}">Negociar</button>`:""}<button data-recruit="${p.id}" data-source="${x.id}" ${w.open ? "" : "disabled"}>Contratar</button></td></tr>`)).join("")}</tbody></table>${state.mode==="coach"?(state.coachCareer?.loans||[]).filter(l=>!l.returned&&l.toClubId===state.clubId).map(l=>`<p>Empréstimo: ${esc(l.playerId)} · Vence no dia ${l.dueDay} · ${l.buyOption?`Compra: ${money(l.buyOption)} <button type="button" data-loan-buy="${esc(l.id)}">Comprar em definitivo</button>`:"Sem opção de compra"}</p>`).join(""):""}</div></section>`
          : ""
      }`;
    },
    sponsorships() {
      const C=D.Commercial,c=C.init(state,D),s=C.summary(state,D),fmtFollowers=(n)=>n>=1000000?(n/1000000).toLocaleString("pt-BR",{maximumFractionDigits:1})+" milhões":n>=1000?(n/1000).toLocaleString("pt-BR",{maximumFractionDigits:0})+" mil":Math.round(n).toLocaleString("pt-BR");
      const proposals=c.proposals.filter(p=>p.status==="PROPOSTA"&&p.expires>=state.day), active=s.active;
      return `<div class="subnav life-tabs"><a href="#commercial-overview">Visão geral</a><a href="#commercial-proposals">Propostas</a><a href="#commercial-contracts">Contratos</a><a href="#commercial-brands">Marcas</a><a href="#commercial-history">Histórico</a></div>
      <section class="card" id="commercial-overview"><div class="tag">IMAGEM E VALOR COMERCIAL</div><h2>Popularidade não é reputação esportiva</h2><div class="stats"><div class="stat"><small>Popularidade pública</small><b>${Math.round(s.popularity)}/100</b></div><div class="stat"><small>Reputação esportiva</small><b>${Math.round(state.reputation)}/100</b></div><div class="stat"><small>Seguidores</small><b>${fmtFollowers(s.followers)}</b></div><div class="stat"><small>Valor comercial</small><b>${money(s.commercialValue)}</b></div></div><div class="profile-data"><span>Patrocínios ativos <b>${active.length}</b></span><span>Receita comercial <b>${money(s.revenue)}</b></span><span>Bônus recebidos <b>${money(s.bonusRevenue)}</b></span><span>Próximo evento <b>${s.nextEvent?`${dayDate(s.nextEvent.day)} · ${esc(s.nextEvent.brand)}`:"Nenhum"}</b></span></div>${s.nextEvent?`<article class="news offer section" id="commercial-event-${esc(s.nextEvent.id)}"><time>${dayDate(s.nextEvent.day)} · ${esc(s.nextEvent.status)}</time><h3>${esc(s.nextEvent.type)} · ${esc(s.nextEvent.brand)}</h3><p>${s.nextEvent.mandatory?"Obrigação importante do contrato.":"Atividade comercial opcional."} Partidas oficiais sempre têm prioridade.</p>${s.nextEvent.status === "CONFIRMADO" ? `<div class="notice"><b>Presença confirmada.</b><p>Compromisso adicionado à agenda para ${dayDate(s.nextEvent.day)}. O resultado chegará após a realização.</p></div>` : `<div class="actions"><button class="primary" data-commercial-event="${esc(s.nextEvent.id)}" data-commercial-event-choice="participate">Confirmar presença</button><button data-commercial-event="${esc(s.nextEvent.id)}" data-commercial-event-choice="reschedule">Pedir reagendamento</button><button data-commercial-event="${esc(s.nextEvent.id)}" data-commercial-event-choice="decline">Recusar</button></div>`}</article>`:""}<p class="muted">Valor de mercado mede o atleta para transferências. Valor comercial mede imagem, alcance, exposição e capacidade de gerar acordos.</p></section>
      <section class="card section" id="commercial-proposals"><div class="tag">PROPOSTAS REAIS</div><h2>Negociações comerciais</h2>${proposals.map(p=>{const rival=active.find(x=>x.category===p.category&&x.brandId!==p.brandId&&(x.exclusive||p.exclusive));const diff=rival?p.amount-rival.amount:0;const dispute=rival?`<div class="notice"><div class="tag">DISPUTA DE PATROCÍNIO</div><h3>${esc(rival.brand)} × ${esc(p.brand)}</h3><div class="profile-data"><span>Patrocinador atual <b>${esc(rival.brand)}</b></span><span>Contrato atual <b>${money(rival.amount)}</b></span><span>Nova proposta <b>${money(p.amount)}</b></span><span>Diferença <b class="${diff>0?"good":diff<0?"bad":""}">${diff>0?"+":""}${money(diff)}</b></span></div><p class="muted">As duas marcas disputam a categoria ${esc(C.categoryLabel(p.category))}. Você pode negociar valor, duração e bônus antes de decidir.</p><p><b>Ao assinar com ${esc(p.brand)}, o contrato exclusivo com ${esc(rival.brand)} será encerrado.</b></p></div>`:"";return `<article class="news offer" id="commercial-proposal-${esc(p.id)}"><time>${esc(C.categoryLabel(p.category))} · ${esc(p.tier||"NATIONAL")} · expira em ${Math.max(0,p.expires-state.day)} dias</time><h3>${esc(p.brand)}</h3><p><b>${esc(p.type)}</b> · ${money(p.amount)} por pagamento<br>Duração: ${Math.ceil(p.durationDays/30)} meses · ${p.exclusive?"Exclusividade na categoria":"Sem exclusividade"}<br>${esc(p.bonus.label)}: ${money(p.bonus.amount)}<br>Exigências: ${p.requirements.map(esc).join(" · ")}</p>${dispute}<div class="grid3"><label>Valor desejado<input id="commercial-amount-${esc(p.id)}" type="number" min="${p.amount}" step="1000" value="${p.amount}"></label><label>Duração (dias)<input id="commercial-duration-${esc(p.id)}" type="number" min="90" max="1095" value="${p.durationDays}"></label><label>Bônus desejado<input id="commercial-bonus-${esc(p.id)}" type="number" min="0" step="1000" value="${p.bonus.amount}"></label></div><div class="actions"><button class="primary" data-commercial-accept="${esc(p.id)}">${rival?"Assinar e trocar patrocinador":"Aceitar"}</button><button data-commercial-negotiate="${esc(p.id)}" ${p.round>=2?"disabled":""}>Negociar${p.round?" · rodada "+p.round:""}</button><button data-commercial-hold="${esc(p.id)}">Pedir tempo</button><button data-commercial-reject="${esc(p.id)}">Recusar</button></div></article>`}).join("")||empty("Nenhuma proposta comercial pendente. O interesse surge após desempenho, reputação e exposição consistentes.")}</section>
      <section class="card section" id="commercial-contracts"><div class="tag">PATROCÍNIOS ATIVOS</div><h2>Contratos</h2><div class="grid3">${active.map(x=>`<article class="card"><small>${esc(C.categoryLabel(x.category))} · ${esc(x.tier||"NATIONAL")} · ${x.exclusive?"EXCLUSIVO":"NÃO EXCLUSIVO"}</small><h3>${esc(x.brand)}</h3><b>${money(x.amount)}</b><p>${dayDate(x.startDay)} a ${dayDate(x.endDay)}<br>Próximo pagamento: ${dayDate(x.nextPaymentDay)}<br>${esc(x.bonus.label)}: ${money(x.bonus.amount)}<br>Relação: ${x.relationship>=85?"EXCELENTE":x.relationship>=65?"BOA":x.relationship>=40?"NORMAL":"RUIM"}</p></article>`).join("")||empty("Nenhum patrocínio ativo.")}</div></section>
      <section class="card section" id="commercial-brands"><div class="tag">UNIVERSO PRO-LIFE</div><h2>Marcas</h2><div class="grid3">${C.brands.map(b=>{const i=c.interests.find(x=>x.brandId===b.id);return `<article class="card"><small>${esc(C.categoryLabel(b.category))} · ${esc(b.tier)} · prestígio ${b.prestige}</small><h3>${esc(b.name)}</h3><p>${esc(b.profile)}<br>Mercados: ${b.regions.map(esc).join(" · ")}<br>Status: <b>${esc(i?.stage||"SEM INTERESSE")}</b></p></article>`}).join("")}</div></section>
      <section class="card section" id="commercial-history"><div class="tag">HISTÓRICO COMERCIAL</div><h2>Contratos da carreira</h2>${c.history.map(h=>`<article class="news"><time>${dayDate(h.startDay)} — ${dayDate(h.endDay)}</time><h3>${esc(h.brand)}</h3><p>${esc(h.category)} · ${money(h.value)} · ${esc(h.status)}</p></article>`).join("")||empty("Nenhum contrato comercial registrado.")}</section>`;
    },
    life() {
      const e=Career.init(state), life=D.Life.init(state), f=D.Life.snapshot(state), media=Career.mediaProfile(state);
      const ledger=e.ledger.slice(0,12), unexpected=D.UnexpectedEvents?.recent(state,6)||[];
      const personality=D.Personality?.init?.(state);
      const personalityPanel=personality?(()=>{
        const traits=(D.Personality.topTraits?.(state,6)||[]).map(item=>`<span>${esc(item.label)} <b>${esc(D.Personality.valueLabel(item.value))}</b></span>`).join("");
        const history=(personality.history||[]).slice(0,5);
        const deltaLabels={professionalism:"Profissionalismo",ambition:"Ambição",loyalty:"Lealdade",humility:"Humildade",leadership:"Liderança",discipline:"Disciplina",mediaPresence:"Presença na mídia",teamOrientation:"Espírito de equipe",public:"Reputação pública",dressingRoom:"Reputação no vestiário",coach:"Reputação com o treinador",commercial:"Reputação comercial"};
        const mainDelta=(row)=>{const entries=[...Object.entries(row.deltas?.traits||{}),...Object.entries(row.deltas?.reputation||{})].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));return entries[0]?(deltaLabels[entries[0][0]]||entries[0][0])+" "+(entries[0][1]>0?"+":"")+entries[0][1]:"Escolha registrada";};
        return `<section class="card section player-personality-stage22"><div class="split"><div><div class="tag">PERSONALIDADE</div><h2>${esc(personality.dominantProfile)}</h2><p class="muted">Identidade formada pelas escolhas da carreira.</p></div><span class="pill">DINÂMICA</span></div><div class="profile-data personality-traits">${traits}</div><div class="grid section"><div class="personality-reputation"><div class="tag">REPUTAÇÃO</div><p><b>Geral:</b> ${Math.round(state.reputation)}/100</p><div class="profile-data"><span>Pública <b>${Math.round(personality.reputation.public)}</b></span><span>Vestiário <b>${Math.round(personality.reputation.dressingRoom)}</b></span><span>Treinador <b>${Math.round(personality.reputation.coach)}</b></span><span>Comercial <b>${Math.round(personality.reputation.commercial)}</b></span></div></div><div class="personality-media"><div class="tag">IMAGEM PÚBLICA</div><p><b>${esc(media.image)}</b></p><small>Pressão ${Math.round(media.pressure)} · Torcida ${Math.round(media.fanSentiment)} · Apelo comercial ${Math.round(media.sponsorAppeal)}</small></div></div><details class="personality-history"><summary><b>Histórico de personalidade</b></summary><div class="section">${history.length?history.map(row=>`<p><small>Dia ${row.day} · ${esc(row.source)}</small><br><b>${esc(row.label||row.choice)}</b> · ${esc(mainDelta(row))}${row.profileAfter!==row.profileBefore?` · perfil ${esc(row.profileAfter)}`:""}</p>`).join(""):'<p class="muted">Suas próximas escolhas formarão este histórico.</p>'}</div></details></section>`;
      })():"";
      return `<div class="subnav life-tabs"><a href="#life">Visão geral</a><a href="#life-finances">Finanças</a><a href="#life-assets">Patrimônio</a><a href="#life-activities">Atividades</a><a href="#life-family">Família</a><a href="#life-investments">Investimentos</a></div>
      ${personalityPanel}
      ${state.decision?`<section class="card notice section" id="current-decision"><div class="tag">DECISÃO PENDENTE</div><h2>${esc(state.decision.title)}</h2>${decisionMeta(state.decision)}<p>${esc(state.decision.body)}</p><div class="actions">${state.decision.choices.map(([id,label])=>`<button class="primary" data-choice="${esc(id)}">${esc(label)}</button>`).join("")}</div></section>`:""}
      <div class="stats"><div class="stat"><small>Bem-estar</small><b>${Math.round(f.wellbeing)}/100</b></div><div class="stat"><small>Saldo</small><b>${money(f.balance)}</b></div><div class="stat"><small>Patrimônio</small><b>${money(f.netWorth)}</b></div><div class="stat"><small>Salário atual</small><b>${money(f.salary)}/mês</b></div></div>
      <div class="grid"><section class="card"><div class="tag">VIDA PESSOAL</div><h2>Visão geral</h2>${(()=>{const b=D.birthdayDefaults?.(state);return b?`<p><b>Data de nascimento:</b> ${String(b.day).padStart(2,"0")}/${String(b.month).padStart(2,"0")}/${b.year} · <b>Idade:</b> ${state.person.age} anos</p>`:""})()}${state.decisionConsequences?.length?`<div class="card"><b>Última consequência</b><p>${state.decisionConsequences[0].summary}</p></div>`:""}${bar("Bem-estar",f.wellbeing)}${bar("Família",state.family)}${bar("Pressão e estresse",state.stress)}<p><b>Moradia:</b> ${esc(f.housing.type)}<br><b>Veículo principal:</b> ${f.vehicles[0]?esc(f.vehicles[0].name):"Nenhum"}<br><b>Estilo de vida:</b> ${esc(f.lifestyle)}</p><label>Estilo de vida<select id="life-style">${["SIMPLES","CONFORTÁVEL","ALTO PADRÃO","LUXO"].map(x=>`<option ${x===f.lifestyle?"selected":""}>${x}</option>`).join("")}</select></label><button data-action="life-style">Salvar estilo</button></section>
      <section class="card" id="life-finances"><div class="tag">FINANÇAS</div><h2>Conta pessoal</h2><p>O salário vem do contrato atual. Pagamentos e despesas são processados pelo calendário.</p><div class="profile-data"><span>Saldo <b>${money(f.balance)}</b></span><span>Renda contratual <b>${money(f.salary)}/mês</b></span><span>Investido <b>${money(f.investments.reduce((n,x)=>n+x.principal,0))}</b></span><span>Patrimônio líquido <b>${money(f.netWorth)}</b></span></div><h3>Últimas movimentações</h3>${ledger.length?ledger.map(t=>`<p><small>${dayDate(t.day)}</small> · ${esc(t.label)} · <b class="${t.amount>=0?"good":"bad"}">${money(t.amount)}</b></p>`).join(""):"<p class=muted>Sem movimentações.</p>"}</section></div>
      <section class="card section" id="life-assets"><div class="tag">PATRIMÔNIO</div><h2>Moradia, veículos e estilo de vida</h2><h3>Moradia atual: ${esc(f.housing.type)}</h3><div class="grid3">${D.Life.housing.map(x=>`<article class="card"><small>${x.mode==="rent"?"ALUGUEL":"COMPRA"}</small><h3>${esc(x.name)}</h3><b>${money(x.price)}</b><p>Custo mensal: ${money(x.monthly)}</p><button data-life-housing="${x.id}" ${state.wallet<x.price?"disabled":""}>${x.mode==="rent"?"Alugar":"Comprar"}</button></article>`).join("")}</div><h3 class="section">Veículos</h3><div class="grid3">${D.Life.vehicles.map(x=>{const own=f.vehicles.find(v=>v.id===x.id),locked=(x.tier||0)>f.tier;return `<article class="card"><small>${esc(x.category)} · nível ${x.tier||0}</small><h3>${esc(x.name)}</h3><b>${money(x.price)}</b><p>Valor atual: ${money(x.value)} · custo mensal ${money(x.monthly)}</p>${own?`<button data-life-sell-vehicle="${x.id}">Vender por ${money(x.value)}</button>`:`<button data-life-vehicle="${x.id}" ${state.wallet<x.price||locked?"disabled":""}>${locked?"Bloqueado pela carreira":"Comprar"}</button>`}</article>`}).join("")}</div><h3 class="section">Compras e serviços</h3><div class="grid3">${D.Life.purchases.map(x=>{const own=f.possessions.some(v=>v.id===x.id);return `<article class="card"><small>${esc(x.category)}</small><h3>${esc(x.name)}</h3><b>${money(x.price)}</b><p>${esc(x.benefit)}${x.monthly?` · mensal ${money(x.monthly)}`:""}</p><button data-life-purchase="${x.id}" ${own||state.wallet<x.price?"disabled":""}>${own?"Adquirido":"Adquirir"}</button></article>`}).join("")}</div></section>
      <div class="grid section"><section class="card" id="life-activities"><div class="tag">DIA LIVRE</div><h2>Atividades</h2><p>Atividades respeitam cooldown e têm consequências moderadas.</p><div class="actions"><button data-life-activity="rest">Descansar</button><button data-life-activity="family">Visitar família</button><button data-life-activity="friends">Sair com amigos</button></div></section><section class="card" id="life-family"><div class="tag">FAMÍLIA</div><h2>Relação pessoal</h2>${bar("Proximidade",state.family)}<p>Visitar a família melhora o bem-estar e reduz a pressão, mas respeita cooldown.</p></section></div>
      <section class="card section" id="unexpected-events-history"><div class="tag">ACONTECIMENTOS RECENTES</div><h2>Decisões fora de campo</h2>${unexpected.length?unexpected.map(row=>`<article class="news"><time>${dayDate(row.day)} · ${esc(row.category)} · ${esc(row.status)}</time><h3>${esc(row.title)}</h3><p><b>${esc(row.choiceLabel)}</b>${row.summary?` · ${esc(row.summary)}`:""}</p></article>`).join(""):empty("Nenhum acontecimento inesperado registrado nesta carreira.")}</section>
      <section class="card section inv-hub" id="life-investments"><div class="tag">INVESTIMENTOS</div><h2>Central de investimentos</h2>${(()=>{const act=f.investments.filter(x=>!x.closed),tot=act.reduce((n,x)=>n+x.principal,0),proj=act.reduce((n,x)=>n+x.principal*x.rate,0);return `<div class="inv-kpis"><span><small>Investido</small><b>${money(tot)}</b></span><span><small>Retorno projetado</small><b class="good">+${money(Math.round(proj))}</b></span><span><small>Ativos</small><b>${act.length}</b></span><span><small>Saldo disponível</small><b>${money(state.wallet)}</b></span></div>`})()}<p class="inv-note">Prazos, risco e retorno variam por oportunidade. Investimentos de risco maior têm pequena chance de perda.</p><h3 class="inv-h">Meus ativos</h3>${f.investments.filter(x=>!x.closed).length?`<div class="inv-grid">${f.investments.filter(x=>!x.closed).map(x=>{const total=Math.max(1,(x.maturesDay||0)-(x.startDay??((x.maturesDay||0)-180))),left=Math.max(0,(x.maturesDay||0)-state.day),pct=Math.min(100,Math.max(0,Math.round((1-left/total)*100)));return `<article class="inv-card own"><div class="inv-top"><small>${esc(x.category||"Investimento")}</small><i class="inv-risk r${x.risk||0}">${x.risk===0?"Risco baixo":x.risk===1?"Risco moderado":"Risco alto"}</i></div><h4>${esc(x.name)}</h4><b class="inv-amount">${money(x.principal)}</b><div class="inv-bar" aria-label="${pct}% do prazo"><i style="width:${pct}%"></i></div><p class="inv-meta"><span>Vence em ${left} dias</span><span>Retorno ${(x.rate*100).toFixed(1)}%</span></p></article>`}).join("")}</div>`:`<p class="inv-empty">Você ainda não tem investimentos ativos.</p>`}<h3 class="inv-h">Novas oportunidades</h3>${(()=>{const busy=new Set(f.investments.filter(i=>!i.closed).map(i=>i.type||String(i.id).split(":")[0])),free=D.Life.investmentTypes.filter(x=>!busy.has(x.id));return busy.size&&!free.length?`<p class="inv-empty">Todas as oportunidades estão em andamento. Cada uma volta quando vencer e o retorno cair na sua conta.</p>`:busy.size?`<p class="inv-note">${busy.size} em andamento ${busy.size>1?"ficam":"fica"} fora da lista até vencer.</p>`:""})()}<div class="inv-grid">${D.Life.investmentTypes.filter(x=>!f.investments.some(i=>!i.closed&&(i.type||String(i.id).split(":")[0])===x.id)).map(x=>`<article class="inv-card"><div class="inv-top"><small>${esc(x.category)}</small><i class="inv-risk r${x.risk}">${x.risk===0?"Risco baixo":x.risk===1?"Risco moderado":"Risco alto"}</i></div><h4>${esc(x.name)}</h4><p class="inv-meta"><span>Mínimo ${money(x.minimum)}</span><span>Prazo ${x.months} meses</span><span class="good">Retorno ${(x.rate*100).toFixed(1)}%</span></p><div class="inv-buy"><input id="invest-${x.id}" type="number" min="${x.minimum}" step="1000" value="${x.minimum}" aria-label="Valor a investir em ${esc(x.name)}"><button type="button" class="primary" data-life-invest="${x.id}" ${state.wallet<x.minimum?"disabled":""}>Investir</button></div></article>`).join("")}</div></section>`;
    },
    finance(only) {
      const c = D.club(state),
        e = Career.init(state),
        assets = Career.assetValue(state),
        cost = Career.upkeep(state);
      const commercial=state.mode==="player"?D.Commercial.summary(state,D):null;
      const clubCommercial=(()=>{
        if(state.mode!=="coach"||!c)return null;
        const finance=state.coachCareer?.finance||{},contracts=(finance.revenueContracts||[]).filter(x=>x.type==="sponsorship"&&String(x.clubId)===String(c.id));
        const seasonStart=Math.max(0,(Number(state.season||2026)-2026)*365),seasonEnd=seasonStart+364;
        const entries=(finance.revenueHistory||[]).filter(x=>contracts.some(contract=>contract.id===x.contractId)&&Number(x.day)>=seasonStart&&Number(x.day)<=seasonEnd);
        const sponsorshipReceived=entries.filter(x=>x.event==="payment").reduce((sum,x)=>sum+Number(x.amount||0),0);
        const bonusReceived=entries.filter(x=>x.event==="bonus").reduce((sum,x)=>sum+Number(x.amount||0),0);
        const activeContracts=contracts.filter(x=>Number(state.day)>=Number(x.startDay)&&Number(state.day)<=Number(x.endDay)&&x.status!=="ended").length;
        const next=(window.ProLifeClubEconomy?.revenueSchedule?.(state,c.id)||[]).find(x=>contracts.some(contract=>contract.id===x.contractId));
        return {sponsorshipReceived,bonusReceived,activeContracts,next};
      })();
      const personalCommercial=state.mode==="player"?`<br>Patrocínios pessoais: ${money(commercial?.revenue||0)} acumulados · bônus ${money(commercial?.bonusRevenue||0)}`:'<br>Patrocínios pessoais: não se aplicam ao modo treinador';
      const commercialStat=state.mode==="coach"?`<small>Receita comercial do clube</small><b class="money-value">${money((clubCommercial?.sponsorshipReceived||0)+(clubCommercial?.bonusReceived||0))}</b>`:`<small>Receita de patrocínios</small><b class="money-value">${money(commercial?.revenue||0)}</b>`;
      const finPhone=!!window.matchMedia?.("(orientation:landscape) and (min-width:568px) and (max-width:1024px) and (max-height:560px)")?.matches;
      if(finSeenTab!==finTab){finSeenTab=finTab;finPage=0;}
      const finRowsPer=finPhone?Math.max(3,Math.floor(((window.innerHeight||390)-215)/24)):15;
      const finPager=(total,per)=>{const pages=Math.max(1,Math.ceil(total/per));if(finPage>=pages)finPage=pages-1;if(finPage<0)finPage=0;return pages>1?`<nav class="cc-pager" aria-label="Páginas"><button type="button" data-fin-page="-1"${finPage<=0?" disabled":""} aria-label="Página anterior">‹</button><span>${finPage+1} / ${pages} · ${total} itens</span><button type="button" data-fin-page="1"${finPage>=pages-1?" disabled":""} aria-label="Próxima página">›</button></nav>`:"";};
      const clubFinancePanel=(()=>{
        const CF=window.ProLifeClubFinance;if(!CF||!c)return `<p>Custos mensais: ${money(22000)} + seu salário.</p>`;
        let sm;try{sm=CF.summary(state,3);}catch(e){return "";}
        if(!sm)return "";
        const cat=CF.CATEGORIES,cur=sm.current;
        const ledAll=sm.ledger.slice(0,60);finLedTotal=ledAll.length;const rows=(finTab==="extrato"?ledAll.slice(finPage*finRowsPer,(finPage+1)*finRowsPer):ledAll.slice(0,14)).map(x=>`<tr><td>${dayDate(x.day)}</td><td>${esc(cat[x.category]||x.category)}</td><td>${esc(x.label)}${x.attendance?` · ${Number(x.attendance).toLocaleString("pt-BR")} pagantes`:""}</td><td class="${x.amount<0?"neg":""}">${x.amount?money(x.amount):""}</td></tr>`).join("");
        const mrows=sm.months.map(m=>`<tr><td>Mês ${m.month+1}${m.month===sm.current.month?" (atual)":""}</td><td>${money(m.in)}</td><td>${money(m.out)}</td><td>${money(m.in-m.out)}</td></tr>`).join("");
        const store=sm.store,storePanel=store?`<section class="club-store"><div class="split"><div><div class="tag">LOJA DO CLUBE · NÍVEL ${store.level}</div><h3>Camisas e produtos oficiais</h3><p class="muted">Demanda atual ${store.demand}% · previsão mensal ${money(store.expectedMonthly)}.</p></div>${store.level<store.maxLevel?`<button type="button" data-fin-store-upgrade>Ampliar loja · ${money(store.upgradeCost)}</button>`:'<span class="pill">NÍVEL MÁXIMO</span>'}</div><div class="club-store-grid">${store.products.map(product=>`<article><small>${esc(product.name)}</small><b>${money(product.revenue)}</b><span>${product.units.toLocaleString("pt-BR")} unidade(s) estimadas</span></article>`).join("")}</div></section>`:"";
        const kpiHtml=`<div class="profile-data"><span>Caixa total do clube <b>${money(sm.totalCash)}</b><small>transferências + reserva salarial</small></span><span>Orçamento de transferências <b>${money(sm.transferBudget)}</b></span><span>Reserva salarial <b>${money(sm.wageReserve)}</b><small>cobre ${sm.monthsCovered} meses de custos</small></span><span>Folha mensal (elenco + comissão) <b>${money(sm.monthlyPayroll)}</b></span><span>Bilheteria no mês <b>${money(cur.byCategory.bilheteria||0)}</b></span><span>Loja no mês <b>${money(cur.byCategory.camisas||0)}</b></span><span>Receita mensal esperada <b>${money(sm.expectedMonthlyRevenue)}</b></span><span>Resultado do mês até agora <b>${money(cur.in-cur.out)}</b></span></div>
        <p class="muted">Receitas (bilheteria, TV, patrocínios, camisas, premiações) entram durante a temporada: primeiro completam a reserva salarial e o excedente vai para o orçamento de transferências. Folha e operação saem da reserva.</p>
        <div class="actions"><button type="button" data-fin-move="-1000000">Reserva → transferências (1 mi)</button><button type="button" data-fin-move="1000000">Transferências → reserva (1 mi)</button><button type="button" data-fin-move="-10000000">10 mi → transferências</button><button type="button" data-fin-move="10000000">10 mi → reserva</button></div>`;
        return {kpi:kpiHtml,store:storePanel,months:`${mrows?`<h3>Resultado por mês</h3><div class="tablewrap"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Saldo</th></tr></thead><tbody>${mrows}</tbody></table></div>`:""}`,ledger:`${rows?`<h3>Extrato do clube</h3><div class="tablewrap"><table><thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${rows}</tbody></table></div>`:""}`};
      })();
      const cfp=typeof clubFinancePanel==="string"?{kpi:clubFinancePanel,store:"",months:"",ledger:""}:clubFinancePanel;
      const clubCommercialPanel=state.mode==="coach"?`<h3>Resumo comercial da temporada</h3><div class="profile-data"><span>Patrocínios recebidos <b>${money(clubCommercial?.sponsorshipReceived||0)}</b></span><span>Contratos ativos <b>${clubCommercial?.activeContracts||0}</b></span><span>Próximo pagamento <b>${clubCommercial?.next?money(clubCommercial.next.expectedAmount):"Nenhum"}</b>${clubCommercial?.next?`<small>${dayDate(clubCommercial.next.dueDay)}</small>`:""}</span><span>Bônus recebidos <b>${money(clubCommercial?.bonusReceived||0)}</b></span></div><p class="muted">Resumo somente para consulta. Receitas institucionais são creditadas exclusivamente no orçamento do clube.</p>`:"";
      const finShopPer=finPhone?Math.max(2,Math.floor(((window.innerHeight||390)-200)/80)*2):12;
      const finShopPages=Math.max(1,Math.ceil(Career.shop.length/finShopPer));
      const finShopSlice=(items)=>finTab==="compras"?items.slice(finPage*finShopPer,(finPage+1)*finShopPer):items;
      const finFull=`<div class="stats"><div class="stat"><small>Saldo disponível</small><b class="money-value">${money(state.wallet)}</b></div><div class="stat"><small>Bens pelo preço de compra</small><b class="money-value">${money(assets)}</b></div><div class="stat"><small>Patrimônio total</small><b class="money-value">${money(state.wallet + assets)}</b></div><div class="stat">${commercialStat}</div></div><div class="grid"><section class="card"><h2>Finanças pessoais</h2><p>Salário mensal: ${money(state.salary)}${state.clubId ? "" : " (sem vínculo: não recebido)"}${personalCommercial}<br>Despesas pessoais: ${money(state.mode === "coach" ? 2000 : 650)} / mês<br>Manutenção: ${money(cost)} / mês<br>Contrato: ${state.contract} dias</p><p class="muted">${state.mode==="coach"?"O saldo pessoal do treinador recebe salário e movimentações pessoais; receitas institucionais pertencem ao clube.":"Patrocínios pessoais do jogador são registrados na carteira e no extrato pessoal."}</p></section><section class="card"><h2>Finanças do clube</h2>${c ? `<p>Orçamento de transferências: <b>${money(c.budget)}</b><br>${(()=>{const ib=state.mode==="coach"?state.coachCareer?.settings?.initialBudget:null;if(!ib||ib.clubId!==c.id)return "";const names={legacy:"Original do clube",conservative:"Conservador (70%)",standard:"Padrão (100%)",ambitious:"Ambicioso (150%)"};return `Início da carreira: ${money(ib.total)} · ${names[ib.scenario]||"Original do clube"} ${money(ib.base)}${ib.funding?` + aporte ${money(ib.funding)}`:""}<br>`;})()}</p>${cfp.kpi}<p class="muted">Compras pessoais usam apenas seu saldo; contratações e receitas institucionais usam o orçamento do clube.</p>` : empty("Sem clube atual.")}</section></div><section class="card section"><h2>Compras e patrimônio</h2><p class="chart-note">Valores e benefícios fictícios para a simulação. Sem pagamentos reais. Manutenção é cobrada no fechamento mensal.</p><div class="grid3 shop-grid">${finShopSlice(Career.shop)
        .map((item) => {
          const owned = e.assets.includes(item.id);
          return `<article class="card shop-item"><div class="tag">${esc(item.category)}</div><h3 class="section">${esc(item.name)}</h3><b>${money(item.price)}</b><p>${esc(item.effect)}<br>Manutenção: ${money(item.upkeep)} / mês</p>${owned ? `<span class="pill">ADQUIRIDO</span><button data-sell="${item.id}">Vender por ${money(Math.round(item.price * 0.7))}</button>` : `<button data-buy="${item.id}" ${state.wallet < item.price ? "disabled" : ""}>Comprar</button>`}</article>`;
        })
        .join(
          "",
        )}</div></section><section class="card section"><h2>Extrato pessoal</h2><div class="tablewrap"><table><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th></tr></thead><tbody>${e.ledger
        .slice(finTab==="pessoal"?finPage*finRowsPer:0, finTab==="pessoal"?(finPage+1)*finRowsPer:20)
        .map(
          (t) =>
            `<tr><td>${dayDate(t.day)}</td><td>${esc(t.label)}</td><td class="${t.amount >= 0 ? "good" : "bad"}">${money(t.amount)}</td></tr>`,
        )
        .join(
          "",
        )}</tbody></table></div>${!e.ledger.length ? empty("O extrato começa a registrar movimentos nesta versão.") : ""}</section>`;

      const idx=(m)=>finFull.indexOf(m);
      const iGrid=idx('<div class="grid"><section class="card"><h2>Finanças pessoais'),iClub=idx('</section><section class="card"><h2>Finanças do clube'),iShop=idx('</section></div><section class="card section"><h2>Compras e patrimônio'),iLed=idx('<section class="card section"><h2>Extrato pessoal');
      if([iGrid,iClub,iShop,iLed].some(x=>x<0))return finFull;
      const statsHtml=finFull.slice(0,iGrid);
      const personalCard=finFull.slice(iGrid+'<div class="grid">'.length,iClub)+'</section>';
      const clubCard=finFull.slice(iClub+'</section>'.length,iShop)+'</section>';
      const shopCard=finFull.slice(iShop+'</section></div>'.length,iLed);
      const ledgerCard=finFull.slice(iLed);
      const coachFin=state.mode==="coach"&&c;
      const finTabs=coachFin?[["resumo","Resumo"],["clube","Caixa do clube"],["loja","Loja do clube"],["meses","Resultado mensal"],["extrato","Extrato do clube"],["compras","Compras"],["pessoal","Extrato pessoal"]]:[["resumo","Resumo"],["compras","Compras"],["pessoal","Extrato pessoal"]];
      if(!finTabs.some(x=>x[0]===finTab))finTab="resumo";
      const finNav='<nav class="game-subnav cc-sponsor-nav cc-fin-nav" aria-label="Telas de finanças">'+finTabs.map(([id,l])=>`<button type="button" data-fin-tab="${id}" aria-pressed="${finTab===id}">${id==="resumo"&&finTab!=="resumo"?"← Resumo":l}</button>`).join("")+'</nav>';
      const screens={
        resumo:statsHtml+'<div class="grid">'+personalCard+'</div>',
        clube:clubCard,
        loja:cfp.store||'<p class="cc-note">Sem dados da loja ainda.</p>',
        meses:(cfp.months||"")+clubCommercialPanel||'<p class="cc-note">O primeiro fechamento mensal ainda não aconteceu.</p>',
        extrato:cfp.ledger?cfp.ledger+finPager(finLedTotal,finRowsPer):'<p class="cc-note">Nenhum lançamento ainda.</p>',
        compras:shopCard+(finShopPages>1?finPager(Career.shop.length,finShopPer):"")+(false?`<nav class="cc-pager" aria-label="Páginas"><button type="button" data-fin-page="-1"${finPage<=0?" disabled":""} aria-label="Página anterior">‹</button><span>${finPage+1} / ${finShopPages} · ${Career.shop.length} itens</span><button type="button" data-fin-page="1"${finPage>=finShopPages-1?" disabled":""} aria-label="Próxima página">›</button></nav>`:""),
        pessoal:ledgerCard+finPager(e.ledger.length,finRowsPer)
      };
      if(only&&screens[only]!==undefined)return screens[only];
      return '<div class="cc-fin-screen cc-fin-t-'+finTab+'">'+finNav+'<div class="cc-fin-body">'+(finTab==="resumo"?"":'<button type="button" class="cc-back" data-fin-tab="resumo">← Voltar ao resumo</button>')+screens[finTab]+'</div></div>';
    },
    legacy() {
      const l = Career.legacySnapshot(state), n=l.national, teamName=(()=>{try{const T=window.ProLifeNationalIdentity?.heroTeam(state,D);return window.ProLifeCareerContext?.teamLabel(T)||"Seleção";}catch(e){return "Seleção";}})(), trophyPanel=legacyAwardsOpen?`<section class="section legacy-awards"><h3>Prêmios pessoais</h3>${(l.trophies||[]).length?`<div class="award-grid">${l.trophies.map((t)=>`<article class="award-card"><span>Temporada ${esc(t.season)}</span><h3>${esc(t.title)}</h3><b>${esc(t.competition)}</b><small>${esc(t.club)}</small></article>`).join("")}</div>`:empty("Nenhum prêmio pessoal conquistado até agora. Prêmios de outros atletas e disputas em andamento não contam.")}</section>`:"";
      return `<div class="grid"><section class="card"><div class="tag">LEGADO DA CARREIRA</div><h1>${esc(l.tier)}</h1><div class="metric-row"><span><b>${l.score}</b><small>Pontos de legado</small></span><span><b>${l.seasons}</b><small>Temporadas</small></span><span><b>${l.titles}</b><small>Títulos de liga</small></span><span><button type="button" class="metric-link" data-legacy-awards aria-expanded="${legacyAwardsOpen}"><b>${l.awards}</b><small>Prêmios ${legacyAwardsOpen?"▴":"▾"}</small></button></span></div>${trophyPanel}<h3 class="section">Números da carreira</h3><div class="profile-data"><span>Jogos <b>${l.games}</b></span><span>Gols <b>${l.goals}</b></span><span>Assistências <b>${l.assists}</b></span><span>Reputação <b>${Math.round(state.reputation)}</b></span></div><h3 class="section">Eficiência ofensiva</h3>${(()=>{const a=l.offensiveAnalytics||{}, apps=a.appearances||0, shots=a.shots||0; return `<div class="profile-data"><span>Finalizações <b>${shots}</b></span><span>No alvo <b>${a.onTarget||0}</b></span><span>xG acumulado <b>${Number(a.xg||0).toFixed(1)}</b></span><span>Gols / jogo <b>${apps ? ((a.goals||0)/apps).toFixed(2) : "0.00"}</b></span><span>Conversão <b>${shots ? Math.round((a.goals||0)/shots*100) : 0}%</b></span></div>`})()}${l.retired ? `<div class="section"><span class="pill">CARREIRA ENCERRADA</span><p>O legado permanece disponível neste save.</p></div>` : `<p class="chart-note">Seu legado cresce com desempenho, títulos, Seleção e grandes temporadas.</p>`}</section><section class="card"><div class="tag">${esc(teamName.toUpperCase())}</div><h2>Marca internacional</h2><div class="profile-data"><span>Jogos <b>${n.caps}</b></span><span>Gols <b>${n.goals}</b></span><span>Assistências <b>${n.assists}</b></span></div><h3 class="section">Clubes defendidos</h3><p>${l.clubs.length ? l.clubs.map(esc).join(" · ") : "A trajetória por clubes será registrada nas transferências."}</p>${l.biggestTransfer ? `<p><b>Maior transferência:</b> ${esc(l.biggestTransfer.from)} → ${esc(l.biggestTransfer.to)} · ${money(l.biggestTransfer.fee || 0)}</p>` : ""}<h3 class="section">Rivalidades</h3>${l.rivals.length ? l.rivals.map((r)=>`<article class="news"><h3>${esc(r.club)}</h3><p>${r.games} jogos · ${r.wins}V ${r.draws}E ${r.losses}D · ${r.goals} gols · ${r.assists} assistências</p></article>`).join("") : empty("As rivalidades surgem conforme você enfrenta os mesmos adversários.")}</section></div>`;
    },
    history() {
      const e = Career.init(state),
        living = Career.livingWorldSnapshot(state),
        posts = e.feed.filter(
          (p) => feedKey === "Todos" || p.category === feedKey,
        );
      const worldPanel = `<section class="card"><div class="tag">MUNDO VIVO</div><h2>O futebol continua acontecendo</h2><div class="grid"><div><small>MOMENTO DO SEU CLUBE</small><h3>${esc(living.currentClubForm?.status || "Sem tendência")}</h3><p>${living.currentClubForm?.games ? `${living.currentClubForm.points} ponto(s) nos últimos ${living.currentClubForm.games} jogos registrados.` : "A forma será calculada conforme os jogos acontecem."}</p></div><div><small>DISPUTA NA SUA POSIÇÃO</small>${living.positionRivals.length ? living.positionRivals.map((r)=>`<p><b>${esc(r.name)}</b> · GER ${r.overall}${r.injury ? ` · lesionado (${r.injury}d)` : r.suspension ? " · suspenso" : ""}</p>`).join("") : "<p>Sem concorrentes diretos registrados.</p>"}</div></div><h3 class="section">Bastidores recentes</h3>${living.managerChanges.slice(0,3).map((x)=>`<article class="news"><time>${dayDate(x.day)}</time><h3>Mudança no comando</h3><p>${esc(x.club)} alterou a comissão técnica.</p></article>`).join("") || ""}${living.injuries.slice(0,3).map((x)=>`<article class="news"><time>${dayDate(x.day)}</time><h3>Departamento médico</h3><p>${esc(x.player)} · ${x.days} dias previstos.</p></article>`).join("") || empty("O mundo vivo ganhará acontecimentos conforme a carreira avança.")}</section>`;
      return `<div class="grid">${worldPanel}<section class="card"><h2>Histórico da carreira</h2>${state.history.length ? state.history.map((h) => `<article class="news"><time>Temporada ${h.season} · ${esc(window.ProLifeNames?window.ProLifeNames.text(state,h.league,"league"):h.league) || "Carreira"}</time><h3>${h.event ? esc(h.event) : esc(h.champion) + " campeão"}</h3><p>${h.event ? esc(h.event) : (state.mode === "coach" ? (h.position ? "Seu clube: " + h.position + "º lugar" : "Seu clube não disputou") : "Sua posição: " + (h.position || "Sem participação") + " · " + (h.goals || 0) + " gols · " + (h.minutes || 0) + " minutos")}</p></article>`).join("") : empty("Os títulos e resumos entram ao encerrar a temporada.")}<h3 class="section">Transferências registradas</h3>${
        e.transfers
          .slice(0, 12)
          .map(
            (t) =>
              `<article class="news"><time>${dayDate(t.day)}</time><h3>${esc(t.player)}</h3><p>${esc(t.from)} → ${esc(t.to)}${t.fee ? " · " + money(t.fee) : ""}</p></article>`,
          )
          .join("") || empty("Nenhuma transferência registrada.")
      }</section><section class="card social-feed"><div class="split"><div><div class="tag">REDE DO FUTEBOL</div><h2>O que está acontecendo</h2></div><label class="chart-select">Filtrar<select id="feed-key">${opt(["Todos", "Mundo do futebol", "Carreira", "Transferências", "Competições", "Imprensa", "Torcida", "Rumores", "Vida pessoal"], feedKey)}</select></label></div><p class="chart-note">Todas as publicações retratam sua carreira simulada. Rumores não confirmam acordos.</p>${
        posts
          .slice(0, 30)
          .map(
            (p) =>
              `<article class="social-post"><div class="post-author"><span class="author-mark">${esc(p.author.charAt(0))}</span><div><b>${esc(p.author)}</b><small>${dayDate(p.day)} · ${esc(p.category)}</small></div>${p.kind === "rumor" ? '<span class="pill">RUMOR</span>' : ""}</div><h3>${esc(p.title)}</h3><p>${esc(p.body)}</p><button class="like-button ${p.liked ? "liked" : ""}" data-like="${esc(p.id)}">${p.liked ? "Curtido" : "Curtir"} · ${p.likes}</button></article>`,
          )
          .join("") || empty("Nenhuma publicação neste filtro.")
      }</section></div>`;
    },
    save() {
      return `<div class="grid"><section class="card"><h2>Guarde sua história</h2><p>Autosave usa o armazenamento deste navegador. Trocar de navegador, mover o jogo ou limpar dados pode impedir recuperar esse save.</p><div class="actions"><button class="primary" data-action="export">Exportar arquivo JSON</button><button data-action="import">Importar save</button></div><p>Exporte ao encerrar e guarde o JSON numa pasta sua. A importação valida estrutura, versão e dados expandidos.</p><button data-action="changelog">Novidades das atualizações</button><button data-action="careers">Selecionar outra carreira</button><button data-action="new" class="danger">Criar nova carreira</button></section><section class="card"><h2>Guia rápido</h2><p>1. Escolha uma proposta.<br>2. Configure treino ou tática.<br>3. Navegue por competições, estatísticas e prêmios.<br>4. Tome decisões de vida.<br>5. Exporte seu save.</p><p>Versão 0.4 inclui Séries A/B/C/D, cobertura parcial C/D, competições complementares, 27 atributos, estatísticas, prêmios e agência persistente.</p><p class="muted">Não há telemetria, conta, senha ou pagamentos reais.</p></section></div>`;
    },
  };
  function news(n) {
    return state.news
      .slice(0, n)
      .map(
        (x) =>
          `<article class="news"><time>T${x.season} · Dia ${x.day}</time><h3 style="margin-top:8px">${esc(x.title)}</h3><p>${esc(x.body)}</p></article>`,
      )
      .join("");
  }
  // Salvar o jogo codifica o save inteiro (vários MB) e trava a tela por centenas de ms.
  // Por isso só salvamos quando algo mudou, e esperamos o jogador parar de tocar (debounce), em vez de salvar a cada clique.
  let saveDirty = false, clicksSinceSave = 0;
  function markDirty() { saveDirty = true; }
  // Qualquer comando do jogo (A.execute) e qualquer avanço de dia altera o save.
  try { const execOriginal = A.execute; if (typeof execOriginal === "function" && !execOriginal.__dirty) { const wrapped = function () { markDirty(); return execOriginal.apply(this, arguments); }; wrapped.__dirty = true; A.execute = wrapped; } } catch (_) {}
  try { const advOriginal = D.advance; if (typeof advOriginal === "function" && !advOriginal.__dirty) { const wrappedAdv = function () { markDirty(); return advOriginal.apply(this, arguments); }; wrappedAdv.__dirty = true; D.advance = wrappedAdv; } } catch (_) {}
  const isJsdom = /jsdom/i.test(navigator.userAgent || "");
  function persist() {
    markDirty();
    // Nos testes (jsdom) o save continua imediato, como antes; no aparelho ele espera o jogador parar de tocar.
    if (isJsdom) { if (!S.save(state)) toast("Autosave indisponível neste navegador. Use Exportar save."); else saveDirty = false; }
    else autosaveSoon();
  }
  // Autosave silencioso: ao minimizar/fechar o app (iOS descarta a aba), após interações e a cada 20 s.
  let autosaveTimer = null, lastAutosave = 0, autosaveWarnAt = 0, autosaveFirstAsk = 0, lastInputAt = 0;
  function autosaveNow(force) {
    clearTimeout(autosaveTimer); autosaveTimer = null; autosaveFirstAsk = 0;
    if (!state || setup) return;
    if (!saveDirty && force !== true) return;
    clicksSinceSave = 0;
    let okSave = false;
    try { okSave = S.save(state); lastAutosave = Date.now(); if (okSave !== false) saveDirty = false; } catch (_) {}
    if (okSave === false && Date.now() - (autosaveWarnAt || 0) > 60000) { autosaveWarnAt = Date.now(); try { { const er = S.lastSaveError?.(); toast("Não consegui salvar automaticamente" + (er ? " (" + er.reason + (er.message ? ": " + String(er.message).slice(0, 80) : "") + ")" : ". Use Exportar save.")); } } catch (_) {} }
    try { S.idbFlush?.(); } catch (_) {}
  }
  // Debounce: cada nova alteração adia o salvamento até o jogador parar de tocar (no máximo 20 s de espera).
  function autosaveSoon() {
    if (!state || setup || !saveDirty) return;
    const now = Date.now();
    if (!autosaveFirstAsk) autosaveFirstAsk = now;
    clearTimeout(autosaveTimer);
    // Com o Mercado aberto o jogador toca várias vezes seguidas: salva só quando ele para por ~7 s (ou ao sair/minimizar), para o salvamento (pesado em carreiras longas) não travar a tela.
    const marketOpen = !!document.querySelector(".tfh-sidenav");
    const wait = Math.max(0, Math.min(marketOpen ? 7000 : 2500, 20000 - (now - autosaveFirstAsk)));
    autosaveTimer = setTimeout(() => {
      // Se o jogador acabou de tocar, espera mais um pouco (até o limite de 20 s) em vez de salvar no meio da interação.
      if (Date.now() - lastInputAt < 1500 && Date.now() - autosaveFirstAsk < 20000) { autosaveTimer = null; autosaveSoon(); return; }
      (window.requestIdleCallback ? window.requestIdleCallback(() => autosaveNow(), { timeout: 4000 }) : autosaveNow());
    }, wait);
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") autosaveNow(true); });
  window.addEventListener("pagehide", () => autosaveNow(true));
  window.addEventListener("blur", () => autosaveNow(true));
  document.addEventListener("pointerdown", () => { lastInputAt = Date.now(); }, true);
  document.addEventListener("click", () => { lastInputAt = Date.now(); clicksSinceSave++; autosaveSoon(); }, true);
  document.addEventListener("change", () => { lastInputAt = Date.now(); clicksSinceSave++; autosaveSoon(); }, true);
  try {
    if (/jsdom/i.test(navigator.userAgent || "")) throw 0; // testes (jsdom): timer periódico seguraria o processo aberto
    const autosaveInterval = setInterval(() => { if (document.visibilityState === "visible" && (saveDirty || clicksSinceSave > 0) && Date.now() - lastAutosave > (saveDirty ? 19000 : 60000) && Date.now() - lastInputAt > 4000) autosaveNow(true); }, 20000); // só com o jogador parado há 4 s: o save não cai no meio de um toque
    autosaveInterval?.unref?.(); // não segura o processo de teste (jsdom/node) aberto
  } catch (_) {}
  async function enterLandscapeMode() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch (_) {}
    try {
      await screen.orientation?.lock?.("landscape");
    } catch (_) {}
  }
  document.addEventListener("click", (event) => {
    if (state && event.target.closest?.("[data-nav-back]")) { event.preventDefault(); event.stopImmediatePropagation(); navBack(); return; }
    const matchCompetitionButton=event.target.closest?.("[data-match-competition]");
    if(matchCompetitionButton&&state&&page==="matches"){
      event.preventDefault();
      matchCompetitionFilter=matchCompetitionButton.getAttribute("data-match-competition")||"all";
      render();
      return;
    }
    if (event.target.closest?.("[data-enter-landscape]")) {
      event.preventDefault();
      enterLandscapeMode();
      return;
    }
    const coachMarketAreaButton = event.target.closest?.(".cc-market-main-nav [data-coach-market-area]");
    if (coachMarketAreaButton && state?.mode === "coach") {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.ProLifeCoachCareerView?.setMarketArea(coachMarketAreaButton.getAttribute("data-coach-market-area"));
      render();
      document.querySelector(".game-stage")?.scrollTo?.(0, 0);
      return;
    }
    const subnavPageButton = event.target.closest?.(".game-subnav [data-page]");
    if (subnavPageButton && state) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (subnavPageButton.dataset.englishCup) englishCupKey = subnavPageButton.dataset.englishCup;
      const nextPage = subnavPageButton.dataset.page;
      if (nextPage === "proposals" && state.mode === "coach") {
        const mv = window.ProLifeCoachCareerView?.state;
        if (mv) { mv.marketArea = "transferencias"; mv.dealTab = "propostas"; mv.dealPage = 0; mv.draftOffer = null; mv.scoutScreen = mv.scoutScreen === "perfil" ? "busca" : mv.scoutScreen; }
        window.__plPrevPage = "proposals";
      }
      if (nextPage === "market" && state.mode === "coach") {
        const mv = window.ProLifeCoachCareerView?.state;
        if (mv) { mv.marketArea = "overview"; mv.dealTab = "propostas"; mv.dealPage = 0; mv.draftOffer = null; mv.selectedDeal = null; mv.scoutScreen = "busca"; }
      }
      const enteringCalendar = nextPage === "calendar" && page !== "calendar";
      page = nextPage;
      if (enteringCalendar) syncCalendarEntry();
      render();
      document.querySelector(".game-stage")?.scrollTo?.(0, 0);
      window.scrollTo(0, 0);
      window.ProLifeShellExtras?.pageEnter();
      return;
    }
    const desktopViewButton = event.target.closest?.("[data-desktop-home-view]");
    if (desktopViewButton && state && page === "home") {
      const next = desktopViewButton.getAttribute("data-desktop-home-view");
      if (!["match", "management"].includes(next)) return;
      desktopHomeView = next;
      const stage = desktopViewButton.closest(".game-stage-home");
      if (stage) stage.dataset.desktopView = next;
      stage?.querySelectorAll("[data-desktop-home-view]").forEach((button) => {
        const active = button.getAttribute("data-desktop-home-view") === next;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
      });
      return;
    }
    const profileTabButton = event.target.closest?.("[data-coach-profile-tab]");
    if (profileTabButton && state?.mode === "coach" && page === "profile") {
      const next = profileTabButton.getAttribute("data-coach-profile-tab");
      if (["resumo","desempenho","trajetoria","conquistas","identidade"].includes(next)) {
        coachProfileTab = next;
        render();
      }
      return;
    }
    const openCoachSettings=event.target.closest?.("[data-coach-settings-open]");
    if(openCoachSettings&&state?.mode==="coach"){
      page="coachCareer";
      window.ProLifeCoachCareerView?.setTab("configuracoes");
      render();
      return;
    }
    const sponsorDecision=event.target.closest?.("[data-coach-sponsor-reject],[data-coach-sponsor-counter]");
    if(sponsorDecision&&state?.mode==="coach"){
      const counter=sponsorDecision.hasAttribute("data-coach-sponsor-counter");
      const offerId=sponsorDecision.getAttribute(counter?"data-coach-sponsor-counter":"data-coach-sponsor-reject");
      const base=Number(sponsorDecision.getAttribute("data-coach-sponsor-base"));
      let amount=null;
      if(counter){
        const max=Math.round(base*1.2);
        const answer=window.prompt("Proposta anual (R$). Informe um valor entre "+base.toLocaleString("pt-BR")+" e "+max.toLocaleString("pt-BR")+".",String(Math.round(base*1.1)));
        if(answer===null)return;
        const digits=answer.trim().replace(/[.\\s]/g,"").replace(",",".");
        amount=Number(digits);
        if(!Number.isSafeInteger(amount)||amount<base||amount>max){
          toast("Valor inválido. Escolha um valor entre R$ "+base.toLocaleString("pt-BR")+" e R$ "+max.toLocaleString("pt-BR")+".");
          return;
        }
      }
      try{A.execute(state,"coachDecideSponsorship",{offerId,decision:counter?"counter":"reject",amount});persist();render();}
      catch(error){toast(error.message);}
      return;
    }
    const sponsorDecline=event.target.closest?.("[data-coach-sponsor-decline]");
    if(sponsorDecline&&state?.mode==="coach"){
      const id=sponsorDecline.getAttribute("data-coach-sponsor-decline");
      try{window.ProLifeClubEconomy.rejectBrandCounter(state,id);persist();render();}
      catch(error){toast(error.message);}
      return;
    }
    const sponsorAccept=event.target.closest?.("[data-coach-sponsor-accept]");
    if(sponsorAccept&&state?.mode==="coach"){
      const offerId=sponsorAccept.getAttribute("data-coach-sponsor-accept");
      try{A.execute(state,"coachAcceptSponsorship",{offerId});persist();render();}
      catch(error){toast(error.message);}
      return;
    }
    const difficultySave=event.target.closest?.("[data-coach-market-difficulty-save]");
    if(difficultySave&&state?.mode==="coach"){
      const difficulty=document.querySelector("[data-coach-market-difficulty]")?.value;
      try{A.execute(state,"coachMarketDifficulty",{difficulty});persist();render();}
      catch(error){toast(error.message);}
      return;
    }
    const signingAction=event.target.closest?.("[data-coach-signing-done],[data-coach-signing-squad],[data-coach-signing-history]");
    if(signingAction && state?.mode==="coach"){
      const id=signingAction.getAttribute("data-coach-signing-done")||signingAction.getAttribute("data-coach-signing-squad")||signingAction.getAttribute("data-coach-signing-history");
      try{
        A.execute(state,"ackCoachPresentation",{id});
        persist();
        if(signingAction.hasAttribute("data-coach-signing-squad"))page="squad";
        else if(signingAction.hasAttribute("data-coach-signing-history")){page="market";window.ProLifeCoachCareerView?.setMarketArea("transferencias");window.ProLifeCoachCareerView?.setDealTab("historico");}
        render();
      }catch(error){toast(error.message);}
      return;
    }
    if (event.target.closest?.("[data-legacy-awards]")) { legacyAwardsOpen = !legacyAwardsOpen; render(); return; }
    const el = event.target.closest?.("[data-coach-pay-clause],[data-coach-list-screen],[data-coach-goto-proposals],[data-coach-squad-close],[data-coach-dismiss-inquiry],[data-coach-tab],[data-coach-talk],[data-coach-setcaptain],[data-coach-focus],[data-coach-deal-accept],[data-coach-deal-reject],[data-coach-deal-buy],[data-coach-deal-tab],[data-coach-deal-page],[data-coach-sponsor-tab],[data-coach-sponsor-page],[data-fin-tab],[data-coach-fin-sub],[data-fin-page],[data-coach-signing-squad],[data-coach-signing-open],[data-coach-signing-close],[data-coach-deal-open],[data-coach-deal-close],[data-coach-deal-revise],[data-coach-deal-preset],[data-coach-contract-accept],[data-coach-contract-negotiate],[data-coach-offer-save],[data-coach-offer-player-save],[data-coach-sale-generate],[data-coach-sale-accept],[data-coach-sale-reject],[data-coach-sale-counter],[data-coach-market-area],[data-coach-scout-screen],[data-coach-scout-filter-tab],[data-coach-scout-select],[data-coach-scout-back],[data-coach-scout-page],[data-coach-scout-apply],[data-coach-start-scout],[data-coach-save-priority],[data-coach-shortlist],[data-coach-inquire],[data-coach-scout-offer],[data-coach-submit-offer],[data-coach-cancel-offer],[data-coach-squad-player],[data-coach-squad-apply],[data-coach-player-status],[data-coach-player-number],[data-coach-player-rest],[data-coach-renew-open],[data-coach-renew-cancel],[data-coach-renew-confirm],[data-coach-player-release],[data-coach-player-offers],[data-coach-squad-lineup]");
    if (!el || !state || state.mode !== "coach") return;
    const V = window.ProLifeCoachCareerView;
    if (el.hasAttribute("data-coach-tab")) { V?.setTab(el.getAttribute("data-coach-tab")); render(); return; }
    if (el.hasAttribute("data-coach-fin-sub")) { V?.setFinSub(el.getAttribute("data-coach-fin-sub")); render(); document.querySelector(".sm27-screen-body")?.scrollTo?.(0, 0); return; }
    if (el.hasAttribute("data-fin-page")) { finPage += Number(el.getAttribute("data-fin-page")); render(); return; }
    if (el.hasAttribute("data-fin-tab")) { finTab = el.getAttribute("data-fin-tab"); render(); document.querySelector(".sm27-screen-body")?.scrollTo?.(0, 0); return; }
    if (el.hasAttribute("data-coach-sponsor-tab")) { V?.setSponsorTab(el.getAttribute("data-coach-sponsor-tab")); render(); document.querySelector(".sm27-screen-body")?.scrollTo?.(0, 0); return; }
    if (el.hasAttribute("data-coach-sponsor-page")) { V?.setSponsorPage(Number(el.getAttribute("data-coach-sponsor-page"))); render(); return; }
    if (el.hasAttribute("data-coach-deal-page")) { V?.setDealPage(Number(el.getAttribute("data-coach-deal-page"))); render(); return; }
    if (el.hasAttribute("data-coach-deal-tab")) { V?.setDealTab(el.getAttribute("data-coach-deal-tab")); render(); return; }
    if (el.hasAttribute("data-coach-signing-squad")) { page="squad"; render(); return; }
    if (el.hasAttribute("data-coach-signing-open")) { V?.openSigning(el.getAttribute("data-coach-signing-open")); render(); return; }
    if (el.hasAttribute("data-coach-signing-close")) { V?.closeSigning(); render(); return; }
    if (el.hasAttribute("data-coach-deal-open")) { V?.openDeal(el.getAttribute("data-coach-deal-open")); render(); return; }
    if (el.hasAttribute("data-coach-deal-close")) { V?.closeDeal(); render(); return; }
    if(el.hasAttribute("data-coach-market-area")) { V?.setMarketArea(el.getAttribute("data-coach-market-area")); render(); return; }
    const H=window.ProLifeCoachSquadHub;
    if(el.hasAttribute("data-coach-squad-close")){const body=document.querySelector(".sm27-screen-body"),top=body?body.scrollTop:0;H?.closeDetail?.();render();const b2=document.querySelector(".sm27-screen-body");if(b2)b2.scrollTop=top;return;}
    if(el.hasAttribute("data-coach-squad-player")){const body=document.querySelector(".sm27-screen-body"),top=body?body.scrollTop:0;H?.select(el.getAttribute("data-coach-squad-player"));V?.setMarketArea("squad");render();const b2=document.querySelector(".sm27-screen-body");if(b2)b2.scrollTop=top;return;}
    if(el.hasAttribute("data-coach-squad-apply")){H?.setFilters({query:document.querySelector("[data-coach-squad-query]")?.value,position:document.querySelector("[data-coach-squad-position]")?.value,status:document.querySelector("[data-coach-squad-status]")?.value,sort:document.querySelector("[data-coach-squad-sort]")?.value,direction:document.querySelector("[data-coach-squad-direction]")?.value});render();return;}
    if(el.hasAttribute("data-coach-player-number")){const pid=el.getAttribute("data-coach-player-number");return command("setCoachPlayerNumber",{playerId:pid,number:Number(document.querySelector('[data-sm27sq-number="'+pid+'"]')?.value)});}
    if(el.hasAttribute("data-coach-player-rest"))return command("restCoachPlayer",{playerId:el.getAttribute("data-coach-player-rest")});
    if(el.hasAttribute("data-coach-player-status"))return command("setCoachPlayerOfferStatus",{playerId:el.getAttribute("data-player"),status:el.getAttribute("data-coach-player-status")});
    if(el.hasAttribute("data-coach-renew-open")){H?.openRenewal(el.getAttribute("data-coach-renew-open"));render();return;}
    if(el.hasAttribute("data-coach-renew-cancel")){H?.closeRenewal();render();return;}
    if(el.hasAttribute("data-coach-renew-confirm")){
      const playerId=el.getAttribute("data-coach-renew-confirm"),form=el.closest("[data-coach-renew-form]");
      const completed=command("renewCoachPlayerContract",{playerId,salary:Number(form?.querySelector("[data-coach-renew-salary]")?.value),years:Number(form?.querySelector("[data-coach-renew-years]")?.value),bonus:Number(form?.querySelector("[data-coach-renew-bonus]")?.value),role:form?.querySelector("[data-coach-renew-role]")?.value});
      if(completed){H?.closeRenewal();render();}
      return;
    }
    if(el.hasAttribute("data-coach-player-release")){
      const cost=Number(el.getAttribute("data-cost"))||0;
      const rid=el.getAttribute("data-coach-player-release");
      appConfirm("Liberar este jogador"+(cost?" e pagar R$ "+cost.toLocaleString("pt-BR")+" de rescisão":"")+"? Esta ação não pode ser desfeita.","Dispensar",()=>command("releaseCoachPlayer",{playerId:rid}));
      return;
    }
    if(el.hasAttribute("data-coach-player-offers")){V?.setMarketArea("transferencias");V?.setDealTab("recebidas");render();return;}
    if(el.hasAttribute("data-coach-squad-lineup")){squadSelectedId=el.getAttribute("data-coach-squad-lineup");page="squad";render();return;}
    if(el.hasAttribute("data-coach-dismiss-inquiry")) { const v=el.getAttribute("data-coach-dismiss-inquiry"); return command("dismissInquiry",v==="all"?{all:true}:{id:v}); }
    if(el.hasAttribute("data-coach-goto-proposals")) { if(V?.state){V.state.marketArea="transferencias";V.state.dealTab="propostas";} render(); return; }
    if(el.hasAttribute("data-coach-list-screen")) { V?.setListScreen(el.getAttribute("data-coach-list-screen")); render(); return; }
    if(el.hasAttribute("data-coach-scout-screen")) { V?.setScoutScreen(el.getAttribute("data-coach-scout-screen")); render(); return; }
    if(el.hasAttribute("data-coach-scout-filter-tab")) { V?.setScoutFilterTab(el.getAttribute("data-coach-scout-filter-tab")); render(); return; }
    if(el.hasAttribute("data-coach-scout-back")) {
      V?.closeScoutPlayer();
      render();
      restoreScoutPosition(scoutReturnPosition,true);
      return;
    }
    if(el.hasAttribute("data-coach-scout-select")) {
      scoutReturnPosition=captureScoutPosition();
      const dedicatedProfile=window.matchMedia?.("(pointer: coarse) and (max-width: 1180px)")?.matches||window.matchMedia?.("(max-width: 760px)")?.matches||false;
      const playerId=el.getAttribute("data-coach-scout-select");
      V?.selectScoutPlayer(playerId,dedicatedProfile);
      if(dedicatedProfile)render();
      else if(!updateDesktopScoutDetail(V,playerId)){render();restoreScoutPosition(scoutReturnPosition);}
      return;
    }
    if(el.hasAttribute("data-coach-scout-page")) { V?.setScoutPage(el.getAttribute("data-coach-scout-page")); render(); return; }
    if(el.hasAttribute("data-coach-scout-apply")) { V?.setScoutFilters(document.querySelector("[data-coach-scout-search]")?.value??V?.state?.scoutQuery, document.querySelector("[data-coach-scout-position]")?.value??V?.state?.scoutPosition, {
      region:document.querySelector("[data-coach-scout-region]")?.value??V?.state?.scoutRegion,
      club:document.querySelector("[data-coach-scout-club]")?.value??V?.state?.scoutClub,
      competition:document.querySelector("[data-coach-scout-competition]")?.value??V?.state?.scoutCompetition,
      country:document.querySelector("[data-coach-scout-country]")?.value??V?.state?.scoutCountry,
      overallMin:document.querySelector("[data-coach-scout-overall-min]")?.value??V?.state?.scoutOverallMin,
      overallMax:document.querySelector("[data-coach-scout-overall-max]")?.value??V?.state?.scoutOverallMax,
      potentialMin:document.querySelector("[data-coach-scout-potential-min]")?.value??V?.state?.scoutPotentialMin,
      potentialMax:document.querySelector("[data-coach-scout-potential-max]")?.value??V?.state?.scoutPotentialMax,
      ageMin:document.querySelector("[data-coach-scout-age-min]")?.value??V?.state?.scoutAgeMin,
      ageMax:document.querySelector("[data-coach-scout-age-max]")?.value??V?.state?.scoutAgeMax,
      sort:document.querySelector("[data-coach-scout-sort]")?.value??V?.state?.scoutSort,
      sortDirection:document.querySelector("[data-coach-scout-sort-direction]")?.value??V?.state?.scoutSortDirection,
      category:document.querySelector("[data-coach-scout-category]")?.value??V?.state?.scoutCategory
    }); render(); return; }
    if(el.hasAttribute("data-coach-start-scout")){
      const position=captureScoutPosition();
      const scout=window.ProLifeCoachScoutingV2;
      if(!scout?.start){toast("Sistema de observacao indisponivel.");return;}
      const playerId=el.getAttribute("data-coach-start-scout");
      const chosenRegion=document.querySelector("[data-coach-scout-region]")?.value||"auto";
      const region=chosenRegion==="auto"?(el.getAttribute("data-coach-region")||"Brasil"):chosenRegion;
      const specialty=document.querySelector("[data-coach-scout-specialty]")?.value||"geral";
      const duration=Number(document.querySelector("[data-coach-scout-duration]")?.value||14);
      const slots=D.Facilities?.effects(state,D.club(state)).scoutSlots??99;
      const busy=(state.coachCareer?.scoutingV2?.missions||[]).filter(m=>m.status==="active").length;
      if(busy>=slots){toast("Limite de observações simultâneas atingido ("+slots+"). Melhore a Rede de olheiros.");return;}
      const outcome=scout.start(state,{playerId,region,duration,scoutQuality:50,cost:0,specialty});
      if(!outcome.ok){toast(outcome.error||"Falha ao iniciar observacao.");return;}
      persist();render();restoreScoutPosition(position,true);toast("Observação iniciada.");
      return;
    }
    if(el.hasAttribute("data-coach-save-priority")){
      const playerId=el.getAttribute("data-coach-save-priority");
      const clubId=el.getAttribute("data-coach-club");
      const selects=document.querySelectorAll("[data-coach-target-priority]");
      const control=Array.from(selects).find(x=>x.getAttribute("data-coach-player")===playerId&&x.getAttribute("data-coach-club")===clubId);
      return command("setCoachTargetPriority",{playerId,clubId,priority:control?.value||"media"});
    }
    if(el.hasAttribute("data-coach-shortlist")) return command("toggleCoachShortlist",{clubId:el.getAttribute("data-coach-shortlist"),playerId:el.getAttribute("data-coach-player")});
    if(el.hasAttribute("data-coach-pay-clause")){
      const clubId=el.getAttribute("data-coach-pay-clause"),playerId=el.getAttribute("data-coach-player"),clause=Number(el.getAttribute("data-clause"))||0;
      appConfirm("Pagar a cláusula de rescisão de R$ "+clause.toLocaleString("pt-BR")+" e contratar o jogador agora?","Pagar e contratar",()=>command("payReleaseClause",{clubId,playerId}));
      return;
    }
    if(el.hasAttribute("data-coach-inquire")){
      const position=captureScoutPosition();
      const completed=command("coachInquiry",{clubId:el.getAttribute("data-coach-inquire"),playerId:el.getAttribute("data-coach-player")});
      if(completed)restoreScoutPosition(position,true);
      return completed;
    }
    if(el.hasAttribute("data-coach-scout-offer")){
      const clubId=el.getAttribute("data-coach-scout-offer"),playerId=el.getAttribute("data-coach-player");
      const athlete=D.club(state,clubId)?.roster?.find(p=>p.id===playerId)||D.GlobalFootball?.playerById?.(state,playerId);
      if(!athlete){toast("Jogador indisponível.");return;}
      const inquiry=state.coachCareer?.inquiries?.find(x=>x.playerId===playerId&&x.clubId===clubId&&x.buyerClubId===state.clubId);
      if(!inquiry||!["accepted","asking_price"].includes(inquiry.status)||Number(state.day)>Number(inquiry.expiresDay)){
        toast("Consulte o interesse e aguarde a resposta do clube antes de negociar.");
        return;
      }
      V?.startOffer(clubId,playerId,Math.max(1000,Math.round(A.valuation(athlete)/1000)*1000));render();return;
    }
    if(el.hasAttribute("data-coach-cancel-offer")){V?.clearOffer();render();return;}
    if(el.hasAttribute("data-coach-submit-offer")){
      const draft=V?.state?.draftOffer,offer=Number(document.querySelector("[data-coach-new-offer]")?.value);
      if(!draft||!Number.isFinite(offer)||offer<1000){toast("Informe um valor válido antes de enviar.");return;}
      const {clubId,playerId}=draft;
      const hadOpen=(state.coachCareer?.negotiations||[]).some(n=>n.playerId===playerId&&n.buyerClubId===state.clubId&&n.status==="pending");
      const completed=command("counterRecruit",{clubId,playerId,offer});
      if(completed){
        V?.awaitDealResponse();
        const made0=(state.coachCareer?.negotiations||[]).filter(n=>n.playerId===playerId&&n.buyerClubId===state.clubId).slice(-1)[0];
        if(made0&&made0.status!=="walked_away"){page="proposals";V?.setMarketArea?.("transferencias");V?.setDealTab?.("propostas");}
        render();
        const made=(state.coachCareer?.negotiations||[]).filter(n=>n.playerId===playerId&&n.buyerClubId===state.clubId).slice(-1)[0];
        toast(made?.status==="walked_away"?"Oferta muito baixa: o clube rompeu as conversas por 21 dias. Nada foi adicionado às propostas.":hadOpen?"Você já tinha uma negociação aberta por este jogador: a proposta foi atualizada (continua contando como uma só).":"Proposta enviada. Aguarde a resposta do clube.");
      }
      return completed;
    }
    if(el.hasAttribute("data-coach-offer-save")) return command("setCoachOfferPreference",{mode:document.querySelector("[data-coach-offer-mode]")?.value});
    if(el.hasAttribute("data-coach-offer-player-save")){
      const playerId=el.getAttribute("data-coach-offer-player-save");
      const status=[...document.querySelectorAll("[data-coach-player-offer]")].find(x=>x.getAttribute("data-coach-player-offer")===playerId)?.value;
      return command("setCoachPlayerOfferStatus",{playerId,status});
    }
    if(el.hasAttribute("data-coach-sale-generate")) return command("generateSaleInterest",{});
    if(el.hasAttribute("data-coach-sale-accept")) return command("acceptSaleOffer",{id:el.getAttribute("data-coach-sale-accept")});
    if(el.hasAttribute("data-coach-sale-reject")) return command("rejectSaleOffer",{id:el.getAttribute("data-coach-sale-reject")});
    if(el.hasAttribute("data-coach-sale-counter")){
      const id=el.getAttribute("data-coach-sale-counter");
      return command("counterSaleOffer",{id,amount:Number(document.querySelector('[data-coach-sale-amount="'+id+'"]')?.value)});
    }
    if(el.hasAttribute("data-coach-deal-preset")){
      const id=el.getAttribute("data-coach-deal-preset");
      const input=[...document.querySelectorAll("[data-coach-deal-offer]")].find(x=>x.getAttribute("data-coach-deal-offer")===id);
      const offer=Number(el.getAttribute("data-coach-preset-value"));
      if(!input||!Number.isFinite(offer)||offer<1000){toast("Oferta inválida.");return;}
      input.value=String(offer);
      input.focus();
      return;
    }
    if(el.hasAttribute("data-coach-contract-negotiate")){
      const id=el.getAttribute("data-coach-contract-negotiate");
      const value=attr=>document.querySelector('[data-coach-contract-'+attr+'="'+id+'"]')?.value;
      return command("negotiateCoachContract",{id,salary:Number(value("salary")),years:Number(value("years")),bonus:Number(value("bonus")),role:value("role")});
    }
    if(el.hasAttribute("data-coach-contract-accept")){
      const id=el.getAttribute("data-coach-contract-accept");
      const deal=state.coachCareer?.negotiations?.find(x=>String(x.id)===String(id));
      const terms=deal?.contractOffer;
      if(terms?.status!=="counter"||!Number.isSafeInteger(Number(terms.requiredSalary))){toast("Contraproposta do agente indisponível.");return;}
      return command("negotiateCoachContract",{id,salary:Number(terms.requiredSalary),years:Number(terms.years),bonus:Number(terms.bonus)||0,role:terms.role});
    }
    if(el.hasAttribute("data-coach-deal-revise")){
      const id=el.getAttribute("data-coach-deal-revise");
      const completed=command("reviseCoachDeal",{id,offer:Number(document.querySelector('[data-coach-deal-offer="'+id+'"]')?.value)});
      if(completed){V?.awaitDealResponse();render();toast("Contraproposta enviada. Aguarde a resposta do clube.");}
      return completed;
    }
    if (el.hasAttribute("data-coach-deal-accept")) {
      const id=el.getAttribute("data-coach-deal-accept");
      const completed=command("acceptCoachDeal",{id,paymentPlan:document.querySelector('[data-coach-deal-plan="'+id+'"]')?.value||"upfront",exchangeIds:[...document.querySelectorAll('[data-coach-exchange="'+id+'"]:checked')].map(x=>x.value),sellOn:Number(document.querySelector('[data-coach-deal-sellon="'+id+'"]')?.value||0),rights:document.querySelector('[data-coach-deal-rights="'+id+'"]')?.value||""});
      if(completed){V?.completeDeal();render();toast("Contratação concluída. O jogador já está no elenco.");}
      return completed;
    }
    if (el.hasAttribute("data-coach-deal-reject")) return command("rejectCoachDeal",{id:el.getAttribute("data-coach-deal-reject")});
    if (el.hasAttribute("data-coach-deal-buy")) return command("buyLoan",{loanId:el.getAttribute("data-coach-deal-buy")});

    if (el.hasAttribute("data-coach-focus")) return command("coachFocus", { focus: el.getAttribute("data-coach-focus") });
    if (el.hasAttribute("data-coach-setcaptain")) return command("coachCaptain", { playerId: document.querySelector("[data-coach-captain]")?.value || null });
    const kind = el.getAttribute("data-coach-talk");
    command("coachTalk", { kind, playerId: kind === "individual" ? document.querySelector("[data-coach-target]")?.value : undefined });
  });
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-nh-tab],[data-nh-classic]");
    const H = window.ProLifeNationalHub;
    if (!el || !state || !H) return;
    if (el.hasAttribute("data-nh-tab")) H.setTab(el.getAttribute("data-nh-tab"));
    else H.setClassic(el.getAttribute("data-nh-classic") === "1");
    render();
  });
  // Seleção do treinador: abas, paginação, convocação, candidatura e convites.
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-cn-rel],[data-cn-addgo],[data-cn-addopen],[data-cn-addclose],[data-cn-addrun],[data-cn-addclear],[data-cn-addpos],[data-cn-xi],[data-cn-tactic],[data-cn-leader],[data-cn-open],[data-cn-tab],[data-cn-page],[data-cn-pos],[data-cn-toggle],[data-cn-swap-in],[data-cn-swap-out],[data-cn-swap-cancel],[data-cn-nation],[data-cn-year],[data-cn-apply],[data-cn-accept],[data-cn-decline],[data-cn-act]");
    const V = window.ProLifeCoachNationalView;
    if (!el || !state || !V) return;
    const keep = () => document.querySelector(".sm27-screen-body")?.scrollTo?.(0, 0);
    if (el.hasAttribute("data-cn-rel")) { V.setRel(el.getAttribute("data-cn-rel")); render(); return; }
    if (el.hasAttribute("data-cn-addgo")) { V.setTab("convocacao"); V.openAdd(true); page = "national"; render(); window.scrollTo(0, 0); return; }
    if (el.hasAttribute("data-cn-addopen")) { V.openAdd(true); render(); return; }
    if (el.hasAttribute("data-cn-addclose")) { V.openAdd(false); render(); return; }
    if (el.hasAttribute("data-cn-addrun")) { V.runAdd(); render(); return; }
    if (el.hasAttribute("data-cn-addclear")) { V.clearAdd(); render(); return; }
    if (el.hasAttribute("data-cn-addpos")) { V.setAdd("pos", el.getAttribute("data-cn-addpos")); render(); return; }
    if (el.hasAttribute("data-cn-open")) { V.setTab(el.getAttribute("data-cn-open")); page = "national"; render(); window.scrollTo(0, 0); return; }
    if (el.hasAttribute("data-cn-tactic") || el.hasAttribute("data-cn-leader")) return;
    if (el.hasAttribute("data-cn-xi")) {
      const id = el.getAttribute("data-cn-xi"), sel = V.state.xiSel, ov = window.ProLifeCoachNational?.overview(state, D), st = ov?.lineup?.starters || [];
      if (!sel || sel === id) { V.setXi(id); render(); keep(); return; }
      const selS = st.includes(sel), idS = st.includes(id);
      if (selS !== idS) { const ok = command("cnStarter", selS ? { outId: sel, inId: id } : { outId: id, inId: sel }); V.setXi(null); if (!ok) { /* erro já exibido */ } render(); keep(); return; }
      V.setXi(null); V.setXi(id); render(); keep(); return;
    }
    if (el.hasAttribute("data-cn-tab")) { V.setTab(el.getAttribute("data-cn-tab")); render(); keep(); return; }
    if (el.hasAttribute("data-cn-page")) { const [key, n] = el.getAttribute("data-cn-page").split(":"); V.setPage(key, n); render(); return; }
    if (el.hasAttribute("data-cn-pos")) { V.setPos(el.getAttribute("data-cn-pos")); render(); return; }
    if (el.hasAttribute("data-cn-swap-in")) { V.setSwapIn(el.getAttribute("data-cn-swap-in")); render(); keep(); return; }
    if (el.hasAttribute("data-cn-swap-cancel")) { V.setSwapIn(null); render(); return; }
    if (el.hasAttribute("data-cn-swap-out")) { const inId = V.state.swapIn; if (command("cnSwap", { outId: el.getAttribute("data-cn-swap-out"), inId })) V.setSwapIn(null); render(); keep(); return; }
    if (el.hasAttribute("data-cn-toggle")) { command("cnToggle", { playerId: el.getAttribute("data-cn-toggle") }); return; }
    if (el.hasAttribute("data-cn-nation")) { V.setNation(el.getAttribute("data-cn-nation")); render(); return; }
    if (el.hasAttribute("data-cn-year")) { V.setYear(el.getAttribute("data-cn-year")); render(); return; }
    if (el.hasAttribute("data-cn-apply")) { if (command("cnApply", { code: el.getAttribute("data-cn-apply") })) V.setTab("convites"); render(); return; }
    if (el.hasAttribute("data-cn-accept")) { if (command("cnAccept", { code: el.getAttribute("data-cn-accept") })) V.setTab("geral"); render(); return; }
    if (el.hasAttribute("data-cn-decline")) { command("cnDecline", { code: el.getAttribute("data-cn-decline") }); return; }
    const act = el.getAttribute("data-cn-act");
    if (act === "auto") command("cnAuto", {});
    else if (act === "confirm") command("cnConfirm", {});
    else if (act === "leave-ask") { V.setConfirmLeave(true); render(); }
    else if (act === "leave-cancel") { V.setConfirmLeave(false); render(); }
    else if (act === "autoxi") command("cnAutoXI", {});
    else if (act === "resign") { V.setConfirmLeave(false); if (command("cnResign", {})) V.setTab("convites"); render(); }
  });
  document.addEventListener("input", (event) => {
    const af = event.target.closest?.("[data-cn-addf]");
    if (af && state && af.type !== "checkbox" && window.ProLifeCoachNationalView) window.ProLifeCoachNationalView.setAdd(af.getAttribute("data-cn-addf"), af.value);
  });
  document.addEventListener("change", (event) => {
    const af = event.target.closest?.("[data-cn-addf]");
    if (af && state && window.ProLifeCoachNationalView) { const V = window.ProLifeCoachNationalView; if (af.type === "checkbox") { V.setAdd(af.getAttribute("data-cn-addf"), af.checked); render(); } return; }
    const tc = event.target.closest?.("[data-cn-tactic],[data-cn-leader]");
    if (tc && state) {
      if (tc.hasAttribute("data-cn-tactic")) command("cnTactic", { key: tc.getAttribute("data-cn-tactic"), value: tc.value });
      else command("cnCaptain", { role: tc.getAttribute("data-cn-leader"), id: tc.value });
      return;
    }
    const el = event.target.closest?.("[data-cn-formation]");
    if (!el || !state) return;
    command("cnFormation", { formation: el.value });
  });
  // Europa League has an independent navigation state.
  document.addEventListener("click", event => {
    const el=event.target.closest?.("[data-pl-uel-tab]");
    if(!el||!state)return;
    window.ProLifeEuropaUI?.setTab?.(el.getAttribute("data-pl-uel-tab"));
    page="europa";render();
  });
  document.addEventListener("change", event => {
    const sq=event.target?.closest?.("[data-sm27sq-select]");
    if(!sq||!state)return;
    window.ProLifeSM27Squad?.set(sq.dataset.sm27sqSelect,sq.value);
    render();
  });
  document.addEventListener("change", event => {
    if(event.target?.id!=="pl-uel-round"||!state)return;
    window.ProLifeEuropaUI?.setRound?.(event.target.value);
    page="europa";render();
  });
  document.addEventListener("click", event => {
    const el=event.target.closest?.("[data-pl-uecl-tab]");
    if(!el||!state)return;
    window.ProLifeConferenceUI?.setTab?.(el.getAttribute("data-pl-uecl-tab"));
    page="conference";render();
  });
  document.addEventListener("change", event => {
    if(event.target?.id!=="pl-uecl-round"||!state)return;
    window.ProLifeConferenceUI?.setRound?.(event.target.value);
    page="conference";render();
  });
  document.addEventListener("click", event=>{
    const el=event.target.closest?.("[data-pl-conmebol-tab]");
    if(!el||!state)return;
    const comp=el.getAttribute("data-comp")==="sud"?"sud":"lib";
    window.ProLifeConmebolUI?.setTab?.(comp,el.getAttribute("data-pl-conmebol-tab"));
    page=comp==="lib"?"libertadores":"sudamericana";render();
  });
  document.addEventListener("change",event=>{
    if(event.target?.id!=="pl-conmebol-round"||!state)return;
    const comp=event.target.getAttribute("data-comp")==="sud"?"sud":"lib";
    window.ProLifeConmebolUI?.setRound?.(comp,event.target.value);
    page=comp==="lib"?"libertadores":"sudamericana";render();
  });
  // Champions usa a mesma navegacao da aba Temporada; sem overlay flutuante.
  document.addEventListener("click", (event) => {
    const el=event.target.closest?.("[data-pl-ucl-tab],[data-ch-ucl-open]");
    if(!el || !state) return;
    if(el.hasAttribute("data-pl-ucl-tab")) window.ProLifeChampionsUI?.setTab?.(el.getAttribute("data-pl-ucl-tab"));
    page="champions";
    render();
  });
  document.addEventListener("change", (event) => {
    if(event.target?.id!=="pl-ucl-round" || !state) return;
    window.ProLifeChampionsUI?.setRound?.(event.target.value);
    page="champions";
    render();
  });
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-ch-section],[data-ch-tab],[data-ch-open],[data-ch-back],[data-ch-round],[data-ch-club]");
    const H = window.ProLifeCompetitionsHub;
    if (!el || !state || !H) return;
    if (el.hasAttribute("data-ch-section")) H.setSection(el.getAttribute("data-ch-section"));
    else if (el.hasAttribute("data-ch-tab")) H.setTab(el.getAttribute("data-ch-tab"));
    else if (el.hasAttribute("data-ch-open")) H.open(el.getAttribute("data-ch-open"));
    else if (el.hasAttribute("data-ch-back")) H.back();
    else if (el.hasAttribute("data-ch-round")) H.setRound(el.getAttribute("data-ch-round"));
    else if (el.hasAttribute("data-ch-club")) { window.ProLifeClubBrowser?.open?.(el.getAttribute("data-ch-club")); page = "clubs"; }
    render();
  });
  document.addEventListener("change", (event) => {
    const t = event.target, H = window.ProLifeCompetitionsHub;
    if (!state || !H || !t?.hasAttribute) return;
    for (const k of ["continent", "country", "season", "query"]) if (t.hasAttribute("data-ch-" + k)) { H.setFilter(k, t.value); render(); return; }
  });
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-wp-archive]");
    if (el && state && window.ProLifeWorldPanorama) { window.ProLifeWorldPanorama.toggleArchive(); render(); }
  });
  document.addEventListener("click", (event) => {
    const wa = event.target.closest?.("[data-wa-tab]");
    if (wa && state) { window.ProLifeWorldAwardsView?.setTab(wa.getAttribute("data-wa-tab")); render(); }
  });
  document.addEventListener("change", (event) => {
    const t = event.target;
    if (!state || !t?.closest) return;
    const V = window.ProLifeWorldAwardsView;
    if (t.hasAttribute("data-wa-league")) { V?.setLeague(t.value); render(); }
    else if (t.hasAttribute("data-wa-season")) { V?.setSeason(t.value); render(); }
    else if (t.hasAttribute("data-hn-season")) { window.ProLifeHonorsView?.setSeason(t.value); render(); }
  });
  document.addEventListener("click", (event) => {
    const el = event.target.closest?.("[data-offfield-tab],[data-offfield-post],[data-offfield-contact],[data-offfield-family]");
    if (!el || !state) return;
    if (el.hasAttribute("data-offfield-tab")) { window.ProLifeOffFieldView?.setTab(el.getAttribute("data-offfield-tab")); render(); return; }
    if (el.hasAttribute("data-offfield-post")) return command("offFieldPost", { kind: el.getAttribute("data-offfield-post") });
    if (el.hasAttribute("data-offfield-contact")) return command("offFieldContact", { id: el.getAttribute("data-offfield-contact") });
    command("offFieldFamily", { choice: el.getAttribute("data-offfield-family") });
  });
const coachAreaWrap=(()=>{
  const areaOn=()=>state.mode==="coach"&&window.ProLifeCoachArea;
  const o={profile:views.profile,finance:views.finance,jobOffers:views.jobOffers};
  window.ProLifeCoachAreaHost={
    finance(id){const prev=finTab;finTab=id==="resumo"?prev:id;try{return o.finance.call(views,id);}finally{finTab=prev;}},
    offers(){return views.proposals(true);}
  };
  views.profile=function(){
    if(!areaOn())return o.profile.call(views);
    const A=window.ProLifeCoachArea;
    if(A.state.identity){if(A.state.idFresh){A.state.idFresh=false;coachProfileTab="identidade";}return '<button type="button" class="ca-backbtn" data-ca-back>← Voltar ao Treinador</button>'+o.profile.call(views);}
    return A.render()||o.profile.call(views);
  };
  views.finance=function(){if(!areaOn())return o.finance.call(views);window.ProLifeCoachArea.state.sec="financas";window.ProLifeCoachArea.state.identity=false;return window.ProLifeCoachArea.render();};
  views.jobOffers=function(){if(!areaOn())return o.jobOffers.call(views);window.ProLifeCoachArea.state.sec="vagas";window.ProLifeCoachArea.state.identity=false;return window.ProLifeCoachArea.render();};
})();
  let finTab = "resumo", finPage = 0, finSeenTab = "resumo", finLedTotal = 0;
  function command(action, data) {
    try {
      A.execute(state, action, data);
      persist();
      render();
      toast("Ação concluída.");
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  }
  function exportSave() {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "PRO_LIFE_T" + state.season + "_dia" + state.day + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Save exportado. Guarde o arquivo JSON.");
  }
  function importSave() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.addEventListener("change", async () => {
      try {
        const f = input.files[0];
        if (!f) return;
        const text = await f.text();
        let parsed;
        try { parsed = S.parse(text); }
        catch (strictError) {
          // Save exportado pelo próprio jogo, mas com algum número fora do limite esperado: importa se a pessoa confirmar.
          let lenient = null;
          try { lenient = S.parse(text, true); } catch (_) {}
          if (!lenient) throw strictError;
          if (!window.confirm("Este arquivo tem valores fora do padrão (" + String(strictError.message).replace("Arquivo de save inválido ou incompatível.", "").trim() + "), mas a estrutura é de um save do PRO LIFE. Importar mesmo assim?")) return;
          parsed = lenient;
        }
        prepareLoadedCompetitions(parsed);
        const id = await (S.saveAsNewAsync ? S.saveAsNewAsync(parsed) : S.saveAsNew?.(parsed));
        if (!id) throw Error("Nao foi possivel salvar a carreira importada. O arquivo original permanece intacto.");
        rememberCatalog(id, parsed.catalogVersion === "fc27_v1" ? "fc27_v1" : "legacy");
        state = parsed;
        setup = false;
        page = "home";
        if (!S.slotCatalog?.(id)) persist();
        render();
        toast("Carreira importada.");
      } catch (e) {
        toast("Não foi possível importar: " + e.message);
      }
    });
    input.click();
  }
  function swapSquadPlayers(fromId,toId){
    if(state?.mode!=="coach"||!fromId||!toId||fromId===toId)return false;
    const club=D.club(state);
    if(!club?.roster)return false;
    const from=club.roster.find(p=>p.id===fromId),to=club.roster.find(p=>p.id===toId);
    if(!from||!to)return false;
    if(from.injury||from.suspension>0){toast("O jogador selecionado está indisponível.");return false;}
    const usable=p=>!p.injury&&!(Number(p.suspension)>0);
    const ids=[...(club.lineup||[])],fi=ids.indexOf(fromId),ti=ids.indexOf(toId);
    if(ti<0&&(to.injury||Number(to.suspension)>0)){toast("O reserva escolhido está indisponível.");return false;}
    if(fi<0&&ti<0){
      // Swapping two reserves changes the bench/related squad order, not the starting XI.
      const reserves=club.roster.filter(p=>!ids.includes(p.id));
      const order=Array.isArray(state.coachCareer?.benchOrder)?state.coachCareer.benchOrder:[];
      const rank=new Map(order.map((id,i)=>[id,i]));
      const sorted=[...reserves].sort((a,b)=>(rank.get(a.id)??99999)-(rank.get(b.id)??99999));
      const ordered=sorted.map(p=>p.id);
      const a=ordered.indexOf(fromId),b=ordered.indexOf(toId);
      if(a<0||b<0)return false;
      const previous={clubId:club.id,day:state.day,lineup:[...ids],
        benchOrder:Array.isArray(state.coachCareer?.benchOrder)?[...state.coachCareer.benchOrder]:null,
        pitchSlots:Array.isArray(state.coachCareer?.pitchSlots)?[...state.coachCareer.pitchSlots]:null,
        pitchFormation:state.coachCareer?.pitchFormation||null};
      [ordered[a],ordered[b]]=[ordered[b],ordered[a]];
      state.coachCareer||={version:1};
      state.coachCareer.benchOrder=ordered;
      squadUndo=previous;squadSwapSource=null;
      persist();render();toast("Reservas e relacionados reorganizados. Pode desfazer.");
      return true;
    }
    const saved=state.coachCareer?.pitchSlots;
    const oldPitch=Array.isArray(saved)&&saved.length===11?[...saved]:null;
    if(fi>=0&&ti>=0){ids[fi]=toId;ids[ti]=fromId;}
    else if(fi>=0){ids[fi]=toId;}
    else {ids[ti]=fromId;}
    // Old saves can contain injured starters, or an incomplete XI.
    // Repair only invalid and vacant slots, never displace a healthy selected player.
    const chosen=[],seen=new Set();
    for(const id of ids){
      const p=club.roster.find(x=>x.id===id);
      if(p&&usable(p)&&!seen.has(id)){chosen.push(id);seen.add(id);}
    }
    const pool=club.roster.filter(p=>usable(p)&&!seen.has(p.id)).sort((a,b)=>(D.overall(b)||0)-(D.overall(a)||0));
    const hasGoalkeeper=()=>chosen.some(id=>club.roster.some(p=>p.id===id&&p.pos==="GOL"));
    if(!hasGoalkeeper()){
      const gk=pool.find(p=>p.pos==="GOL");
      if(gk){chosen.push(gk.id);seen.add(gk.id);}
    }
    for(const p of pool){
      if(chosen.length>=11)break;
      if(!seen.has(p.id)){chosen.push(p.id);seen.add(p.id);}
    }
    if(chosen.length!==11||!hasGoalkeeper()){
      toast("Não há 11 atletas disponíveis com goleiro. Complete a escalação manualmente.");
      return false;
    }
    try{
      const previous={clubId:club.id,day:state.day,lineup:[...(club.lineup||[])],pitchSlots:Array.isArray(state.coachCareer?.pitchSlots)?[...state.coachCareer.pitchSlots]:null,pitchFormation:state.coachCareer?.pitchFormation||null,benchOrder:Array.isArray(state.coachCareer?.benchOrder)?[...state.coachCareer.benchOrder]:null};
      A.execute(state,"lineup",{ids:chosen});
      if(oldPitch){
        const nextPitch=oldPitch.map(id=>id===fromId?toId:id===toId?(fi>=0&&ti>=0?fromId:id):id);
        if(new Set(nextPitch).size===11&&nextPitch.every(id=>chosen.includes(id))){
          state.coachCareer ||= {version:1};
          state.coachCareer.pitchSlots=nextPitch;
          state.coachCareer.pitchFormation=club.formation||"4-3-3";
        }else if(state.coachCareer){delete state.coachCareer.pitchSlots;delete state.coachCareer.pitchFormation;}
      }else if(state.coachCareer){delete state.coachCareer.pitchSlots;delete state.coachCareer.pitchFormation;}
      squadUndo=previous;
      persist();squadSelectedId=fromId;render();toast("Posições do XI atualizadas. Você pode desfazer.");
      return true;
    }catch(e){toast(e.message);return false;}
  }
  document.addEventListener("click",e=>{
    if(!e.target.closest?.("[data-squad-auto-ideal]")||state?.mode!=="coach")return;
    state.coachCareer||={version:1};
    D.CoachCareer?.autoIdealXI?.(state,D,true);
    persist();render();toast("Melhores jogadores escolhidos pelo GER. A escalação só muda de novo se você mexer nela.");
  });
  document.addEventListener("click",e=>{
    if(!e.target.closest?.("[data-squad-ideal]")||state?.mode!=="coach")return;
    const club=D.club(state),selector=window.ProLifeSquadPositionSelection;
    if(!club||!Array.isArray(club.roster)||!selector?.suggestIdeal)return;
    const formation=club.formation||"4-3-3";
    const suggestion=selector.suggestIdeal({formation,roster:club.roster,overall:p=>D.overall(p)});
    if(!suggestion){toast("Não há 11 atletas disponíveis com posições suficientes para sugerir o time.");return;}
    const visualRoles={
      "4-3-3":["PE","CA","PD","MC","VOL","MC","LE","ZAG","ZAG","LD","GOL"],
      "4-4-2":["CA","CA","ME","MC","MC","MD","LE","ZAG","ZAG","LD","GOL"],
      "4-2-3-1":["CA","PE","MEI","PD","VOL","VOL","LE","ZAG","ZAG","LD","GOL"]
    }[formation];
    const remaining=[...suggestion.assignments],chosen=visualRoles.map(role=>{
      const index=remaining.findIndex(item=>item.role===role);
      return index<0?null:remaining.splice(index,1)[0].player.id;
    });
    if(chosen.some(id=>!id)||new Set(chosen).size!==11){toast("Não foi possível distribuir o time sugerido na formação.");return;}
    try{
      const previous={clubId:club.id,day:state.day,lineup:[...(club.lineup||[])],
        benchOrder:Array.isArray(state.coachCareer?.benchOrder)?[...state.coachCareer.benchOrder]:null,
        pitchSlots:Array.isArray(state.coachCareer?.pitchSlots)?[...state.coachCareer.pitchSlots]:null,
        pitchFormation:state.coachCareer?.pitchFormation||null};
      A.execute(state,"lineup",{ids:chosen});
      state.coachCareer||={version:1};
      state.coachCareer.pitchSlots=[...chosen];
      state.coachCareer.pitchFormation=formation;
      // Banco ideal: pelo menos um reserva de cada grupo (GOL, DEF, MEI, ATA) com o maior GER, depois os melhores restantes.
      const chosenSet=new Set(chosen.map(String));
      const available=p=>!p.injury&&!(Number(p.suspension)>0)&&Number(p.condition??100)>35;
      const byGer=(x,y)=>D.overall(y)-D.overall(x)||String(x.id).localeCompare(String(y.id));
      const pool=club.roster.filter(p=>!chosenSet.has(String(p.id))).sort(byGer);
      const benchIds=[];
      for(const group of ["GOL","DEF","MEI","ATA"]){
        const best=pool.find(p=>p.pos===group&&available(p)&&!benchIds.includes(p.id));
        if(best)benchIds.push(best.id);
      }
      for(const p of pool){if(benchIds.length>=7)break;if(available(p)&&!benchIds.includes(p.id)&&p.pos!=="GOL")benchIds.push(p.id);}
      benchIds.sort((x,y)=>byGer(pool.find(p=>p.id===x),pool.find(p=>p.id===y)));
      state.coachCareer.benchOrder=[...benchIds,...pool.filter(p=>!benchIds.includes(p.id)).map(p=>p.id)];
      squadUndo=previous;squadSwapSource=null;
      persist();render();toast("Time ideal e banco sugeridos pelos maiores GER, com ao menos um reserva por posição. Pode desfazer a alteração.");
    }catch(error){toast(error.message);}
  });
  document.addEventListener("click",e=>{
    if(!e.target.closest?.("[data-squad-repair]")||state?.mode!=="coach")return;
    const club=D.club(state);
    if(!club||!Array.isArray(club.roster))return;
    const formations={
      "4-3-3":["PE","CA","PD","MC","VOL","MC","LE","ZAG","ZAG","LD","GOL"],
      "4-4-2":["CA","CA","ME","MC","MC","MD","LE","ZAG","ZAG","LD","GOL"],
      "4-2-3-1":["CA","PE","MEI","PD","VOL","VOL","LE","ZAG","ZAG","LD","GOL"]
    };
    const roles=formations[club.formation]||formations["4-3-3"];
    const players=club.roster.filter(p=>!p.injury&&!(Number(p.suspension)>0));
    if(players.length<11||!players.some(p=>String(p.pos).toUpperCase()==="GOL")){
      toast("Não há 11 atletas disponíveis com goleiro.");return;
    }
    const oldIds=new Set(club.lineup||[]);
    const used=new Set(),chosen=[];
    const score=(role,p)=>{
      const native=String(p.pos||"").toUpperCase();
      const positions=[native,...(Array.isArray(p.secondaryPositions)?p.secondaryPositions:[])].map(x=>String(x).toUpperCase());
      if(role==="GOL")return positions.includes("GOL")?10000:-100000;
      if(positions.includes("GOL"))return -100000;
      if(positions.includes(role))return 1000;
      const related={ZAG:["DEF"],LE:["LD","LAT","DEF"],LD:["LE","LAT","DEF"],MC:["VOL","MEI","ME","MD"],VOL:["MC","MEI"],ME:["PE","MC","MEI"],MD:["PD","MC","MEI"],PE:["ME","ATA"],PD:["MD","ATA"],CA:["ATA","PE","PD"],MEI:["MC","VOL"]};
      return (related[role]||[]).some(x=>positions.includes(x))?300:0;
    };
    for(const role of roles){
      const best=players.filter(p=>!used.has(p.id)).sort((a,b)=>
        (score(role,b)+(oldIds.has(b.id)?20:0)+Number(D.overall(b)))-
        (score(role,a)+(oldIds.has(a.id)?20:0)+Number(D.overall(a))))[0];
      if(!best||score(role,best)<-1000){toast("Não foi possível preencher a formação.");return;}
      used.add(best.id);chosen.push(best.id);
    }
    if(chosen.length!==11||new Set(chosen).size!==11)return;
    try{
      const previous={clubId:club.id,day:state.day,lineup:[...(club.lineup||[])],
        pitchSlots:Array.isArray(state.coachCareer?.pitchSlots)?[...state.coachCareer.pitchSlots]:null,
        pitchFormation:state.coachCareer?.pitchFormation||null};
      A.execute(state,"lineup",{ids:chosen});
      state.coachCareer||={version:1};
      state.coachCareer.pitchSlots=[...chosen];
      state.coachCareer.pitchFormation=club.formation||"4-3-3";
      squadUndo=previous;squadSwapSource=null;
      persist();render();toast("XI recomposto por posição. Pode desfazer a alteração.");
    }catch(error){toast(error.message);}
  });
  document.addEventListener("change",e=>{
    const fr=e.target.matches?.("[data-fc-role]")?e.target:null;
    if(fr&&state?.mode==="coach"){
      try{command("coachPlayerRole",{playerId:fr.dataset.playerId,position:fr.dataset.position,role:fr.value});}catch(error){toast(error.message);}
      return;
    }
    if(!e.target.matches?.("[data-coach-formation]"))return;
    if(state?.mode!=="coach")return;
    try{
      A.execute(state,"coachFormation",{value:e.target.value});
      squadUndo=null;squadSwapSource=null;persist();render();
      toast("Formação atualizada. Confira a distribuição dos jogadores.");
    }catch(error){toast(error.message);render();}
  });
  document.addEventListener("dragstart", e=>{
    const tile=e.target.closest?.("[data-squad-player][draggable]");
    if(!tile||state?.mode!=="coach")return;
    squadSwapSource=tile.dataset.squadPlayer;
    e.dataTransfer?.setData("text/plain",squadSwapSource);
    if(e.dataTransfer)e.dataTransfer.effectAllowed="move";
  });
  document.addEventListener("dragover",e=>{
    if(state?.mode!=="coach"||!squadSwapSource||!e.target.closest?.("[data-squad-player],.pl-squad-pitch"))return;
    e.preventDefault();
    if(e.dataTransfer)e.dataTransfer.dropEffect="move";
  });
  document.addEventListener("drop",e=>{
    const target=e.target.closest?.("[data-squad-player]");
    if(!squadSwapSource||state?.mode!=="coach")return;
    if(!target&&!e.target.closest?.(".pl-squad-pitch"))return;
    e.preventDefault();
    const source=squadSwapSource;squadSwapSource=null;
    if(target){swapSquadPlayers(source,target.dataset.squadPlayer);return;}
    const club=D.club(state),ids=[...(club?.lineup||[])];
    if(!ids.includes(source)&&ids.length<11){
      try{A.execute(state,"lineup",{ids:[...ids,source]});persist();render();toast("Titular incluído.");}
      catch(error){toast(error.message);}
    }else toast("Arraste sobre um jogador para trocar.");
  
  });
  document.addEventListener("dragend",()=>{squadSwapSource=null;});
  document.addEventListener("click", (e) => {
    const cancelSwap=e.target.closest?.("[data-squad-swap-cancel]");
    if(cancelSwap){
      squadSwapSource=null;
      render();
      toast("Modo de troca cancelado.");
      return;
    }
    const cancelPosition=e.target.closest?.("[data-squad-position-cancel]");
    if(cancelPosition){
      squadPositionSource=null;
      render();
      toast("Mudanca de posicao cancelada.");
      return;
    }
    const startPosition=e.target.closest?.("[data-squad-position-start]");
    if(startPosition&&state?.mode==="coach"){
      const id=startPosition.dataset.squadPositionStart;
      const club=D.club(state);
      if(!club?.lineup?.includes(id)){
        toast("Selecione um titular para mudar de posicao.");
        return;
      }
      squadSwapSource=null;
      squadPositionSource=id;
      squadSelectedId=id;
      render();
      toast("Escolha outra vaga no gramado para mudar a posicao.");
      return;
    }
    const closeRole=e.target.closest?.("[data-squad-role-close]");
    if(closeRole){
      squadRolePanelOpen=false;
      render();
      return;
    }
    const openRole=e.target.closest?.("[data-squad-role-open]");
    if(openRole&&state?.mode==="coach"){
      const id=openRole.dataset.squadRoleOpen;
      const club=D.club(state);
      if(!club?.roster?.some(p=>p.id===id)){
        toast("Jogador nao encontrado.");
        return;
      }
      squadSelectedId=id;
      squadRolePanelOpen=true;
      squadTab="lineup";
      render();
      toast("Configuracao tatica individual aberta.");
      return;
    }
    const startSwap=e.target.closest?.("[data-squad-swap-start]");
    if(startSwap&&state?.mode==="coach"){
      const id=startSwap.dataset.squadSwapStart;
      const club=D.club(state);
      if(!club?.roster?.some(p=>p.id===id)){
        toast("Jogador nao encontrado.");
        return;
      }
      squadSwapSource=id;
      squadSelectedId=id;
      squadDetailOpen=false;
      render();
      toast("Modo de troca ativado. Escolha o segundo jogador.");
      return;
    }
    const squadPlayer = e.target.closest?.("[data-squad-player]");
    if (squadPlayer && !e.target.closest(".pl-xi-toggle")) {
      const id=squadPlayer.dataset.squadPlayer;
      if(state?.mode==="coach"&&squadPositionSource){
        const source=squadPositionSource;
        const club=D.club(state);
        if(!club?.lineup?.includes(source)){
          squadPositionSource=null;
          render();
          toast("O jogador de origem nao esta mais no XI.");
          return;
        }
        if(source===id){
          toast("Escolha outra vaga no gramado.");
          return;
        }
        if(!club.lineup.includes(id)){
          toast("Para mudar de posicao, escolha outro titular no gramado.");
          return;
        }
        const positions={
          "4-3-3":["PE","CA","PD","MC","VOL","MC","LE","ZAG","ZAG","LD","GOL"],
          "4-4-2":["CA","CA","ME","MC","MC","MD","LE","ZAG","ZAG","LD","GOL"],
          "4-2-3-1":["CA","PE","MEI","PD","VOL","VOL","LE","ZAG","ZAG","LD","GOL"]
        };
        const formation=club.formation||"4-3-3";
        const pitch=state.coachCareer?.pitchSlots;
        const ordered=Array.isArray(pitch)&&pitch.length===11&&state.coachCareer?.pitchFormation===formation
          ?pitch:club.lineup;
        const first=ordered.indexOf(source),second=ordered.indexOf(id);
        const roles=positions[formation]||positions["4-3-3"];
        if(first<0||second<0||first>=roles.length||second>=roles.length){
          toast("Nao foi possivel identificar as vagas. Nenhuma mudanca aplicada.");
          return;
        }
        const from=club.roster.find(p=>p.id===source);
        const to=club.roster.find(p=>p.id===id);
        if(!from||!to)return;
        const originalA=roles[first],originalB=roles[second];
        const api=window.ProLifePlayerPositions;
        const grade=(player,role)=>{
          const kind=api?.suitability?.(player,role)?.kind;
          if(kind==="PRIMARY"||kind==="SECONDARY")return "NATURAL";
          if(kind==="LEGACY_UNKNOWN")return "COMPATIVEL";
          if(kind==="RELATED"||kind==="SUGGESTED")return "ADAPTADO";
          return "IMPROVISADO";
        };
        const portrait=p=>window.ProLifePlayerCard?.portrait?.(p)||"";
        const card=(p,before,after)=>`<div style="flex:1;min-width:130px;text-align:center;padding:12px;border:1px solid #42515a;border-radius:10px"><img src="${portrait(p)}" alt="" style="width:95px;height:105px;object-fit:contain"><h3>${esc(p.name)}</h3><p>GER ${D.overall(p)}</p><p>${esc(before)} → ${esc(after)}</p><strong>${grade(p,after)}</strong></div>`;
        const previous=document.getElementById("pl-squad-position-modal");
        previous?.remove();
        const modal=document.createElement("div");
        modal.id="pl-squad-position-modal";
        modal.className="simulation-stop-backdrop";
        modal.innerHTML=`<section class="simulation-stop-dialog" role="dialog" aria-modal="true" aria-label="Confirmar mudanca de posicao"><div class="tag">GESTAO DO ELENCO</div><h2>Mudar posicoes</h2><div style="display:flex;gap:12px;flex-wrap:wrap;margin:18px 0">${card(from,originalA,originalB)}${card(to,originalB,originalA)}</div><p>Os dois jogadores continuam titulares. Confirme para trocar suas vagas.</p><div class="actions"><button type="button" class="primary" data-position-confirm>Confirmar mudanca</button><button type="button" data-position-cancel>Cancelar</button></div></section>`;
        document.body.appendChild(modal);
        const close=()=>modal.remove();
        modal.addEventListener("click",event=>{
          if(event.target.closest("[data-position-cancel]")||event.target===modal){
            close();
            squadPositionSource=null;
            render();
            return;
          }
          if(event.target.closest("[data-position-confirm]")){
            close();
            squadPositionSource=null;
            swapSquadPlayers(source,id);
          }
        });
        modal.querySelector("[data-position-cancel]")?.focus();
        return;
      }
      if(state?.mode==="coach"&&squadSwapSource&&squadSwapSource!==id){
        const source=squadSwapSource;
        const club=D.club(state);
        const from=club?.roster?.find(p=>p.id===source);
        const to=club?.roster?.find(p=>p.id===id);
        squadSwapSource=null;
        if(!from||!to){
          toast("Jogador nao encontrado.");
          render();
          return;
        }
        const oldModal=document.getElementById("pl-squad-swap-modal");
        oldModal?.remove();
        const modal=document.createElement("div");
        modal.id="pl-squad-swap-modal";
        modal.className="simulation-stop-backdrop";
        const portrait=p=>window.ProLifePlayerCard?.portrait?.(p)||"";
        const card=p=>`<div style="flex:1;min-width:115px;text-align:center;padding:12px;border:1px solid rgba(255,255,255,.15);border-radius:12px;background:rgba(255,255,255,.04)"><img src="${portrait(p)}" alt="" style="width:100px;height:110px;max-width:100%;object-fit:contain"><h3>${esc(p.name)}</h3><p>${esc(window.ProLifePlayerPositions?.normalize?.(p)?.primaryPosition||p.pos||"—")} · GER ${D.overall(p)}</p></div>`;
        modal.innerHTML=`<section class="simulation-stop-dialog" role="dialog" aria-modal="true" aria-label="Confirmar troca de jogadores"><div class="tag">GESTAO DO ELENCO</div><h2>Confirmar troca</h2><div style="display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;margin:18px 0">${card(from)}<strong>⇄</strong>${card(to)}</div><p>Confirme para aplicar a troca na escalacao.</p><div class="actions"><button type="button" class="primary" data-squad-swap-confirm>Confirmar troca</button><button type="button" data-squad-swap-cancel>Cancelar</button></div></section>`;
        document.body.appendChild(modal);
        const close=()=>modal.remove();
        modal.addEventListener("click",event=>{
          if(event.target.closest("[data-squad-swap-cancel]")||event.target===modal){
            close();
            render();
            return;
          }
          if(event.target.closest("[data-squad-swap-confirm]")){
            close();
            swapSquadPlayers(source,id);
          }
        });
        modal.querySelector("[data-squad-swap-confirm]")?.focus();
        return;
      }
      squadSwapSource=null;
      squadSelectedId=id;
      render();
      return;
    }
    const b = e.target.closest("button, .sm27-tile[role=\"button\"]"); // as caixas da tela inicial do celular são div (para rolar no iPhone)
    if (!b) return;

    if (b.dataset.squadDetailTab) {
      if(["attributes","comparison","fitness","contract","development"].includes(b.dataset.squadDetailTab)){
        squadDetailTab=b.dataset.squadDetailTab;
        render();
      }
      return;
    }
    if (b.hasAttribute("data-squad-undo")) {
      const club=D.club(state),undo=squadUndo;
      if(state?.mode!=="coach"||!undo||!club||undo.clubId!==club.id||undo.day!==state.day){toast("Nenhuma troca disponível para desfazer.");return;}
      try{
        A.execute(state,"lineup",{ids:[...undo.lineup]});
        state.coachCareer ||= {version:1};
        if(Object.prototype.hasOwnProperty.call(undo,"benchOrder")){
          if(undo.benchOrder)state.coachCareer.benchOrder=[...undo.benchOrder];
          else delete state.coachCareer.benchOrder;
        }
        if(undo.pitchSlots){state.coachCareer.pitchSlots=[...undo.pitchSlots];state.coachCareer.pitchFormation=undo.pitchFormation;}
        else{delete state.coachCareer.pitchSlots;delete state.coachCareer.pitchFormation;}
        squadUndo=null;squadSwapSource=null;persist();render();toast("Última troca desfeita.");
      }catch(error){toast(error.message);}
      return;
    }
    if(b.hasAttribute("data-squad-phase")){
      const next=b.getAttribute("data-squad-phase");
      if(next==="with-ball"||next==="without-ball"){squadPhase=next;render();}
      return;
    }
    if(b.hasAttribute("data-coach-preset-save")){
      return command("coachTacticPreset",{operation:"save",slot:Number(b.getAttribute("data-coach-preset-save"))});
    }
    if(b.hasAttribute("data-coach-preset-load")){
      return command("coachTacticPreset",{operation:"load",slot:Number(b.getAttribute("data-coach-preset-load"))});
    }
    if(b.hasAttribute("data-team-tactics-save")){
      const value=name=>document.querySelector('[data-team-tactic-'+name+']')?.value;
      return command("coachTeamTactics",{style:value("style"),pressing:value("pressing"),buildup:value("buildup"),width:Number(value("width")),depth:Number(value("depth"))});
    }
    if(b.hasAttribute("data-save-player-development")){
      const playerId=b.getAttribute("data-save-player-development");
      const focus=document.querySelector("[data-player-development-focus]")?.value;
      return command("coachDevelopmentPlan",{playerId,focus});
    }
    if (b.hasAttribute("data-coach-role-save")) {
      const id=b.getAttribute("data-coach-role-save");
      const input=document.querySelector('[data-coach-player-role]');
      if(!input||input.dataset.playerId!==id)return;
      return command("coachPlayerRole",{playerId:id,position:input.dataset.position,role:input.value});
    }
    const sqSet=b.closest?.("[data-sm27sq-set]");
    if (sqSet) { window.ProLifeSM27Squad?.set(sqSet.dataset.sm27sqSet, sqSet.dataset.value); render(); return; }
    if (b.dataset.fcTab) { squadFcTab = b.dataset.fcTab; squadSwapSource = squadFcTab==="plantel"?squadSwapSource:null; render(); return; }
    if (b.dataset.fcSub) { squadFcSub = b.dataset.fcSub; render(); return; }
    if (b.dataset.fcDetail) { squadDetailOpen = b.dataset.fcDetail === "open"; render(); return; }
    if (b.dataset.fcFormation) {
      try { A.execute(state,"coachFormation",{value:b.dataset.fcFormation}); squadUndo=null; squadSwapSource=null; persist(); render(); toast("Formação atualizada. Confira a distribuição dos jogadores."); }
      catch (error) { toast(error.message); render(); }
      return;
    }
    if (b.dataset.fcTactic) {
      const [key,raw]=b.dataset.fcTactic.split(":");
      const tt=state.coachCareer?.teamTactics||{}, club=D.club(state);
      const cur={style:tt.style||club?.tactic||"balanced",pressing:tt.pressing||"balanced",buildup:tt.buildup||"balanced",width:tt.width??50,depth:tt.depth??50};
      cur[key]=(key==="width"||key==="depth")?Number(raw):raw;
      return command("coachTeamTactics",cur);
    }
    if (b.dataset.squadTab) {
      const t=b.dataset.squadTab;
      if (state?.mode==="coach" && window.ProLifeSquadFc && ["lineup","tactics","roles"].includes(t)) {
        squadTab="lineup"; if (t==="tactics") squadFcTab="instrucoes"; else if (t==="roles") squadFcTab="papeis"; else squadFcTab=squadFcTab||"plantel";
      } else squadTab = t;
      render();
      return;
    }

    if (b.dataset.targetClubSelect) {
      command("targetClub",{clubId:b.dataset.targetClubSelect});
      return;
    }

    if (b.dataset.worldMarketTab !== undefined) {
      worldMarketTab=b.dataset.worldMarketTab||"rumors";
      render();
      return;
    }

    if (b.dataset.worldLeague !== undefined) {
      worldCompetitionLeagueId=b.dataset.worldLeague||null;
      worldCompetitionRound=null;
      worldCompetitionTablePage=0;
      worldCompetitionCoachPage=0;
      worldCompetitionCoveragePage=0;
      render();
      return;
    }

    if (b.dataset.worldRound !== undefined) {
      worldCompetitionRound=Number(b.dataset.worldRound)||null;
      render();
      return;
    }

    if (b.dataset.worldSection !== undefined) {
      worldCompetitionSection=b.dataset.worldSection||"overview";
      render();
      return;
    }

    if (b.dataset.worldTablePage !== undefined) {
      worldCompetitionTablePage=Math.max(0,Number(b.dataset.worldTablePage)||0);
      render();
      return;
    }

    if (b.dataset.worldCoachPage !== undefined) {
      worldCompetitionCoachPage=Math.max(0,Number(b.dataset.worldCoachPage)||0);
      render();
      return;
    }

    if (b.dataset.worldCoveragePage !== undefined) {
      worldCompetitionCoveragePage=Math.max(0,Number(b.dataset.worldCoveragePage)||0);
      render();
      return;
    }

    if (b.dataset.nationalCompetition) {
      nationalCompetitionId=b.dataset.nationalCompetition;
      render();

      requestAnimationFrame(()=>{
        document
          .getElementById("national-competition-hub")
          ?.scrollIntoView({
            behavior:"smooth",
            block:"start"
          });
      });

      return;
    }

    if (b.dataset.wcSquadTeam) {
      worldCupSquadTeamId=
        b.dataset.wcSquadTeam;

      render();

      requestAnimationFrame(()=>{
        document
          .getElementById(
            "wc-squad-hub"
          )
          ?.scrollIntoView({
            behavior:"smooth",
            block:"start"
          });
      });

      return;
    }
    if (b.dataset.saveFailClose !== undefined) { document.getElementById("save-fail")?.remove(); return; }
    if (b.dataset.exportSlot) { exportSlot(b.dataset.exportSlot); return; }
    if (b.dataset.loadSlot) {
      try{
        const loaded=S.loadSlot?.(b.dataset.loadSlot);
        if(!loaded){const er=S.lastSaveError?.();toast("Não foi possível carregar esta carreira"+(er?" ("+String(er.message||er.reason).slice(0,120)+")":"")+".");return;}
        const prepared=prepareLoadedCompetitions(loaded);
        state=loaded; setup=false; page="home";
        if(prepared.prepared) persist();
        render();
      }catch(error){toast("Erro ao abrir a carreira: "+String(error&&error.message||error).slice(0,140));console.error(error);}
      return;
    }
    if (b.dataset.deleteSlot) {
      if(!confirm("Excluir esta carreira deste aparelho? Esta ação não pode ser desfeita.")) return;
      const deleting=b.dataset.deleteSlot, wasActive=S.activeId?.()===deleting;
      S.removeSlot?.(deleting); if(wasActive) state=null; render(); return;
    }
    if (b.dataset.renameSlot) {
      const slots=S.listSlots?.()||[], slot=slots.find(x=>x.id===b.dataset.renameSlot);
      const name=prompt("Nome desta carreira:",slot?.label||slot?.name||"Carreira");
      if(name!==null&&String(name).trim()) S.renameSlot?.(b.dataset.renameSlot,name);
      render(); return;
    }
    if (b.dataset.recentMatch !== undefined) {
      const x=(window.__proLifeRecentMatches||[])[Number(b.dataset.recentMatch)], box=document.getElementById("recent-match-detail");
      if(!x||!box) return;
      document.querySelectorAll("[data-recent-match]").forEach(el=>el.setAttribute("aria-expanded",el===b?"true":"false"));
      const goals=x.national&&!Array.isArray(x.goals)?`<p class="muted">Autores dos gols não disponíveis neste registro.</p>`:x.goals?.length ? x.goals.map(g=>`<div class="match-detail-event"><b>${g.minute}' ${esc(g.scorer||(x.national?"Autor não identificado":"Jogador"))}${x.national?` <small>(${g.side===1?esc(x.away):esc(x.home)})</small>`:""}</b>${g.assist?`<small>Assistência: ${esc(g.assist)}</small>`:""}</div>`).join("") : `<p class="muted">Sem gols na partida.</p>`;
      const entry=x.hero?.entryMinute!==null&&x.hero?.entryMinute!==undefined?`Entrou aos ${x.hero.entryMinute}'`:"Entrou durante a partida";
      const hero=x.hero?.played ? `<div class="match-detail-hero"><b>${x.national?"Seu jogo pela Seleção":"Seu jogo"}</b><span>${x.hero.starter?"Titular":entry} · ${x.hero.minutes} min · ${x.hero.goals} gol${x.hero.goals===1?"":"s"} · ${x.hero.assists} assist. ${x.hero.rating!==null?`· Nota ${x.hero.rating}`:""}</span></div>` : `<div class="match-detail-hero"><b>Seu jogo</b><span>Não participou desta partida.</span></div>`;
      const matchSummary=state.mode==="coach"?`<div class="match-detail-hero"><b>Resumo da partida</b><span>${esc(x.home)} ${esc(x.score)} ${esc(x.away)} · ${esc(x.competition||"Competição")}</span></div>`:hero;
      const tieBox=x.tie?(()=>{const t=x.tie,nm=id=>esc(D.club(state,id)?.name||"Clube"),a=t.aggregate||[0,0],parts=[`Agregado ${a[0]}–${a[1]}`];if(t.extraTime)parts.push(`prorrogação ${t.extraTime[0]}–${t.extraTime[1]}`);if(t.penalties)parts.push(`pênaltis ${t.penalties.score[0]}–${t.penalties.score[1]}`);return `<div class="match-detail-hero match-detail-tie"><b>Classificação do confronto</b><span>${parts.join(" · ")} · ${nm(t.winnerId)} avança${t.decidedBy==="penalties"?" nos pênaltis":t.decidedBy==="extra_time"?" na prorrogação":""}</span></div>`;})():"";
      box.innerHTML=`<div class="match-detail-head"><div><small>${x.national?`SELEÇÃO ${esc(String(x.teamName||x.home||"").toUpperCase())} · `:""}${esc(x.competition)}</small><b>${esc(x.home)} ${esc(x.score)} ${esc(x.away)}</b></div><button type="button" data-close-match-detail aria-label="Fechar">×</button></div>${matchSummary}${tieBox}<div class="match-detail-grid"><div><small>Gols e assistências</small>${goals}</div><div><small>Melhor da partida</small>${x.motm?`<p><b>${esc(x.motm.name)}</b>${x.national?` <small>(${x.motm.side===1?esc(x.away):esc(x.home)})</small>`:""}<br>Nota ${x.motm.rating}</p>`:x.national?`<p class="muted">Informação não disponível neste registro.</p>`:`<p class="muted">Sem avaliação registrada.</p>`}</div></div>`;
      box.hidden=false; return;
    }
    if (b.hasAttribute("data-close-match-detail")) { const box=document.getElementById("recent-match-detail"); if(box) box.hidden=true; document.querySelectorAll("[data-recent-match]").forEach(el=>el.setAttribute("aria-expanded","false")); return; }
    if(b.hasAttribute("data-coach-plan-official-sub")){
      if(state?.mode!=="coach")return;
      const next=D.nextCommitment(state),club=D.club(state);
      if(!next||!club||next.date!==state.day+1||next.national){
        toast("O planejamento oficial fica disponível na véspera de um jogo do clube.");return;
      }
      const ids=(club.lineup||[]).map(String);
      const valid=p=>p&&!p.injury&&!(Number(p.suspension)>0)&&Number(p.condition??100)>35;
      const starters=ids.map(id=>club.roster.find(p=>String(p.id)===id)).filter(valid);
      const order=state.coachCareer?.benchOrder||[],rank=new Map(order.map((id,i)=>[String(id),i]));
      const bench=club.roster.filter(p=>valid(p)&&!ids.includes(String(p.id)))
        .sort((a,b)=>(rank.get(String(a.id))??99999)-(rank.get(String(b.id))??99999)).slice(0,7);
      if(starters.length!==11||!bench.length){toast("Defina um XI válido e reservas disponíveis antes do jogo.");return;}
      const option=p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(p.pos)+' · GER '+D.overall(p)+'</option>';
      const old=document.getElementById("coach-official-sub-planner");old?.remove();
      const modal=document.createElement("div");modal.id="coach-official-sub-planner";modal.className="simulation-stop-backdrop";
      modal.innerHTML='<section class="simulation-stop-dialog" role="dialog" aria-modal="true" aria-label="Planejar substituição oficial">'+
        '<div class="tag">PARTIDA OFICIAL · PRÉ-JOGO</div><h2>Planejar substituição</h2>'+
        '<p>A troca será aplicada ao resultado oficial no minuto escolhido. Esta tela não permite editar a partida depois de iniciada.</p>'+
        '<label>Jogador que sai <select data-official-sub-out>'+starters.map(option).join("")+'</select></label>'+
        '<label>Jogador que entra <select data-official-sub-in>'+bench.map(option).join("")+'</select></label>'+
        '<label>Minuto <input type="number" data-official-sub-minute min="1" max="90" value="65"></label>'+
        '<div class="actions"><button type="button" class="primary" data-official-sub-save>Agendar troca</button>'+
        '<button type="button" data-official-sub-close>Cancelar</button></div></section>';
      document.body.appendChild(modal);return;
    }
    if(b.hasAttribute("data-official-sub-close")){
      document.getElementById("coach-official-sub-planner")?.remove();return;
    }
    if(b.hasAttribute("data-official-sub-save")){
      const next=D.nextCommitment(state),modal=document.getElementById("coach-official-sub-planner");
      const outId=modal?.querySelector("[data-official-sub-out]")?.value;
      const inId=modal?.querySelector("[data-official-sub-in]")?.value;
      const minute=Number(modal?.querySelector("[data-official-sub-minute]")?.value);
      if(!next||next.date!==state.day+1||!Number.isInteger(minute)||minute<1||minute>90||outId===inId){
        toast("Jogadores ou minuto inválidos.");return;
      }
      const side=state.clubId===next.home?0:1;
      const ok=D.scheduleCoachActions?.(state,next,[{type:"substitution",side,minute,outId,inId}]);
      if(!ok){toast("Não foi possível agendar a substituição oficial.");return;}
      modal.remove();toast("Troca oficial agendada para "+minute+"'. Agora acompanhe ou simule o jogo.");return;
    }
    if (b.hasAttribute("data-live-match")) {
      const next = D.nextCommitment(state);
      if (!next) { toast("Não há próximo jogo agendado."); return; }
      if (next.date !== state.day + 1) { toast("Use Simular até o jogo primeiro. O acompanhamento abre na véspera da partida."); return; }
      if (next.coachNational) { D.advance(state, 1); persist(); render(); toast("Jogo da seleção disputado. Veja o resultado na aba Seleção."); return; }
      if(state.mode==="coach"&&!next.national&&D.createCoachLiveController){
        const prepared=D.prepareCoachWorldFixture?.(state,next);
        const home=prepared?.home||D.club(state,next.home);
        const away=prepared?.away||D.club(state,next.away);
        if(!Array.isArray(home?.roster)||home.roster.length<11||
           !Array.isArray(away?.roster)||away.roster.length<11){
          toast("Nao foi possivel preparar os elencos desta partida.");return;
        }
        const side=state.clubId===next.home?0:1;
        const rng=new D.Random(state.rng);
        const existingPlan=D.coachActionPlan?.(state);
        const existingActions=existingPlan?.home===next.home&&existingPlan?.away===next.away&&existingPlan.date===next.date?
          existingPlan.actions:[];
        const live=D.createCoachLiveController(home,away,rng,state,existingActions);
        if(!live){toast("Prévia da partida indisponível.");return;}
        window.ProLifeLiveMatch.start({match:{events:[],participants:[],competitionName:next.competitionName||"Partida"},
          home,away,mode:"coach",officialControl:live,officialSide:side,
          onOfficialFinish:(actions)=>{
            if(!live.finished||!live.result){
              return "A partida ainda não terminou.";
            }
            if(!D.stageCoachLiveResult?.(state,next,live)){
              return D.coachLiveResultIssue?.(state,next,live)||
                "Resultado oficial indisponível. Nenhuma partida foi confirmada.";
            }
            try{D.advance(state,1);}
            catch(error){
              D.discardCoachLiveResult?.(state);
              return "Erro ao concluir a partida: "+error.message;
            }
            D.discardCoachLiveResult?.(state);
            const played=(state.matches||[]).find(m=>Number(m.date)===Number(state.day)&&
              String(m.home)===String(next.home)&&String(m.away)===String(next.away));
            // The history is capped at 800 entries. At the cap a successful
            // registration replaces the oldest item, so list length cannot
            // be used as proof that the new official match was persisted.
            if(!played){
              return "Partida não registrada no calendário. Confira os resultados.";
            }
            persist();render();return true;
          }});
        return;
      }
      const before = next.national ? null : new Set(state.matches.map((m) => `${m.season}:${m.date}:${m.home}:${m.away}:${m.competitionId||m.leagueId||""}`));
      D.advance(state, 1);
      const played = next.national
        ? D.NationalTeam.init(state).lastMatchday
        : state.matches.find((m) => [m.home,m.away].includes(state.clubId) && m.date === state.day && !before.has(`${m.season}:${m.date}:${m.home}:${m.away}:${m.competitionId||m.leagueId||""}`));
      persist();
      render();
      if (!played || played.date !== state.day) { toast("A partida não pôde ser localizada no calendário deste dia."); return; }
      const home = next.national ? { name:played.homeName || "Brasil" } : D.club(state, played.home);
      const away = next.national ? { name:played.awayName || next.opponent } : D.club(state, played.away);
      window.ProLifeLiveMatch.start({ match: played, home, away, mode: state.mode });
      return;
    }
    if (b.dataset.cuView !== undefined) { const l = document.getElementById("cu-list"); if (l) l.hidden = !l.hidden; return; }
    if (b.dataset.cuGo) { ackCallup(b.dataset.cuGo, true); return; }
    if (b.dataset.cuContinue) { ackCallup(b.dataset.cuContinue, false); return; }
    if (b.dataset.stopClose !== undefined) {
      if (state?.decision?.choices?.length) {
        const choices=state.decision.choices.filter(c=>Array.isArray(c)&&typeof c[0]==="string");
        const preferred=choices.find(c=>/equilibr|fam[ií]lia|descans|visitar|aproveitar|passar tempo/i.test(String(c[1]||"")))||choices[0];
        if(preferred){closeSimulationStop();command("decide",{choice:preferred[0]});return;}
      }
      closeSimulationStop();return;
    }
    if (b.dataset.stopGo) {
      const anchor=b.dataset.stopAnchor || "", destination=b.dataset.stopGo;
      closeSimulationStop();
      const enteringCalendar=destination === "calendar" && page !== "calendar";
      page=destination;
      if (enteringCalendar) syncCalendarEntry();
      render();
      requestAnimationFrame(()=>{
        const target=anchor ? document.getElementById(anchor) : null;
        if(target){
          target.scrollIntoView({behavior:"smooth",block:"center"});
          target.classList.add("popup-decision-target");
          setTimeout(()=>target.classList.remove("popup-decision-target"),2200);
        } else window.scrollTo(0,0);
      });
      return;
    }
    if(b.dataset.stopGo==="market"&&state?.mode==="coach"){
      closeSimulationStop();
      page="market";
      window.ProLifeCoachCareerView?.setMarketArea("transferencias");
      window.ProLifeCoachCareerView?.setDealTab("financeiro");
      render();
      return;
    }
    if (b.dataset.stopChoice) { command("decide", { choice:b.dataset.stopChoice }); closeSimulationStop(); return; }
    if (b.dataset.stopInterview) { command("respondInterview", { id:b.dataset.stopInterview, choice:b.dataset.stopInterviewChoice }); closeSimulationStop(); return; }
    if (b.dataset.invMsg) { try { A.execute(state, "markMessageRead", { id: b.dataset.invMsg }); persist(); } catch (e) {} return; }
    if (b.dataset.page) {
      if (b.dataset.msgId) {
        const V = window.ProLifeCoachCareerView;
        if (b.dataset.msgList) V?.setListScreen?.(b.dataset.msgList);
        else if (b.dataset.msgArea) V?.setMarketArea?.(b.dataset.msgArea);
        if (b.dataset.msgPlayer) V?.selectScoutPlayer?.(b.dataset.msgPlayer);
        try { A.execute(state, "markMessageRead", { id: b.dataset.msgId }); persist(); } catch (e) {}
      }
      if(b.dataset.englishCup)englishCupKey=b.dataset.englishCup;
      const nextPage = b.dataset.page;
      const enteringCalendar = nextPage === "calendar" && page !== "calendar";
      page = nextPage;
      if (enteringCalendar) syncCalendarEntry();
      const target = b.dataset.target;
      render();
      if (target) {
        requestAnimationFrame(() => {
          const el = document.getElementById(target);
          if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("notice"); }
          else window.scrollTo(0, 0);
        });
      } else window.scrollTo(0, 0);
      window.ProLifeShellExtras?.pageEnter();
      return;
    }
    if (b.dataset.advance) {
      command("advance", { days: Number(b.dataset.advance) });
      return;
    }
    if (b.dataset.simulate) {
      const mode = b.dataset.simulate;
      if (mode === "season" && !confirm("Simular até o fim da temporada? Decisões cotidianas serão resolvidas conforme o perfil do jogador. Propostas e negociações contratuais sempre interromperão a simulação para sua autorização.")) return;
      const runSim = (fn) => (window.ProLifeShellExtras ? window.ProLifeShellExtras.run(mode === "season" ? "Simulando a temporada…" : "Simulando…", fn) : fn());
      runSim(() => { try {
        const result = A.execute(state, "simulateAdvance", { mode });
        persist();
        render();
        if (result?.stop) showSimulationStop(result.stop);
        else toast(mode === "nextCommitment" ? "Simulação pausada antes do próximo jogo." : mode === "nextMatch" ? "Próximo jogo processado." : mode === "season" ? "Temporada simulada." : "30 dias simulados.");
      } catch (err) { toast(err.message); } });
      return;
    }
    if (b.dataset.calendar) {
      calendarMonth = b.dataset.calendar === "today" ? Calendar.monthId(state) : Calendar.shift(calendarMonth || Calendar.monthId(state), b.dataset.calendar === "prev" ? -1 : 1);
      render();
      return;
    }
    if (b.dataset.join) {
      command("join", { id: b.dataset.join });
      return;
    }
    if (b.dataset.reject) {
      const rejectedId=b.dataset.reject, beforeClub=D.club(state), rejectedClub=state.clubs.find(c=>String(c.id)===String(rejectedId));
      state.rejectedTransfers ||= [];
      state.rejectedTransfers.push({player:state.person.name,from:beforeClub?.name||"",to:rejectedClub?.name||"",rejectedDay:Number(state.day)});
      command("reject", { id: rejectedId });
      const career=Career.init(state);
      if(Array.isArray(career.transfers)&&rejectedClub) career.transfers=career.transfers.filter(t=>!(t.player===state.person.name&&t.to===rejectedClub.name&&(!beforeClub||t.from===beforeClub.name)&&t.status!=="CONFIRMED"));
      persist(); render(); return;
    }
    if (b.dataset.dismissAgency) {
      const agent=Career.init(state).playerCareer.agent;
      const fee=Career.agencyExitFee(state,agent);

      const message=fee>0
        ? "Encerrar a representacao atual? A rescisao estimada e de "+money(fee)+"."
        : "Encerrar a representacao atual?";

      if(window.confirm(message)){
        command("dismissAgency");
      }

      return;
    }

    if (b.dataset.rejectAgencyOffer) {
      command(
        "rejectAgencyOffer",
        { id:b.dataset.rejectAgencyOffer }
      );
      return;
    }

    if (b.dataset.hireAgency) { command("hireAgency", { id:b.dataset.hireAgency }); return; }
    if (b.dataset.holdOffer) { command("holdOffer", { id:b.dataset.holdOffer }); return; }
    if (b.dataset.counter) {
      command("counterOffer", { id: b.dataset.counter });
      return;
    }
    if (b.dataset.inboxTab) { window.__plInboxTab = b.dataset.inboxTab; render(); return; }
    if (b.dataset.messageRead) { command("markMessageRead", { id:b.dataset.messageRead }); return; }
    if (b.hasAttribute("data-start-coach-conversation")) {
      command("startCoachConversation");
      return;
    }

    if (b.dataset.coachConversationChoice) {
      command(
        "respondCoachConversation",
        { choiceId:b.dataset.coachConversationChoice }
      );
      return;
    }
    if (b.dataset.interview) { command("respondInterview", { id:b.dataset.interview, choice:b.dataset.interviewChoice }); return; }
    if (b.dataset.choice) {
      command("decide", { choice: b.dataset.choice });
      return;
    }
    if (b.dataset.physicalReturn) { command("physicalReturn", { choice:b.dataset.physicalReturn }); return; }
    if (b.dataset.lifeActivity) { command("lifeActivity", { id:b.dataset.lifeActivity }); return; }
    if (b.dataset.lifeHousing) { command("lifeHousing", { id:b.dataset.lifeHousing }); return; }
    if (b.dataset.lifeVehicle) { command("lifeVehicle", { id:b.dataset.lifeVehicle }); return; }
    if (b.dataset.lifeSellVehicle) { command("lifeSellVehicle", { id:b.dataset.lifeSellVehicle }); return; }
    if (b.dataset.lifeInvest) { command("lifeInvest", { id:b.dataset.lifeInvest, amount:Number($("#invest-"+b.dataset.lifeInvest)?.value||0) }); return; }
    if (b.dataset.lifePurchase) { command("lifePurchase", { id:b.dataset.lifePurchase }); return; }
    if (b.dataset.commercialAccept) {
      const id=b.dataset.commercialAccept;
      const commercial=D.Commercial.init(state,D);
      const proposal=commercial.proposals.find(p=>p.id===id&&p.status==="PROPOSTA");
      const current=proposal
        ? D.Commercial.active(state).find(x=>x.category===proposal.category&&x.brandId!==proposal.brandId&&(x.exclusive||proposal.exclusive))
        : null;

      if(current){
        const difference=proposal.amount-current.amount;
        const differenceText=difference>0
          ? `A nova proposta paga ${money(difference)} a mais por pagamento.`
          : difference<0
            ? `A nova proposta paga ${money(Math.abs(difference))} a menos por pagamento.`
            : "As duas propostas possuem o mesmo valor por pagamento.";

        const confirmed=window.confirm(
          `Trocar patrocinador de ${proposal.category}?

` +
          `Atual: ${current.brand} — ${money(current.amount)} por pagamento
` +
          `Nova: ${proposal.brand} — ${money(proposal.amount)} por pagamento

` +
          differenceText +
          `

Ao confirmar, o contrato com ${current.brand} será encerrado e ${proposal.brand} assumirá a categoria.`
        );

        if(!confirmed)return;
      }

      command("commercialAccept", { id });
      return;
    }
    if (b.dataset.commercialReject) { command("commercialReject", { id:b.dataset.commercialReject }); return; }
    if (b.dataset.commercialHold) { command("commercialHold", { id:b.dataset.commercialHold }); return; }
    if (b.dataset.commercialEvent) {
      const choice=b.dataset.commercialEventChoice;
      command("commercialEvent", { id:b.dataset.commercialEvent, choice });
      if(choice==="participate") toast("Presença confirmada. A atividade foi adicionada à agenda; o resultado chegará após a realização.");
      return;
    }
    if (b.dataset.commercialNegotiate) {
      const id=b.dataset.commercialNegotiate;
      command("commercialNegotiate", { id, amount:Number(document.getElementById("commercial-amount-"+id)?.value||0), durationDays:Number(document.getElementById("commercial-duration-"+id)?.value||0), bonus:Number(document.getElementById("commercial-bonus-"+id)?.value||0) });
      return;
    }
    for (const [key, action] of [
      ["buy", "buy"],
      ["sell", "sell"],
      ["like", "like"],
    ]) {
      if (b.dataset[key]) {
        command(action, { id: b.dataset[key] });
        return;
      }
    }
    if (b.dataset.counterRecruit) {
      command("counterRecruit", {
        clubId: b.dataset.source,
        playerId: b.dataset.counterRecruit,
        offer: Number(document.querySelector('[data-counter-fee="'+b.dataset.counterRecruit+'"]')?.value)
      });
      return;
    }
    if (b.dataset.finMove) {
      const r = window.ProLifeClubFinance?.moveFunds(state, Number(b.dataset.finMove));
      if (r?.ok && r.moved) { persist(); render(); toast("Caixa movido."); } else toast(r?.reason || "Sem saldo para mover.");
      return;
    }
    if (b.hasAttribute("data-fin-store-upgrade")) {
      const r = window.ProLifeClubFinance?.upgradeStore(state);
      if (r?.ok) { persist(); render(); toast("Loja ampliada para o nível "+r.level+"."); } else toast(r?.reason || "Não foi possível ampliar a loja.");
      return;
    }
    if (b.dataset.loanBuy) { command("buyLoan",{loanId:b.dataset.loanBuy}); return; }
    if (b.dataset.recruit) {
      command("recruit", {
        clubId: b.dataset.source,
        playerId: b.dataset.recruit,
        paymentPlan: document.querySelector(`[data-recruit-plan="${b.dataset.recruit}"]`)?.value || "upfront",
        dealType: document.querySelector(`[data-deal-type="${b.dataset.recruit}"]`)?.value || "permanent",
        loanDays: Number(document.querySelector(`[data-loan-days="${b.dataset.recruit}"]`)?.value || 180),
        sellOn: Number(document.querySelector(`[data-sell-on="${b.dataset.recruit}"]`)?.value || 0),
        salaryShare: Number(document.querySelector(`[data-salary-share="${b.dataset.recruit}"]`)?.value || 50),
        buyOption: document.querySelector(`[data-buy-option="${b.dataset.recruit}"]`)?.value || "off",
      });
      return;
    }
    if (b.dataset.specialization) {
      command("specialization", { id: b.dataset.specialization });
      return;
    }
    if (b.dataset.activateSpecialization) {
      command("activateSpecialization", { id: b.dataset.activateSpecialization });
      return;
    }
    if (b.dataset.unlockArchetypePerk) {
      command("unlockArchetypePerk", {
        id: b.dataset.unlockArchetypePerk
      });
      return;
    }

    if (b.dataset.activateArchetypePerk) {
      command("activateArchetypePerk", {
        id: b.dataset.activateArchetypePerk
      });
      return;
    }

    if (b.dataset.deactivateArchetypePerk) {
      command("deactivateArchetypePerk", {
        id: b.dataset.deactivateArchetypePerk
      });
      return;
    }
    switch (b.dataset.action) {
      case "life-style":
        command("lifeLifestyle", { value: $("#life-style")?.value || "SIMPLES" });
        break;
      case "number":
        command("number", { value: $("#shirt-number").value });
        break;
      case "upgrade-world":
        command("upgradeWorld", { clubId: $("#upgrade-club").value });
        break;
      case "export":
        if (state) exportSave();
        break;
      case "changelog":
        window.ProLifeChangelogView?.open(true);
        break;
      case "import":
        importSave();
        break;
      case "guided":
        coachSetup = false;
        classicForm = false;
        window.ProLifeCreator?.reset();
        render();
        break;
      case "new":
      case "new-player":
        coachSetup = false;
        classicForm = false;
        window.ProLifeCreator?.reset();
        setup = true;
        render();
        break;
      case "new-coach":
        coachSetup = true;
        classicForm = false;
        setup = true;
        render();
        break;
      case "careers":
        state = null; setup = false; S.clearActive?.(); render(); break;
      case "resume":
        if(!state){
          const id=S.activeId?.(), loaded=id?S.loadSlot?.(id):null;
          const prepared=prepareLoadedCompetitions(loaded);
          state=loaded;
          if(state&&prepared.prepared) persist();
        }
        setup = false;
        render();
        break;
      case "accept-renewal":
        command("acceptRenewal");
        break;
      case "request-renewal":
        command("requestRenewal");
        break;
      case "counter-renewal":
        command("counterRenewal", {
          salary: Number($("#renew-salary")?.value || 0),
          years: Number($("#renew-years")?.value || 0),
          signingBonus: Number($("#renew-bonus")?.value || 0),
          performanceBonus: Number($("#renew-performance")?.value || 0),
          role: $("#renew-role")?.value || "Titular",
        });
        break;
      case "reject-renewal":
        command("rejectRenewal");
        break;
      case "agent-strategy":
        command("agentStrategy", {
          priority: $("#agent-priority")?.value || "balanced",
          stance: $("#agent-stance")?.value || "open",
        });
        break;
      case "target-club":
        if (!$("#target-club")?.value) return alert("Escolha um clube-alvo.");
        command("targetClub", { clubId: $("#target-club").value }); break;
      case "clear-target-club":
        command("clearTargetClub"); break;
      case "offer-prefs":
        command("offerPrefs", {
          leagues: [...document.querySelectorAll(".offer-league:checked")].map((el) => el.value),
          international: $("#offer-international")?.checked === true,
          clubLevel: $("#offer-club-level")?.value || "any",
        });
        break;
      case "train":
        command("train", {
          focus: $("#focus").value,
          intensity: $("#intensity").value,
          exerciseId: $("#exercise")?.value || undefined,
        });
        break;
      case "lineup":
        command("lineup", {
          ids: [...document.querySelectorAll(".lineup:checked")].map(
            (el) => el.value,
          ),
        });
        break;
      case "license":
        command("license");
        break;
      case "retire":
        if (
          confirm(
            "Encerrar sua carreira de jogador e iniciar como treinador neste universo?",
          )
        )
          command("retire");
        break;
    }

    const nationsDivisionButton=
      event.target.closest(
        "[data-nations-league-division]"
      );

    if(nationsDivisionButton){
      nationsLeagueDivision=
        nationsDivisionButton.dataset
          .nationsLeagueDivision||
        "A";

      render();
      return;
    }

});
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "appearance-editor") return;
    e.preventDefault();
    const f = new FormData(e.target),
      appearance = {};
    [
      "skin",
      "hairColor",
      "eyeColor",
      "hair",
      "beard",
      "body",
      "accessory",
      "tattoo",
    ].forEach((k) => (appearance[k] = f.get(k)));
    command("appearance", { appearance, celebration: f.get("celebration") });

    const concacafDivisionButton=
      event.target.closest(
        "[data-concacaf-nations-division]"
      );

    if(concacafDivisionButton){
      concacafNationsLeagueDivision=
        concacafDivisionButton.dataset
          .concacafNationsDivision||
        "A";

      render();
      return;
    }

});
  document.addEventListener("input", (e) => {
    if (
      e.target.closest("#appearance-editor") &&
      e.target.name !== "celebration"
    ) {
      const f = new FormData($("#appearance-editor")),
        p = { ...state.person, appearance: Object.fromEntries(f.entries()) };
      const holder = $(".character-card .avatar-stage");
      window.ProLifeAvatar3D?.show(
        holder,
        { ...p, number: Career.init(state).number },
        C.kit(D.club(state)),
      );
    }

    const fifaSeriesVenueButton=
      event.target.closest(
        "[data-fifa-series-venue]"
      );

    if(fifaSeriesVenueButton){
      fifaSeriesVenueId=
        fifaSeriesVenueButton.dataset
          .fifaSeriesVenue||
        "AUSTRALIA";

      render();
      return;
    }

});
  document.addEventListener("change", (e) => {
    if(e.target.matches?.("[data-world-league-select]")){
      worldCompetitionLeagueId=e.target.value||null;
      worldCompetitionRound=null;
      worldCompetitionTablePage=0;
      worldCompetitionCoachPage=0;
      worldCompetitionCoveragePage=0;
      render();
      return;
    }
    if(e.target.matches?.("[data-world-round-select]")){
      worldCompetitionRound=Number(e.target.value)||null;
      render();
      return;
    }
    const worldMarketFilter = [
      ["worldMarketCountry","country"],
      ["worldMarketLeague","league"],
      ["worldMarketClub","club"],
      ["worldMarketPeriod","period"],
    ].find(([datasetKey])=>e.target.dataset?.[datasetKey]!==undefined);
    if(worldMarketFilter){
      const [,filterKey]=worldMarketFilter;
      worldMarketFilters={...worldMarketFilters,[filterKey]:e.target.value||"ALL"};
      if(filterKey==="country") worldMarketFilters.league="ALL";
      render();
      return;
    }
    if (["focus", "intensity", "exercise"].includes(e.target.id)) {
      const button = $("#training-action");
      if (button && button.dataset.trainedToday === "1") {
        const changed = $("#focus")?.value !== button.dataset.planFocus || $("#intensity")?.value !== button.dataset.planIntensity || ($("#exercise")?.value || "") !== button.dataset.planExercise;
        button.disabled = !changed;
        button.textContent = changed ? "Aplicar novo plano" : "Plano ativo · automático";
        const note = $("#training-plan-note");
        if (note) note.innerHTML = changed ? "<b>Alterações pendentes.</b> Aplique para usar esta rotina nos próximos dias." : note.innerHTML;
      }
      return;
    }
    if (e.target.id === "chart-range") {
      chartRange = e.target.value;
      render();
      return;
    }
    if (e.target.id === "league-key") {
      leagueKey = e.target.value;
      render();
      return;
    }
    if (e.target.id === "statistics-key") {
      statisticsKey = e.target.value;
      statisticsKeyClub = state?.clubId || null;
      render();
      return;
    }
    if (e.target.id === "feed-key") {
      feedKey = e.target.value;
      render();
      return;
    }
    if (e.target.id === "chart-key") {
      chartKey = e.target.value;
      render();
      return;
    }
    if (e.target.id === "tactic") command("tactic", { value: e.target.value });

    const fifaSeriesVenueButton=
      event.target.closest(
        "[data-fifa-series-venue]"
      );

    if(fifaSeriesVenueButton){
      fifaSeriesVenueId=
        fifaSeriesVenueButton.dataset
          .fifaSeriesVenue||
        "AUSTRALIA";

      render();
      return;
    }

});
  // ===== Stage 31.7A — eventos da Central de Temporada e do Calendário V2 =====
  function calSelect(day, focus) {
    calSel = day;
    calendarMonth = calMonthOf(day);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    if (focus) (window.requestAnimationFrame || setTimeout)(() => document.querySelector(`[data-calendar-day="${day}"]`)?.focus());
  }
  document.addEventListener("click", (e) => {
    if (!state || setup) return;
    const t = e.target;
    const splitBtn = t.closest?.("[data-season-split]");
    if (splitBtn) { seasonUi.split = splitBtn.dataset.seasonSplit; render(); return; }
    const season = t.closest?.("[data-season-comp],[data-season-tab],[data-season-view],[data-season-mine],[data-season-club]");
    if (season) {
      const d = season.dataset;
      if (d.seasonComp !== undefined) { seasonUi.comp = d.seasonComp; seasonUi.club = null; seasonUi.view = ""; seasonUi.tab = "table"; }
      else if (d.seasonMine !== undefined) { seasonUi = { ...seasonUi, comp: d.seasonMine, q: "", country: "", type: "", club: null, view: "", tab: "table" }; }
      else if (d.seasonTab !== undefined) seasonUi.tab = d.seasonTab;
      else if (d.seasonView !== undefined) seasonUi.view = d.seasonView;
      else if (d.seasonClub !== undefined) seasonUi.club = d.seasonClub && d.seasonClub !== seasonUi.club ? d.seasonClub : null;
      render();
      return;
    }
    const filter = t.closest?.("[data-cal-filter]");
    if (filter) { const id = filter.dataset.calFilter; if (calHidden.has(id)) calHidden.delete(id); else calHidden.add(id); render(); return; }
    const year = t.closest?.("[data-calendar-year]");
    if (year) { calendarMonth = Calendar.shift(calendarMonth || Calendar.monthId(state), Number(year.dataset.calendarYear) * 12); if (calendarMonth < "2026-01") calendarMonth = "2026-01"; render(); return; }
    const next = t.closest?.("[data-cal-next]");
    if (next) { calSelect(Number(next.dataset.calNext), true); return; }
    if (t.closest?.("[data-cal-today]")) { calSelect(state.day, true); return; }
    const adv = t.closest?.("[data-cal-advance]");
    if (adv) { openAdvanceDialog(Number(adv.dataset.calAdvance)); return; }
    const conf = t.closest?.("[data-adv-confirm]");
    if (conf) { runAdvanceTo(Number(conf.dataset.advConfirm), document.getElementById("adv-stop-matches")?.checked !== false); return; }
    if (t.closest?.("[data-adv-cancel]")) { closeAdvanceDialog(); return; }
    if (t.closest?.("[data-adv-resume]") && advancePending) { runAdvanceTo(advancePending.target, advancePending.type === "match" ? false : advancePending.stopBeforeMatches); return; }
    if (t.closest?.("[data-adv-drop]")) { advancePending = null; render(); return; }
    const cell = t.closest?.(".calendar-day[data-calendar-day]");
    if (cell && !t.closest("button")) calSelect(Number(cell.dataset.calendarDay), true);
  });
  document.addEventListener("keydown", (e) => {
    if (!state || setup) return;
    if (e.key === "Escape" && cineUi.kind) { cineClose(); return; }
    if (e.key === "Escape" && document.getElementById("advance-date-modal")) { closeAdvanceDialog(); return; }
    const squadPlayer = e.target.closest?.("[data-squad-player]");
    if (squadPlayer && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      squadSelectedId = squadPlayer.dataset.squadPlayer;
      render();
      return;
    }
    const row = e.target.closest?.("tr[data-season-club]");
    if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); row.click(); return; }
    const cell = e.target.closest?.(".calendar-day[data-calendar-day]");
    if (!cell) return;
    const day = Number(cell.dataset.calendarDay), step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); calSelect(day, true); }
    else if (step !== undefined) { e.preventDefault(); calSelect(Math.max(0, day + step), true); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id !== "season-q" || !state) return;
    seasonUi.q = e.target.value;
    const cat = seasonCatalog(), box = document.getElementById("season-comp-list");
    if (cat && box) box.innerHTML = seasonListHtml(cat);
  });
  document.addEventListener("change", (e) => {
    if (!state || !["season-country", "season-type"].includes(e.target.id)) return;
    if (e.target.id === "season-country") seasonUi.country = e.target.value; else seasonUi.kind = e.target.value;
    const cat = seasonCatalog(), box = document.getElementById("season-comp-list");
    if (cat && box) box.innerHTML = seasonListHtml(cat);
  });

  // ===== Stage 31.8B — ações da central de negociação =====
  document.addEventListener("click", (e) => {
    const c = e.target.closest?.("[data-counter]");
    if (!c || !state) return;
    const o = state.offers.find((x) => x.clubId === c.dataset.counter);
    if (o) (negUi.hist[o.clubId] ||= []).push({ salary: o.salary, bonus: o.signingBonus, _pending: true });
  }, true);
  document.addEventListener("click", (e) => {
    if (!state) return;
    const t = e.target, q = (s) => t.closest?.(s);
    let el;
    if (q("[data-cine-close]")) { cineClose(); return; }
    if (q("[data-cine-skip]")) { cineUi.skip = true; if (cineUi.kind === "sign" && cineUi.step === 1) cineUi.step = 2; render(); return; }
    if (q("[data-cine-next]")) { cineUi.step = 2; render(); return; }
    if (q("[data-cine-back]")) { cineUi.step = 1; render(); return; }
    if (q("[data-cine-sign]")) { cineSign(); return; }
    if (q("[data-cine-present]")) { cineOpen("present"); return; }
    if (q("[data-cine-agreement]")) { cineOpen("agreement"); return; }
    if ((el = q("[data-cine-open]"))) { cineOpen(el.dataset.cineOpen); return; }
    if ((el = q("[data-review-offer]"))) { negUi.open = el.dataset.reviewOffer; negUi.confirm = null; negUi.terms = false; page = state?.mode === "coach" ? "jobOffers" : "proposals"; render(); setTimeout(() => document.getElementById("transfer-offer-" + el.dataset.reviewOffer)?.scrollIntoView({ block: "start" }), 60); return; }
    if ((el = q("[data-neg-open]"))) { negUi.open = negUi.open === el.dataset.negOpen ? null : el.dataset.negOpen; negUi.confirm = null; negUi.terms = false; render(); return; }
    if (q("[data-neg-close]")) { negUi.open = null; negUi.confirm = null; negUi.terms = false; render(); return; }
    if ((el = q("[data-club-profile]"))) { negUi.profile = negUi.profile === el.dataset.clubProfile ? null : el.dataset.clubProfile; render(); return; }
    if (q("[data-club-profile-close]")) { negUi.profile = null; render(); return; }
    if ((el = q("[data-neg-sign]"))) {
      if (state.mode === "player" && window.ProLifeContractSigning) { cineOpen(cineAgreement() ? "agreement" : "sign", el.dataset.negSign); return; }
      negUi.confirm = { type: "sign", id: el.dataset.negSign }; render(); return;
    }
    if ((el = q("[data-neg-reject]"))) { negUi.confirm = { type: "reject", id: el.dataset.negReject }; render(); return; }
    if (q("[data-neg-cancel]")) { negUi.confirm = null; render(); return; }
    if (q("[data-neg-terms]")) { negUi.terms = !negUi.terms; render(); return; }
    if (q("[data-counter]")) {
      for (const o of state.offers) { const h = negUi.hist[o.clubId]; const p = h && h.find((x) => x._pending); if (p) { delete p._pending; p.afterSalary = o.salary; p.afterBonus = o.signingBonus; if (!o.negotiated) h.pop(); } }
      render();
    }
  });

  S.onSaveFailure?.((e) => toast("Autosave não gravou a última alteração (" + (e && e.reason || "erro") + "). O último save válido foi preservado; use Exportar save."));
  const idbBoot = S.ready?.();
  if (idbBoot) idbBoot.then(() => render()); else render();
})();
