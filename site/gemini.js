/* Optional general education. Only fixed public topics and reference notes leave the browser. */
(() => {
  'use strict';
  const topics = {
    sleep: { label: 'Sleep', note: 'A regular sleep schedule and a comfortable bedroom may help sleep, and persistent sleep problems are worth discussing with a clinician', url: 'https://www.nhs.uk/every-mind-matters/mental-health-issues/sleep/' },
    mood: { label: 'Mood', note: 'Mood can change over time, and if low mood persists or affects daily life, speak with a health professional', url: 'https://www.nhs.uk/mental-health/' },
    energy: { label: 'Energy', note: 'Tiredness can have many causes, so seek medical advice if it persists or affects daily life', url: 'https://www.nhs.uk/symptoms/tiredness-and-fatigue/' },
    period: { label: 'Periods', note: 'Periods vary in timing and flow, so speak with a healthcare professional about changes that concern you', url: 'https://www.nhs.uk/conditions/periods/' },
  };
  let key = '';
  const models = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  function setKey(value) {
    const next = String(value || '').trim();
    if (next && (next.length < 20 || next.length > 200 || /\s/.test(next))) throw Error('Enter a valid Google API key');
    key = next;
  }
  async function guide(topic) {
    if (!key) throw Error('Add a Gemini API key in Privacy first');
    if (!Object.hasOwn(topics, topic)) throw Error('Choose a topic from the list');
    const reference = topics[topic];
    for (const model of models) {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Write a short, general educational summary based only on the reference note, combining ideas without periods and avoiding diagnosis, prescriptions or personalization, for this topic: ' + reference.label + ', with this reference note: ' + reference.note }] }],
          generationConfig: { maxOutputTokens: 800 },
        }),
      });
      if (response.status === 404) continue;
      if (!response.ok) throw Error('Gemini could not complete the request, so check the key, quota and billing settings');
      const result = await response.json();
      const rawText = result.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || '').join('').trim();
      const text = rawText?.replace(/\.\s+([A-Z])/g, (_, letter) => ', ' + letter.toLowerCase()).replace(/\.+$/, '');
      if (!text) throw Error('Gemini returned no summary, so try again');
      return { text: text.slice(0, 5000), url: reference.url, label: reference.label, model };
    }
    throw Error('The Gemini models are unavailable for this key');
  }
  window.NariAidGemini = { setKey, configured: () => Boolean(key), guide,
    topics: Object.entries(topics).map(([id, item]) => ({ id, label: item.label })) };
})();
