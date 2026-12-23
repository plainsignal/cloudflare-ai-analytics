// PlainSignal AI and LLM bot tracking for Cloudflare Workers.
//
// The Worker sits in front of your website. Every request goes to your site as
// before, and the response comes back unchanged. When the visitor is a known AI
// or search bot, the Worker also sends a page view to PlainSignal, in the
// background, so the bot never waits for it.
//
// Settings (Worker > Settings > Variables and Secrets):
// - PLAINSIGNAL_DOMAIN_ID   your website's Domain id, from its settings page
// - PLAINSIGNAL_BOT_TOKEN   your website's bot token, from the same page (a secret)

const BOT_PATTERNS = /(GPTBot|ChatGPT-User|OAI-SearchBot|Amazonbot|Applebot-Extended|Applebot|archive\.org_bot|adidxbot|MicrosoftPreview|bingbot|Bytespider|ClaudeBot|Claude-User|Claude-SearchBot|DuckAssistBot|DuckDuckBot|Googlebot-Image|Googlebot-Video|Googlebot-News|Googlebot|Storebot-Google|Google-InspectionTool|GoogleOther-Image|GoogleOther-Video|GoogleOther|Google-CloudVertexBot|Google-Extended|Google-Agent|APIs-Google|AdsBot-Google-Mobile|AdsBot-Google|Mediapartners-Google|Google-Safety|FeedFetcher-Google|GoogleProducer|Google-Read-Aloud|Google-Site-Verification|facebookexternalhit|facebookcatalog|meta-externalagent|meta-externalfetcher|MistralAI-User|PerplexityBot|Perplexity-User|PetalBot|ProRateInc|Timpibot|YandexBot|CCBot|LinkedInBot|Yahoo!\sSlurp|Claude-Agent|OAI-AdsBot|Google-GeminiNotebook|Google-NotebookLM|Google-Gemini-CLI|meta-webindexer|Amzn-SearchBot|Amzn-User|NovaAct|MistralAI-Index|MistralAI-Training|Mistral-Vibe|KimiBot|Kimi-SearchBot|Kimi-User|ExaSearchBot|ExaUser|grok-agent|QwenCode|YouBot|BingPreview)/i

const DOMAIN_ID = /^[0-9A-Za-z]{11}$/

export default {
  async fetch(request, env, ctx) {
    const response = await fetch(request)

    const userAgent = request.headers.get('user-agent') || ''
    if (BOT_PATTERNS.test(userAgent)) {
      ctx.waitUntil(track(request, env, userAgent))
    }

    return response
  }
}

async function track(request, env, userAgent) {
  const domainID = (env.PLAINSIGNAL_DOMAIN_ID || '').trim()
  const botToken = (env.PLAINSIGNAL_BOT_TOKEN || '').trim()
  if (!DOMAIN_ID.test(domainID) || botToken === '') {
    console.error('PlainSignal: set PLAINSIGNAL_DOMAIN_ID (11 characters) and the PLAINSIGNAL_BOT_TOKEN secret')
    return
  }

  try {
    const { headers, cf } = request
    const url = new URL(request.url)
    const params = url.searchParams

    let referrerDomain = ''
    let referrerPath = ''
    const referrer = headers.get('referer') // the header really is spelled this way
    if (referrer) {
      try {
        const ref = new URL(referrer)
        referrerDomain = ref.hostname
        referrerPath = ref.pathname
      } catch {
        // an invalid referrer is left out
      }
    }

    const payload = {
      b: {
        d: { a: userAgent, z: cf?.timezone },
        l: { c: cf?.country },
        s: {
          us: params.get('utm_source') || params.get('source'),
          um: params.get('utm_medium'),
          uc: params.get('utm_campaign'),
          ut: params.get('utm_term'),
          uo: params.get('utm_content'),
          ur: params.get('ref'),
          rd: referrerDomain,
          rp: referrerPath
        },
        p: { p: url.pathname },
        ci: (headers.get('cf-connecting-ip') || '') + userAgent + (headers.get('sec-ch-ua') || '')
      }
    }

    const res = await fetch('https://eu.plainsignal.com/s/' + domainID + '/19', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + botToken
      },
      body: JSON.stringify(payload)
    })
    if (!res.ok) {
      // 401: the token is wrong or expired; 403: it belongs to another website
      console.error('PlainSignal: bot page view refused with status', res.status)
    }
  } catch (error) {
    console.error('PlainSignal: could not send the bot page view', error)
  }
}
