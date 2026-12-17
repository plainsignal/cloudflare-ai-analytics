# PlainSignal AI and LLM bot tracking for Cloudflare Workers

See which AI and search bots read your website: ChatGPT, Claude, Perplexity, Google, Bing and more. The Worker sits in front of your site. Visitors get your pages exactly as before. When a known bot visits, the Worker also sends a bot page view to [PlainSignal](https://plainsignal.com) in the background, so the bot never waits for it.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/plainsignal/cloudflare-ai-analytics)

## 1. Get your Domain id and bot token

In [PlainSignal](https://app.plainsignal.com), open your website's settings and go to **AI and LLM bot tracking**:

- copy the **Domain id**;
- click **Create token** and copy the **bot token**. It is shown only once.

The bot token lasts 5 years and can only send bot page views for this one website. Keep it on the server, as a Worker secret here. Never put it in a web page.

## 2. Deploy

Click **Deploy to Cloudflare** above. Cloudflare copies this template to your GitHub or GitLab account and asks for:

- `PLAINSIGNAL_DOMAIN_ID`: your Domain id;
- `PLAINSIGNAL_BOT_TOKEN`: your bot token, stored as a secret.

### "You must reinstall the Cloudflare GitHub App to use templates"

If Cloudflare shows this, its connection to your GitHub account needs a fresh install ([Cloudflare's guide](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/#reinstall-the-cloudflare-github-app)):

1. On GitHub, open **Settings > Applications > Installed GitHub Apps**, or your organization's settings. Next to **Cloudflare Workers and Pages**, click **Configure**, then **Uninstall**.
2. In the Cloudflare dashboard, go to **Workers & Pages > Create** and choose to import an existing Git repository.
3. Add your GitHub account, then install and authorize the app.
4. Click **Deploy to Cloudflare** again.

If other Cloudflare Pages or Workers projects build from the same GitHub account, give the app access to their repositories again at step 3: their automatic builds stop until you do. To avoid this, deploy [without the button](#without-the-button) instead.

## 3. Put the Worker in front of your website

Your website must be on Cloudflare, with its DNS records proxied (orange cloud). In the Cloudflare dashboard, open the Worker, then **Settings > Domains & Routes > Add > Route**:

- route `example.com/*`, zone `example.com`;
- also `www.example.com/*` if you use www.

Use your own domain. Only add a route, not a Custom Domain: a Custom Domain would replace your website instead of sitting in front of it.

## 4. Check it

Ask an AI assistant to read one of your pages, or send a bot request yourself:

```sh
curl -A "GPTBot/1.2" https://example.com/
```

The visit then shows under bot traffic for the website in PlainSignal. If it does not, open the Worker's **Logs**. A refused bot page view is logged with its status:

- 401: the bot token is wrong or expired;
- 403: the bot token belongs to another website.

A missing or wrong `PLAINSIGNAL_DOMAIN_ID` or `PLAINSIGNAL_BOT_TOKEN` is logged as `PlainSignal: set PLAINSIGNAL_DOMAIN_ID ...`, and nothing is sent.

## Without the button

```sh
npm install
npx wrangler secret put PLAINSIGNAL_BOT_TOKEN
npx wrangler deploy --var PLAINSIGNAL_DOMAIN_ID:YourDomainID
```

Or set `PLAINSIGNAL_DOMAIN_ID` in `wrangler.jsonc` first. Then add the route as in step 3.

## Changing the token

Create a new token on the settings page, then update the secret: **Worker > Settings > Variables and Secrets**, or `npx wrangler secret put PLAINSIGNAL_BOT_TOKEN`. One Worker serves one website. For another website, deploy the template again with that website's Domain id and token.

## Development

`npm test` runs the tests. Bot page views always go to `https://eu.plainsignal.com/s/{DomainID}/19`, with the bot token as `Authorization: Bearer`.

Apache License 2.0, see [LICENSE](LICENSE).
