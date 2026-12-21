// Lancé toutes les 15 min par GitHub Actions. Publie ce qui est dû dans schedule.json (release « queue »).
// Entrée de schedule.json : { id, file, caption, at (ISO UTC), networks: ["tiktok","instagram"], done: {}, tries: {} }
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const { REPO, BUFFER_API_KEY, IG_TOKEN, IG_USER_ID, IG_TOKEN_EXPIRES_AT } = process.env;
const TAG = 'queue';
const MAX_TRIES = 3;
const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8' });
const assetUrl = (f) => `https://github.com/${REPO}/releases/download/${TAG}/${f}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Instagram -------------------------------------------------------------
async function ig(method, p, params = {}) {
  const body = new URLSearchParams({ ...params, access_token: IG_TOKEN });
  const url = `https://graph.instagram.com/v23.0/${p}`;
  const r = await (method === 'GET' ? fetch(`${url}?${body}`) : fetch(url, { method, body })).then((x) => x.json());
  if (r.error) throw new Error(`Instagram : ${r.error.message}`);
  return r;
}
async function postInstagram(item) {
  const box = await ig('POST', `${IG_USER_ID}/media`, {
    media_type: 'REELS', video_url: assetUrl(item.file), caption: item.caption, share_to_feed: 'true',
  });
  for (let i = 0; i < 60; i++) {
    await sleep(5000);
    const st = await ig('GET', box.id, { fields: 'status_code,status' });
    if (st.status_code === 'FINISHED') {
      const pub = await ig('POST', `${IG_USER_ID}/media_publish`, { creation_id: box.id });
      return (await ig('GET', pub.id, { fields: 'permalink' }).catch(() => ({}))).permalink ?? pub.id;
    }
    if (['ERROR', 'EXPIRED'].includes(st.status_code)) throw new Error(`Instagram : ${st.status}`);
  }
  throw new Error('Instagram : traitement trop long');
}

// --- TikTok par Buffer -----------------------------------------------------
async function buffer(query, variables) {
  const r = await fetch('https://api.buffer.com', {
    method: 'POST',
    headers: { Authorization: `Bearer ${BUFFER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  }).then((x) => x.json());
  if (r.errors) throw new Error(`Buffer : ${JSON.stringify(r.errors)}`);
  return r.data;
}
async function postTiktok(item) {
  const org = (await buffer('query { account { organizations { id } } }')).account.organizations[0].id;
  const ch = (await buffer('query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id service } }', { o: org }))
    .channels.find((c) => c.service === 'tiktok');
  if (!ch) throw new Error('Buffer : aucun TikTok branché');
  let asset = await fetch('https://uploads.buffer.com/uploads/url', {
    method: 'POST',
    headers: { Authorization: `Bearer ${BUFFER_API_KEY}`, 'Content-Type': 'application/json', Prefer: 'wait=30' },
    body: JSON.stringify({ url: assetUrl(item.file), metadata: { name: item.file, organizationId: org } }),
  }).then((x) => x.json());
  for (let wait = 5000; asset.status !== 'ready'; wait = Math.min(wait * 2, 60000)) {
    if (asset.status === 'failed' || !asset.id) throw new Error(`Buffer : vidéo refusée ${JSON.stringify(asset)}`);
    await sleep(wait);
    asset = (await buffer(`query($o: OrganizationId!) { assets(input: { organizationId: $o, ids: [${JSON.stringify(String(asset.id))}] }) { edges { node { id status } } } }`,
      { o: org })).assets.edges[0].node;
  }
  const d = await buffer(`mutation($i: CreatePostInput!) { createPost(input: $i) {
      ... on PostActionSuccess { post { id } } ... on MutationError { message } } }`, {
    i: {
      text: item.caption, channelId: ch.id, schedulingType: 'automatic', mode: 'shareNow',
      assets: [{ video: { id: asset.id } }],
      metadata: { tiktok: { isBrandOrganic: true, isAiGenerated: false } },
    },
  });
  if (d.createPost.message) throw new Error(`Buffer : ${d.createPost.message}`);
  return `buffer:${d.createPost.post.id}`;
}

// --- Boucle ----------------------------------------------------------------
fs.mkdirSync('/tmp/q', { recursive: true });
try { gh('release', 'download', TAG, '-R', REPO, '-p', 'schedule.json', '-D', '/tmp/q', '--clobber'); } catch {
  console.log('Pas de file d\'attente.'); process.exit(0);
}
const schedule = JSON.parse(fs.readFileSync('/tmp/q/schedule.json', 'utf8'));
const now = Date.now();
let changed = false;
const problems = [];

for (const item of schedule) {
  if (new Date(item.at).getTime() > now) continue;
  item.done ??= {}; item.tries ??= {};
  for (const net of item.networks) {
    if (item.done[net] || (item.tries[net] ?? 0) >= MAX_TRIES) continue;
    item.tries[net] = (item.tries[net] ?? 0) + 1;
    changed = true;
    try {
      item.done[net] = net === 'instagram' ? await postInstagram(item) : await postTiktok(item);
      console.log(`✅ ${item.id} → ${net} : ${item.done[net]}`);
    } catch (e) {
      item.lastError = `${net} : ${e.message}`;
      console.log(`❌ ${item.id} → ${net} (essai ${item.tries[net]}/${MAX_TRIES}) : ${e.message}`);
      if (item.tries[net] >= MAX_TRIES) problems.push(`${item.id} ${net}`);
    }
  }
  // Vidéo publiée partout (ou abandonnée) : on libère la place. TikTok/Buffer a récupéré sa copie.
  const finished = item.networks.every((n) => item.done[n] || (item.tries[n] ?? 0) >= MAX_TRIES);
  if (finished && !item.removed) {
    try { gh('release', 'delete-asset', TAG, item.file, '-R', REPO, '-y'); } catch {}
    item.removed = true;
  }
}

if (changed) {
  fs.writeFileSync('/tmp/q/schedule.json', JSON.stringify(schedule, null, 2));
  gh('release', 'upload', TAG, '/tmp/q/schedule.json', '-R', REPO, '--clobber');
}

// Alerte (échec du job = e-mail de GitHub à Jeremy) : posts abandonnés ou jeton Instagram bientôt périmé.
const daysLeft = (Number(IG_TOKEN_EXPIRES_AT) - now) / 86400000;
const dailyCheck = new Date(now).getUTCHours() === 14 && new Date(now).getUTCMinutes() < 15; // une alerte par jour max
if (daysLeft < 10 && dailyCheck) problems.push(`jeton Instagram : ${Math.floor(daysLeft)} jours restants (lancer node tools/queue.mjs secrets sur le Mac)`);
const pending = schedule.filter((i) => !i.removed).length;
console.log(`File : ${pending} vidéo(s) en attente.`);
if (problems.length) { console.error('À voir :', problems.join(' | ')); process.exit(1); }
