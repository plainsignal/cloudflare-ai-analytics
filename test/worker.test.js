import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import worker from '../src/index.js'

let calls
let waits
let plainsignalStatus

beforeEach(() => {
  calls = []
  waits = []
  plainsignalStatus = 202
  globalThis.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url
    calls.push({ url, init })
    if (url.startsWith('https://eu.plainsignal.com/')) {
      return new Response('', { status: plainsignalStatus })
    }
    return new Response('the site', { status: 200, headers: { 'x-origin': 'yes' } })
  }
})

const env = { PLAINSIGNAL_DOMAIN_ID: '0000000001C', PLAINSIGNAL_BOT_TOKEN: 'tok.en.value' }
const ctx = { waitUntil: (p) => waits.push(p) }

function req(ua, extra = {}) {
  const r = new Request('https://www.example.com/blog/post?utm_source=chat&ref=x', {
    headers: { 'user-agent': ua, referer: 'https://chatgpt.com/c/abc', 'cf-connecting-ip': '203.0.113.7', ...extra }
  })
  Object.defineProperty(r, 'cf', { value: { country: 'DE', timezone: 'Europe/Berlin' } })
  return r
}

test('a person gets the site and nothing is sent', async () => {
  const res = await worker.fetch(req('Mozilla/5.0 Firefox/140'), env, ctx)
  assert.equal(await res.text(), 'the site')
  assert.equal(waits.length, 0)
  assert.equal(calls.length, 1)
})

test('a bot gets the site unchanged and a bot page view is sent in the background', async () => {
  const res = await worker.fetch(req('Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)'), env, ctx)
  assert.equal(res.headers.get('x-origin'), 'yes')
  assert.equal(await res.text(), 'the site')
  assert.equal(waits.length, 1)
  await Promise.all(waits)

  const sent = calls.find((c) => c.url.startsWith('https://eu.plainsignal.com/'))
  assert.equal(sent.url, 'https://eu.plainsignal.com/s/0000000001C/19')
  assert.equal(sent.init.method, 'POST')
  assert.equal(sent.init.headers.Authorization, 'Bearer tok.en.value')
  const body = JSON.parse(sent.init.body)
  assert.equal(body.b.p.p, '/blog/post')
  assert.equal(body.b.s.us, 'chat')
  assert.equal(body.b.s.ur, 'x')
  assert.equal(body.b.s.rd, 'chatgpt.com')
  assert.equal(body.b.s.rp, '/c/abc')
  assert.equal(body.b.l.c, 'DE')
  assert.equal(body.b.d.z, 'Europe/Berlin')
  assert.match(body.b.ci, /^203\.0\.113\.7Mozilla/)
})

test('Google-Agent is tracked, on mobile and desktop', async () => {
  // User agents from https://developers.google.com/crawling/docs/crawlers-fetchers/google-user-triggered-fetchers#google-agent
  for (const ua of [
    'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/W.X.Y.Z Mobile Safari/537.36 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko; compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent) Chrome/W.X.Y.Z Safari/537.36'
  ]) {
    calls = []
    waits = []
    const res = await worker.fetch(req(ua), env, ctx)
    assert.equal(await res.text(), 'the site')
    assert.equal(waits.length, 1, ua)
    await Promise.all(waits)
    const sent = calls.find((c) => c.url.startsWith('https://eu.plainsignal.com/'))
    assert.equal(sent?.url, 'https://eu.plainsignal.com/s/0000000001C/19', ua)
  }
})

// Current AI agents and crawlers, with the user agent each vendor publishes
// where there is one. Many also name Chrome.
const AI_USER_AGENTS = {
  'Claude-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-Agent/1.0) Chrome/154.0.0.0 Safari/537.36',
  'OAI-AdsBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-AdsBot/1.0; +https://openai.com/adsbot',
  'Google-GeminiNotebook': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36 (compatible; Google-GeminiNotebook; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-gemininotebook)',
  'Google-NotebookLM': 'Google-NotebookLM',
  'Google-Gemini-CLI': 'Mozilla/5.0 (compatible; Google-Gemini-CLI/1.0; +https://github.com/google-gemini/gemini-cli)',
  'Google-CloudVertexBot': 'Google-CloudVertexBot',
  'meta-webindexer': 'meta-webindexer/1.1 (+/documentation/sharing/webmasters/web-crawlers)',
  'Amzn-SearchBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amzn-SearchBot/0.1) Chrome/W.X.Y.Z Safari/537.36',
  'Amzn-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Amzn-User/0.1) Chrome/W.X.Y.Z Safari/537.36',
  NovaAct: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Agent-NovaAct/0.9',
  'MistralAI-Index': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; MistralAI-Index/1.0; +https://docs.mistral.ai/robots)',
  'MistralAI-Training': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; MistralAI-Training/1.0; +https://docs.mistral.ai/robots)',
  'Mistral-Vibe': 'Mistral-Vibe/2.0.0 (user-initiated fetch)',
  KimiBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; KimiBot/1.0; +https://www.kimi.com/policies/kimi-crawlers',
  'Kimi-SearchBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Kimi-SearchBot/1.0; +https://www.kimi.com/policies/kimi-crawlers',
  'Kimi-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Kimi-User/1.0; +https://www.kimi.com/policies/kimi-crawlers',
  ExaSearchBot: 'Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)',
  ExaUser: 'Mozilla/5.0 (compatible; ExaUser/1.0; +https://exauser.crawler.exa.ai)',
  'grok-agent': 'Mozilla/5.0 (compatible; grok-agent/1.0; +https://x.ai)',
  QwenCode: 'QwenCode/0.5.0 (linux; x64)',
  YouBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; YouBot/1.0; +https://docs.you.com/youbot; env:prod) Chrome/X.X.X.X Safari/537.36',
  BingPreview: 'Mozilla/5.0 (Windows NT 6.1; WOW64) AppleWebKit/534+ (KHTML, like Gecko) BingPreview/1.0b'
}

for (const [token, ua] of Object.entries(AI_USER_AGENTS)) {
  test(`${token} is tracked`, async () => {
    const res = await worker.fetch(req(ua), env, ctx)
    assert.equal(await res.text(), 'the site')
    assert.equal(waits.length, 1)
    await Promise.all(waits)
    const sent = calls.find((c) => c.url.startsWith('https://eu.plainsignal.com/'))
    assert.equal(sent?.url, 'https://eu.plainsignal.com/s/0000000001C/19')
    assert.equal(JSON.parse(sent.init.body).b.d.a, ua)
  })
}

test('ordinary Chrome and Safari visitors are not tracked', async () => {
  for (const ua of [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
  ]) {
    calls = []
    waits = []
    const res = await worker.fetch(req(ua), env, ctx)
    assert.equal(await res.text(), 'the site')
    assert.equal(waits.length, 0, ua)
    assert.equal(calls.length, 1, ua)
  }
})

test('missing settings send nothing and never break the site', async () => {
  for (const bad of [{}, { PLAINSIGNAL_DOMAIN_ID: 'short', PLAINSIGNAL_BOT_TOKEN: 't' }, { PLAINSIGNAL_DOMAIN_ID: '0000000001C' }]) {
    calls = []
    waits = []
    const res = await worker.fetch(req('ClaudeBot/1.0'), bad, ctx)
    assert.equal(await res.text(), 'the site')
    await Promise.all(waits)
    assert.equal(calls.length, 1, JSON.stringify(bad))
  }
})

test('a refused or failing send never breaks the site', async () => {
  plainsignalStatus = 401
  let res = await worker.fetch(req('PerplexityBot/1.0'), env, ctx)
  assert.equal(await res.text(), 'the site')
  await Promise.all(waits)

  waits = []
  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input.url
    if (url.startsWith('https://eu.plainsignal.com/')) throw new Error('network down')
    return new Response('the site')
  }
  res = await worker.fetch(req('PerplexityBot/1.0', { referer: 'not a url' }), env, ctx)
  assert.equal(await res.text(), 'the site')
  await Promise.all(waits)
})
