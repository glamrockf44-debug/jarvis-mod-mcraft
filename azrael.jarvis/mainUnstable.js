//@ts-check
// JARVIS 9001 - a friendly helper mod for mcraft.fun (zardoy/minecraft-web-client)
// Made for Azrael. MIT licensed. No keys, no paid APIs, no heavy models.
// Everything is wrapped in try/catch so a missing API never breaks the game.

const VERSION = '1.0.1'
const LS = {
  home: 'jarvis9001.home',
  voice: 'jarvis9001.voice',
  nightAlerts: 'jarvis9001.nightAlerts',
}
const SCAN_RADIUS = 16 // blocks. Small on purpose so 4 GB Chromebooks stay smooth.
const CSS = "/* JARVIS 9001 HUD - azrael.jarvis */\n#jarvis9001-root {\n  position: fixed;\n  top: 38px;\n  right: 8px;\n  z-index: 50;\n  display: flex;\n  flex-direction: column;\n  align-items: flex-end;\n  gap: 6px;\n  pointer-events: none;\n  font-family: monospace, sans-serif;\n  max-width: min(340px, 70vw);\n}\n#jarvis9001-root .jv-badge {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  background: rgba(10, 10, 12, 0.72);\n  border: 1px solid #5a1010;\n  border-radius: 20px;\n  padding: 3px 9px 3px 4px;\n  color: #ffd2d2;\n  font-size: 11px;\n  letter-spacing: 1px;\n  pointer-events: auto;\n  cursor: pointer;\n  user-select: none;\n}\n#jarvis9001-root .jv-lens {\n  width: 22px;\n  height: 22px;\n  border-radius: 50%;\n  background: radial-gradient(circle at 50% 50%, #fff6c8 0 6%, #ff3b2f 14%, #b00000 42%, #300000 70%, #111 74%);\n  box-shadow: 0 0 6px 1px rgba(255, 40, 30, 0.55), inset 0 0 0 2px #555;\n}\n#jarvis9001-root.jv-talking .jv-lens {\n  animation: jv-pulse 0.9s ease-in-out infinite;\n}\n@keyframes jv-pulse {\n  0%, 100% { box-shadow: 0 0 5px 1px rgba(255, 40, 30, 0.5), inset 0 0 0 2px #555; filter: brightness(1); }\n  50% { box-shadow: 0 0 16px 6px rgba(255, 40, 30, 0.95), inset 0 0 0 2px #777; filter: brightness(1.45); }\n}\n#jarvis9001-root .jv-bubble {\n  background: rgba(10, 10, 12, 0.78);\n  border: 1px solid #7a1a1a;\n  border-radius: 6px;\n  color: #fff;\n  font-size: 12px;\n  line-height: 1.35;\n  padding: 6px 9px;\n  white-space: pre-wrap;\n  word-break: break-word;\n  display: none;\n}\n#jarvis9001-root .jv-bubble.jv-show { display: block; }\n#jarvis9001-root .jv-bubble b { color: #ff8a80; }\n#jarvis9001-root .jv-home {\n  display: none;\n  align-items: center;\n  gap: 6px;\n  background: rgba(10, 10, 12, 0.72);\n  border: 1px solid #5a1010;\n  border-radius: 6px;\n  color: #ffd2d2;\n  font-size: 11px;\n  padding: 3px 8px;\n}\n#jarvis9001-root .jv-home.jv-show { display: flex; }\n#jarvis9001-root .jv-arrow {\n  display: inline-block;\n  font-size: 16px;\n  color: #ff5a4f;\n  transition: transform 0.15s linear;\n}\n#jarvis9001-panel {\n  position: fixed;\n  left: 50%;\n  bottom: 70px;\n  transform: translateX(-50%);\n  z-index: 60;\n  display: none;\n  gap: 6px;\n  align-items: center;\n  background: rgba(10, 10, 12, 0.9);\n  border: 1px solid #a02020;\n  border-radius: 8px;\n  padding: 6px 8px;\n  font-family: monospace, sans-serif;\n}\n#jarvis9001-panel.jv-show { display: flex; }\n#jarvis9001-panel span { color: #ff6b5f; font-size: 12px; }\n#jarvis9001-panel input {\n  width: min(320px, 60vw);\n  background: #1b1b1f;\n  color: #fff;\n  border: 1px solid #555;\n  border-radius: 4px;\n  padding: 4px 6px;\n  font-family: inherit;\n  font-size: 12px;\n  outline: none;\n}\n"

const state = {
  root: null, bubble: null, homeRow: null, arrow: null, homeText: null,
  panel: null, input: null,
  bot: null, origChat: null,
  timers: [], listeners: [],
  hideTimer: null, talkTimer: null,
  lastNightWarnDay: -1, lastLowHealthWarn: 0,
  prevPreventEscape: undefined,
  errors: 0,
}

const safe = (fn, fallback = undefined) => {
  try { return fn() } catch (e) { state.errors++; try { console.warn('[jarvis] ', e) } catch {} return fallback }
}

// ---------- storage (localStorage is proxied by the client, our keys are allowed) ----------
const lsGet = (k, def = null) => safe(() => { const v = window.localStorage.getItem(k); return v === null ? def : v }, def)
const lsSet = (k, v) => safe(() => window.localStorage.setItem(k, v))
const lsDel = (k) => safe(() => window.localStorage.removeItem(k))

// ---------- HUD ----------
function ensureHud () {
  if (state.root && document.body.contains(state.root)) return
  safe(() => {
    if (!document.getElementById('jarvis9001-style')) {
      const st = document.createElement('style')
      st.id = 'jarvis9001-style'
      st.textContent = CSS
      document.head.appendChild(st)
    }
    const root = document.createElement('div')
    root.id = 'jarvis9001-root'
    root.innerHTML = `
      <div class="jv-badge" title="JARVIS 9001 - click or press J to ask"><div class="jv-lens"></div><span>JARVIS 9001</span></div>
      <div class="jv-bubble"></div>
      <div class="jv-home"><span class="jv-arrow">&#x2191;</span><span class="jv-home-text"></span></div>`
    document.body.appendChild(root)
    state.root = root
    state.bubble = root.querySelector('.jv-bubble')
    state.homeRow = root.querySelector('.jv-home')
    state.arrow = root.querySelector('.jv-arrow')
    state.homeText = root.querySelector('.jv-home-text')
    root.querySelector('.jv-badge').addEventListener('click', () => openPanel())

    const panel = document.createElement('div')
    panel.id = 'jarvis9001-panel'
    panel.innerHTML = '<span>JARVIS&gt;</span><input type="text" maxlength="120" placeholder="ask me something... (Esc to close)" spellcheck="false">'
    document.body.appendChild(panel)
    state.panel = panel
    state.input = panel.querySelector('input')
  })
}

function removeHud () {
  safe(() => { state.root?.remove(); state.panel?.remove(); document.getElementById('jarvis9001-style')?.remove() })
  state.root = state.panel = null
}

function escapeHtml (s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function say (text, { speak = true, ms } = {}) {
  ensureHud()
  safe(() => {
    const plain = String(text)
    state.bubble.innerHTML = '<b>JARVIS:</b> ' + escapeHtml(plain)
    state.bubble.classList.add('jv-show')
    state.root.classList.add('jv-talking')
    const showMs = ms ?? Math.min(20000, 4000 + plain.length * 60)
    clearTimeout(state.hideTimer)
    clearTimeout(state.talkTimer)
    state.hideTimer = setTimeout(() => safe(() => state.bubble.classList.remove('jv-show')), showMs)
    state.talkTimer = setTimeout(() => safe(() => state.root.classList.remove('jv-talking')), Math.min(showMs, 1500 + plain.length * 45))
    if (speak) speakOut(plain)
    try { console.log('[jarvis] ' + plain) } catch {}
  })
}

function speakOut (text) {
  safe(() => {
    if (lsGet(LS.voice) !== 'on') return
    const synth = window.speechSynthesis
    if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return
    synth.cancel()
    const u = new window.SpeechSynthesisUtterance(String(text).slice(0, 300))
    u.rate = 1.05
    u.pitch = 0.8
    u.onstart = () => safe(() => state.root.classList.add('jv-talking'))
    u.onend = () => safe(() => state.root.classList.remove('jv-talking'))
    synth.speak(u)
  })
}

// ---------- game helpers ----------
const getBot = () => safe(() => (globalThis.bot && globalThis.bot.entity) ? globalThis.bot : null, null)
const pos = (bot) => bot.entity.position
const fmt = (n) => Math.floor(n)
const registry = (bot) => safe(() => bot.registry || globalThis.loadedData, null)

function compass (yawOrDx, dz) {
  // direction name from a delta (dx, dz). North is -Z, East is +X.
  const ang = Math.atan2(yawOrDx, -dz) // 0 = north, +90deg = east
  const names = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
  let deg = ang * 180 / Math.PI
  if (deg < 0) deg += 360
  return names[Math.round(deg / 45) % 8]
}

function facingName (bot) {
  // mineflayer yaw: 0 looks north (-Z), increases counter-clockwise (toward west)
  const yaw = bot.entity.yaw
  return compass(-Math.sin(yaw), -Math.cos(yaw))
}

function coordsAnswer (bot) {
  const p = pos(bot)
  return `You are at X ${fmt(p.x)}, Y ${fmt(p.y)}, Z ${fmt(p.z)}, facing ${facingName(bot)}.`
}

function biomeAnswer (bot) {
  const name = safe(() => {
    const b = bot.blockAt(pos(bot).floored ? pos(bot).floored() : pos(bot))
    return b?.biome?.displayName || b?.biome?.name
  }, null)
  if (!name || name === 'void') return 'My biome sensor is fuzzy here. I could not read the biome.'
  return `You are in the ${String(name).replace(/_/g, ' ')} biome.`
}

function timeInfo (bot) {
  const t = safe(() => bot.time.timeOfDay, null)
  if (typeof t !== 'number') return null
  // 24000 ticks = 20 minutes. Monsters spawn from ~13000 to ~23000.
  const isNight = t >= 13000 && t < 23000
  const toNight = isNight ? 0 : (t < 13000 ? 13000 - t : 24000 - t + 13000)
  const toDay = isNight ? 23000 - t : 0
  const hours = Math.floor(((t / 1000) + 6) % 24)
  const mins = Math.floor((t % 1000) * 60 / 1000)
  const clock = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
  return { t, isNight, toNight, toDay, clock }
}

const ticksToWords = (ticks) => {
  const s = Math.round(ticks / 20)
  if (s < 60) return `${s} seconds`
  const m = Math.floor(s / 60)
  return `${m} minute${m === 1 ? '' : 's'}${s % 60 >= 30 ? ' and a half' : ''}`
}

function timeAnswer (bot) {
  const i = timeInfo(bot)
  if (!i) return 'My clock is not working right now.'
  if (i.isNight) return `It is ${i.clock} and it is NIGHT. Sunrise in about ${ticksToWords(i.toDay)}. Stay safe!`
  return `It is ${i.clock} (daytime). Night comes in about ${ticksToWords(i.toNight)}.`
}

function healthAnswer (bot) {
  const hp = safe(() => bot.health, null)
  const food = safe(() => bot.food, null)
  if (hp == null) return 'I cannot read your health right now.'
  const hearts = (hp / 2).toFixed(1).replace(/\.0$/, '')
  const drums = food == null ? '?' : (food / 2).toFixed(1).replace(/\.0$/, '')
  let tip = ''
  if (hp <= 6) tip = ' Low health! Back away and eat something.'
  else if (food != null && food <= 6) tip = ' You are hungry. Time for a snack!'
  else tip = ' Looking good!'
  return `Health: ${hearts}/10 hearts. Food: ${drums}/10.${tip}`
}

function lookingAtAnswer (bot) {
  const block = safe(() => bot.mouse?.cursorBlock, null) || safe(() => bot.blockAtCursor ? bot.blockAtCursor(5) : null, null)
  const ent = safe(() => bot.entityAtCursor ? bot.entityAtCursor(5) : null, null)
  if (ent) return `You are looking at a ${ent.displayName || ent.name || 'creature'}.`
  if (!block || block.name === 'air') return 'You are looking at... air. Nothing close by.'
  const p = block.position
  return `That is ${block.displayName || block.name} at X ${p.x}, Y ${p.y}, Z ${p.z}.`
}

function nearbyMobs (bot, radius = 24) {
  const me = pos(bot)
  return safe(() => Object.values(bot.entities || {})
    .filter(e => e && e !== bot.entity && e.position && (e.type === 'hostile' || e.type === 'mob' || e.type === 'animal' || e.type === 'passive' || e.type === 'water_creature' || e.type === 'ambient'))
    .map(e => ({ name: e.displayName || e.name || 'mob', hostile: e.type === 'hostile', d: e.position.distanceTo(me) }))
    .filter(e => e.d <= radius)
    .sort((a, b) => a.d - b.d), [])
}

function mobsAnswer (bot) {
  const list = nearbyMobs(bot)
  if (!list.length) return 'No mobs within 24 blocks. All quiet.'
  const hostile = list.filter(m => m.hostile)
  const top = list.slice(0, 6).map(m => `${m.name} (${fmt(m.d)}m)`).join(', ')
  return (hostile.length ? `Careful! ${hostile.length} hostile nearby. ` : 'Only friendly mobs nearby. ') + top
}

// ---------- home ----------
function getHome () {
  const raw = lsGet(LS.home)
  if (!raw) return null
  return safe(() => { const h = JSON.parse(raw); return (typeof h.x === 'number' && typeof h.z === 'number') ? h : null }, null)
}

function setHome (bot) {
  const p = pos(bot)
  const h = { x: fmt(p.x), y: fmt(p.y), z: fmt(p.z), dim: safe(() => bot.game.dimension, '') || '' }
  lsSet(LS.home, JSON.stringify(h))
  updateHomeArrow()
  return `Home saved at X ${h.x}, Y ${h.y}, Z ${h.z}. Say "jarvis home" to find your way back.`
}

function homeAnswer (bot) {
  const h = getHome()
  if (!h) return 'You have not set a home yet. Stand at home and say "jarvis set home".'
  const p = pos(bot)
  const dx = h.x + 0.5 - p.x
  const dz = h.z + 0.5 - p.z
  const dist = Math.sqrt(dx * dx + dz * dz)
  state.showHomeUntil = Date.now() + 60000
  updateHomeArrow()
  if (dist < 3) return 'You are home! Welcome back.'
  const dy = h.y - fmt(p.y)
  const up = dy > 3 ? ` It is ${dy} blocks up.` : dy < -3 ? ` It is ${-dy} blocks down.` : ''
  return `Home is ${fmt(dist)} blocks ${compass(dx, dz)} of you (X ${h.x}, Z ${h.z}). Follow the red arrow!${up}`
}

function updateHomeArrow () {
  safe(() => {
    const bot = getBot()
    const h = getHome()
    if (!bot || !h || !state.homeRow || !(state.showHomeUntil > Date.now())) {
      state.homeRow?.classList.remove('jv-show')
      return
    }
    const p = pos(bot)
    const dx = h.x + 0.5 - p.x
    const dz = h.z + 0.5 - p.z
    const dist = Math.sqrt(dx * dx + dz * dz)
    // target yaw in mineflayer convention, relative to where we look
    const targetYaw = Math.atan2(-dx, -dz)
    let rel = targetYaw - bot.entity.yaw
    rel = Math.atan2(Math.sin(rel), Math.cos(rel)) // -pi..pi, positive = to the left
    const deg = -rel * 180 / Math.PI // CSS rotate: positive = clockwise = to the right
    state.arrow.style.transform = `rotate(${deg.toFixed(0)}deg)`
    state.homeText.textContent = dist < 3 ? 'Home!' : `Home ${fmt(dist)}m`
    state.homeRow.classList.add('jv-show')
  })
}

// ---------- scan ----------
const ORE_NAMES = [
  'diamond_ore', 'deepslate_diamond_ore', 'emerald_ore', 'deepslate_emerald_ore', 'gold_ore', 'deepslate_gold_ore',
  'iron_ore', 'deepslate_iron_ore', 'copper_ore', 'deepslate_copper_ore', 'redstone_ore', 'deepslate_redstone_ore', 'lit_redstone_ore',
  'lapis_ore', 'deepslate_lapis_ore', 'coal_ore', 'deepslate_coal_ore', 'nether_gold_ore', 'nether_quartz_ore', 'quartz_ore', 'ancient_debris',
  'chest', 'spawner', 'mob_spawner', 'obsidian', 'lava', 'amethyst_block',
]

function scanAnswer (bot) {
  const reg = registry(bot)
  const byName = safe(() => reg.blocksByName, null)
  if (!byName || typeof bot.findBlocks !== 'function') return 'My scanner is not available in this world.'
  const ids = ORE_NAMES.map(n => byName[n]?.id).filter(id => typeof id === 'number')
  if (!ids.length) return 'My scanner does not know the blocks in this version.'
  const found = safe(() => bot.findBlocks({ matching: ids, maxDistance: SCAN_RADIUS, count: 300 }), null)
  if (!found) return 'Scan failed. Try again in a moment.'
  if (!found.length) return `Scan done: nothing special within ${SCAN_RADIUS} blocks. Try digging deeper!`
  const me = pos(bot)
  const groups = {}
  for (const p of found) {
    const b = safe(() => bot.blockAt(p), null)
    if (!b) continue
    const key = b.displayName || b.name
    const d = p.distanceTo ? p.distanceTo(me) : 0
    const g = groups[key] ??= { n: 0, d: Infinity, p }
    g.n++
    if (d < g.d) { g.d = d; g.p = p }
  }
  const order = (name) => { const i = ORE_NAMES.findIndex(o => name.toLowerCase().replace(/ /g, '_').includes(o.replace('deepslate_', ''))); return i < 0 ? 99 : i }
  const parts = Object.entries(groups).sort((a, b) => order(a[0]) - order(b[0])).slice(0, 7)
    .map(([name, g]) => `${name} x${g.n} (nearest ${fmt(g.d)}m${g.p.y != null ? `, Y ${g.p.y}` : ''})`)
  return `Scan (${SCAN_RADIUS} blocks): ` + parts.join('; ')
}

// ---------- Wikipedia (simple English first, family-friendly filter) ----------
const BLOCKED = /\b(sex\w*|porn\w*|nud(e|ity)|naked|xxx|erotic\w*|fetish\w*|hentai|onlyfans|strip(per|club)|prostitut\w*|rape\w*|suicid\w*|self[- ]?harm|murder\w*|gore|torture\w*|terroris\w*|massacre|genocide|drug\w*|cocaine|heroin|meth(amphetamine)?|marijuana|cannabis|alcohol\w*|vodka|whiskey|beer|wine|cigarette\w*|vap(e|ing)|gambl\w*|casino|nazi\w*|kkk|slur\w*|fuck\w*|shit\w*|bitch\w*|dick|cock|pussy|ass(hole)?|bastard|damn|kill(ing|er)? (myself|yourself|people))\b/i

const cleanQuestion = (q) => q.replace(/[?!.]+$/g, '').replace(/^(please\s+)?(can you\s+)?(tell me (about|what)|what('?s| is| are| was| were)|who('?s| is| was| are)|where('?s| is)|define|explain|search( for)?|look up|wiki(pedia)?)\s+/i, '').replace(/^(a|an|the)\s+/i, '').trim()

async function fetchJson (url, ms = 7000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : null
  try {
    const r = await fetch(url, { signal: ctl?.signal, headers: { Accept: 'application/json' } })
    if (!r.ok) return null
    return await r.json()
  } finally { if (t) clearTimeout(t) }
}

async function wikiAnswer (question) {
  const topic = cleanQuestion(question)
  if (!topic) return 'Ask me something! Try "jarvis help".'
  if (BLOCKED.test(topic)) return "That's not something I can look up. Let's ask about something else! Try a grown-up you trust for that one."
  for (const host of ['simple.wikipedia.org', 'en.wikipedia.org']) {
    try {
      const search = await fetchJson(`https://${host}/w/api.php?action=opensearch&format=json&limit=1&namespace=0&origin=*&search=${encodeURIComponent(topic)}`)
      const title = search?.[1]?.[0]
      if (!title) continue
      if (BLOCKED.test(title)) return "I found something, but it's not for this HUD. Let's ask about something else!"
      const sum = await fetchJson(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
      if (!sum || sum.type === 'disambiguation' || !sum.extract) continue
      let text = String(sum.extract)
      // keep it short: first two sentences, max 280 chars
      const sentences = text.match(/[^.!?]+[.!?]+/g) || [text]
      text = sentences.slice(0, 2).join('').trim()
      if (text.length > 280) text = text.slice(0, 277).replace(/\s+\S*$/, '') + '...'
      if (BLOCKED.test(text) || BLOCKED.test(sum.description || '')) return "I found something, but it's not for this HUD. Let's ask about something else!"
      return `${sum.title}: ${text} (Wikipedia)`
    } catch (e) { /* try next host */ }
  }
  return `I couldn't find "${topic}". Maybe the internet is off, or try different words.`
}

// ---------- jokes (kid-safe) ----------
const JOKES = [
  'Why did the creeper cross the road? To get to the other SSSSide!',
  'What is a skeleton\'s least favorite room? The living room.',
  'Why are pigs bad drivers? They always hog the road.',
  'How does Steve stay fit? He runs around the block.',
  'What do you call a sleeping cow? A bulldozer.',
]

// ---------- command router ----------
const HELP = [
  'Commands (type in chat or press J):',
  'jarvis where - your coordinates',
  'jarvis biome / time / health',
  'jarvis look - what block you are looking at',
  'jarvis mobs - who is nearby',
  'jarvis set home / jarvis home',
  'jarvis night - when night comes (+ alerts on/off)',
  'jarvis scan - ores near you',
  'jarvis voice on / voice off',
  'jarvis joke',
  'jarvis <any question> - asks Wikipedia',
].join('\n')

async function answer (raw) {
  const q = String(raw || '').trim().replace(/^jarvis[,:!]?\s*/i, '').trim()
  const lower = q.toLowerCase()
  const bot = getBot()
  const needBot = (fn) => bot ? fn(bot) : 'Join a world first, then ask me again!'

  if (!q || /^(help|commands|\?)$/.test(lower)) return HELP
  if (/^(hi|hello|hey|yo|sup)\b/.test(lower)) return `Hello! JARVIS 9001 online, version ${VERSION}. Say "jarvis help" to see what I can do.`
  if (/^voice\s+on\b/.test(lower)) { lsSet(LS.voice, 'on'); return 'Voice on. I will talk out loud now.' }
  if (/^voice\s+off\b/.test(lower)) { lsSet(LS.voice, 'off'); safe(() => window.speechSynthesis?.cancel()); return 'Voice off. Text only.' }
  if (/^(set|save)\s+home\b|^sethome\b/.test(lower)) return needBot(setHome)
  if (/^(clear|delete|forget)\s+home\b/.test(lower)) { lsDel(LS.home); updateHomeArrow(); return 'Home forgotten.' }
  if (/^(home|go home|where('?s| is) (my )?home|how (do i )?get home|way home)\b/.test(lower)) return needBot(homeAnswer)
  if (/^night\s+off\b/.test(lower)) { lsSet(LS.nightAlerts, 'off'); return 'Night alerts off.' }
  if (/^night(\s+on)?\b/.test(lower)) { lsSet(LS.nightAlerts, 'on'); return needBot(timeAnswer) + ' Night alerts are ON (say "jarvis night off" to stop).' }
  if (/^scan\b|\bores?\b.*(near|around)|find (ores|diamonds)/.test(lower)) return needBot(scanAnswer)
  if (/^(where|coords?|coordinates|position|location|xyz)\b|where am i/.test(lower)) return needBot(coordsAnswer)
  if (/\bbiome\b/.test(lower)) return needBot(biomeAnswer)
  if (/^(time|clock|day|is it (day|night))\b|what time/.test(lower)) return needBot(timeAnswer)
  if (/\b(health|hearts?|hp|food|hungry|hunger|status)\b/.test(lower)) return needBot(healthAnswer)
  if (/\b(look(ing)?|block)\b/.test(lower) && /\b(at|this|what)\b|^look$|^block$/.test(lower)) return needBot(lookingAtAnswer)
  if (/\b(mobs?|monsters?|enemies|nearby|danger|animals?)\b/.test(lower)) return needBot(mobsAnswer)
  if (/\bjoke\b/.test(lower)) return JOKES[Math.floor(Math.random() * JOKES.length)]
  if (/^(thanks|thank you|thx)\b/.test(lower)) return 'Anytime, Commander.'
  say('Searching the archives...', { speak: false, ms: 8000 })
  return await wikiAnswer(q)
}

async function handle (raw) {
  try {
    const text = await answer(raw)
    say(text)
  } catch (e) {
    state.errors++
    say('Oops, my circuits glitched. Try again!')
    try { console.warn('[jarvis] ', e) } catch {}
  }
}

// ---------- panel (J key) ----------
function isTypingTarget (el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

function setReactInputValue (input, value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
  if (setter) setter.call(input, value); else input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

// J opens the game's own chat with "jarvis " already typed (best: the game handles mouse + keys).
// If that is not possible, fall back to JARVIS's own little panel.
function openPanel () {
  const opened = safe(() => {
    if (typeof globalThis.showModal !== 'function' || !getBot()) return false
    globalThis.showModal({ reactType: 'chat' })
    let tries = 0
    const fill = () => safe(() => {
      const input = document.getElementById('chatinput')
      if (input) {
        setReactInputValue(input, 'jarvis ')
        input.focus()
        try { input.setSelectionRange(7, 7) } catch {}
      } else if (tries++ < 20) setTimeout(fill, 25)
    })
    setTimeout(fill, 20)
    return true
  }, false)
  if (!opened) openOwnPanel()
}

function openOwnPanel () {
  safe(() => {
    ensureHud()
    if (!state.panel || state.panel.classList.contains('jv-show')) return
    const av = globalThis.appViewer
    if (av?.rendererState) { state.prevPreventEscape = av.rendererState.preventEscapeMenu; av.rendererState.preventEscapeMenu = true }
    if (document.pointerLockElement) document.exitPointerLock?.()
    state.panel.classList.add('jv-show')
    state.input.value = ''
    setTimeout(() => safe(() => state.input.focus()), 30)
  })
}

function closePanel () {
  safe(() => {
    if (!state.panel) return
    state.panel.classList.remove('jv-show')
    state.input.blur()
    const av = globalThis.appViewer
    setTimeout(() => safe(() => { if (av?.rendererState) av.rendererState.preventEscapeMenu = state.prevPreventEscape ?? false }), 150)
  })
}

const panelOpen = () => !!state.panel?.classList.contains('jv-show')

function onKeyCapture (e) {
  safe(() => {
    if (panelOpen()) {
      // keep game controls from seeing keys while we type
      if (e.target === state.input || e.key === 'Escape') {
        e.stopImmediatePropagation()
        if (e.key === 'Escape') { e.preventDefault(); closePanel() }
        else if (e.key === 'Enter') {
          e.preventDefault()
          const v = state.input.value
          closePanel()
          if (v.trim()) void handle(v)
        }
      }
      return
    }
    if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (isTypingTarget(document.activeElement) || isTypingTarget(e.target)) return
    const modals = safe(() => globalThis.activeModalStack?.length ?? 0, 0)
    if (modals > 0) return
    if (!getBot()) return
    e.preventDefault()
    e.stopImmediatePropagation()
    openPanel()
  })
}

// ---------- chat hook ----------
function hookBot (bot) {
  if (!bot || state.bot === bot) return
  unhookBot()
  state.bot = bot
  safe(() => {
    if (typeof bot.chat !== 'function' || bot.chat.__jarvis) return
    const orig = bot.chat
    state.origChat = orig
    const wrapped = function (message, ...rest) {
      try {
        if (typeof message === 'string' && /^\s*jarvis\b/i.test(message)) { void handle(message); return }
      } catch {}
      return orig.call(this, message, ...rest)
    }
    wrapped.__jarvis = true
    bot.chat = wrapped
  })
  safe(() => {
    const onEnd = () => safe(() => { if (state.bot === bot) { state.bot = null; state.origChat = null } state.homeRow?.classList.remove('jv-show') })
    bot.on('end', onEnd)
    const onHealth = () => safe(() => {
      if (typeof bot.health === 'number' && bot.health > 0 && bot.health <= 6 && Date.now() - state.lastLowHealthWarn > 30000) {
        state.lastLowHealthWarn = Date.now()
        say(`Warning! Health low: ${(bot.health / 2).toFixed(1).replace(/\.0$/, '')} hearts. Retreat and eat!`)
      }
    })
    bot.on('health', onHealth)
    state.listeners.push(() => safe(() => { bot.removeListener('end', onEnd); bot.removeListener('health', onHealth) }))
  })
}

function unhookBot () {
  for (const off of state.listeners.splice(0)) off()
  safe(() => { if (state.bot && state.origChat && state.bot.chat?.__jarvis) state.bot.chat = state.origChat })
  state.bot = null
  state.origChat = null
}

function tick () {
  safe(() => {
    const bot = getBot()
    if (!bot) return
    if (state.bot !== bot) { hookBot(bot); ensureHud(); say('JARVIS 9001 online. Say "jarvis help" or press J.', { speak: false, ms: 6000 }) }
    updateHomeArrow()
    if (lsGet(LS.nightAlerts, 'on') !== 'off') {
      const i = timeInfo(bot)
      const day = safe(() => Math.floor(bot.time.age / 24000), 0)
      if (i && !i.isNight && i.t >= 11500 && i.t < 13000 && state.lastNightWarnDay !== day) {
        state.lastNightWarnDay = day
        say(`Heads up! Night in about ${ticksToWords(i.toNight)}. Find shelter or a bed.`)
      }
    }
  })
}

// ---------- mod entry ----------
export default (mod) => {
  try {
    ensureHud()
    window.addEventListener('keydown', onKeyCapture, true)
    state.timers.push(setInterval(tick, 1000))
    safe(() => globalThis.customEvents?.on?.('gameLoaded', tick))
    tick()
    globalThis.jarvis9001 = { ask: handle, answer, version: VERSION, errors: () => state.errors }
  } catch (e) {
    try { console.warn('[jarvis] failed to start', e) } catch {}
  }
}

// called by the Mods screen when you disable the mod
export const deactivate = () => {
  safe(() => {
    window.removeEventListener('keydown', onKeyCapture, true)
    for (const t of state.timers.splice(0)) clearInterval(t)
    safe(() => globalThis.customEvents?.removeListener?.('gameLoaded', tick))
    unhookBot()
    removeHud()
    delete globalThis.jarvis9001
  })
}
