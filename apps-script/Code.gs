/**
 * AI Consultation — secure AI proxy (Google Apps Script)
 *
 * Script Properties (Project Settings → Script Properties):
 *   ANTHROPIC_API_KEY  = sk-ant-...            (required, never put it in the web page)
 *   ALLOWED_EMAILS     = kesor2453@gmail.com, colleague@gmail.com   (optional — default: kesor2453@gmail.com)
 *
 * Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone
 * The web page sends the doctor's Firebase sign-in token; this script checks it
 * and the e-mail allow-list before calling the AI.
 */
const FIREBASE_WEB_API_KEY = 'AIzaSyBZfvArwJSZ4lzUO0wwiXIC_xZJN8RXtes'; // public web key of project ai-consultation-5af46
const DEFAULT_ALLOWED_EMAILS = 'kesor2453@gmail.com'; // used when ALLOWED_EMAILS property is empty
const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];

function doPost(e) {
  try {
    const props = PropertiesService.getScriptProperties();
    const apiKey = props.getProperty('ANTHROPIC_API_KEY');
    if (!apiKey) return out_({ error: 'Server: ANTHROPIC_API_KEY is not set in Script Properties' });

    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // 1) Verify the Firebase sign-in token → e-mail
    const email = verifyUser_(req.idToken);
    if (!email) return out_({ error: 'Please sign in with Google first (token invalid or expired)' });

    // 2) Check the allow-list
    const allowed = (props.getProperty('ALLOWED_EMAILS') || DEFAULT_ALLOWED_EMAILS)
      .toLowerCase().split(/[,;\s]+/).filter(String);
    if (allowed.indexOf(email.toLowerCase()) < 0) return out_({ error: 'Account not allowed: ' + email });

    // 3) Call the AI
    const model = MODELS.indexOf(req.model) >= 0 ? req.model : MODELS[0];
    const prompt = String(req.prompt || '').slice(0, 60000);
    if (!prompt) return out_({ error: 'Empty prompt' });

    const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      payload: JSON.stringify({ model: model, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    const j = JSON.parse(res.getContentText() || '{}');
    if (code !== 200) return out_({ error: (j.error && j.error.message) || ('AI HTTP ' + code) });
    const text = (j.content || []).map(function (c) { return c.text || ''; }).join('');
    return out_({ text: text });
  } catch (err) {
    return out_({ error: 'Server error: ' + err });
  }
}

function doGet() {
  return ContentService.createTextOutput('AI Consultation proxy is running.');
}

function verifyUser_(idToken) {
  if (!idToken) return null;
  const cache = CacheService.getScriptCache();
  const ck = 't_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken));
  const hit = cache.get(ck);
  if (hit) return hit;
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_WEB_API_KEY, {
    method: 'post', contentType: 'application/json',
    payload: JSON.stringify({ idToken: idToken }), muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return null;
  const u = JSON.parse(r.getContentText() || '{}');
  const user = u.users && u.users[0];
  if (!user || !user.email || user.emailVerified === false) return null;
  cache.put(ck, user.email, 600);
  return user.email;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * ជំហានដាក់ key ម្តងគត់ / One-time setup:
 * 1) ដាក់ key និង Gmail ពិតនៅខាងក្រោម  2) ជ្រើស "setup" ក្បែរប៊ូតុង ▶ Run ហើយចុច Run
 * 3) ពេលបានហើយ ប្តូរ key ត្រឡប់ទៅជា 'sk-ant-PASTE-YOUR-KEY-HERE' វិញ ហើយ Save
 */
function setup() {
  PropertiesService.getScriptProperties().setProperties({
    ANTHROPIC_API_KEY: 'sk-ant-PASTE-YOUR-KEY-HERE',
    ALLOWED_EMAILS: 'kesor2453@gmail.com'
  });
  Logger.log(PropertiesService.getScriptProperties().getKeys());
}
