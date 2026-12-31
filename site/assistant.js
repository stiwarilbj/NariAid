/* Local retrieval for the Pages journal. No network requests or persistent chat history. */
(() => {
  'use strict';
  const fields = [
    ['sleep', /\b(sleep|sleeping|slept|rest|insomnia)\b/i, 'Sleep', 'hours'],
    ['mood', /\b(mood|feeling|feelings|emotions?)\b/i, 'Mood', '/ 5'],
    ['energy', /\b(energy|tired|fatigue)\b/i, 'Energy', '/ 5'],
    ['symptoms', /\b(symptoms?|cramps?|headaches?|pain|bloating)\b/i, 'Symptoms', ''],
    ['notes', /\b(notes?|journal|journaling)\b/i, 'Notes', ''],
    ['period', /\b(period|bleeding|cycle|menstrual|ovulation)\b/i, 'Period', '']
  ];
  const education = {
    sleep: 'A regular schedule and a comfortable, dark room can support sleep, so track duration and how rested you feel and speak with a clinician if sleep problems persist',
    mood: 'Mood logs can help you notice changes over time, though a single score cannot explain their cause, and a clinician can help if low mood persists or disrupts daily life',
    energy: 'Energy can vary with sleep, stress and activity, so tracking them together can help you notice patterns and a clinician can help with persistent or unexplained fatigue',
    symptoms: 'Record the timing and intensity of symptoms to describe changes to a clinician, and seek prompt care for sudden severe or worsening symptoms',
    notes: 'A short journal can help you notice patterns in daily habits, so record only details you feel comfortable storing',
    period: 'Cycle estimates can vary from month to month, and unusually heavy or persistent bleeding warrants medical advice'
  };
  function dateKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  function shift(date, days) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    result.setDate(result.getDate() + days);
    return result;
  }
  function rangeFor(question, now) {
    const exact = question.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    if (exact) return [exact, exact];
    if (/\byesterday\b/i.test(question)) return [dateKey(shift(now, -1)), dateKey(shift(now, -1))];
    if (/\btoday\b/i.test(question)) return [dateKey(now), dateKey(now)];
    if (/\blast week\b/i.test(question)) {
      const offset = (now.getDay() + 6) % 7;
      return [dateKey(shift(now, -offset - 7)), dateKey(shift(now, -offset - 1))];
    }
    const days = question.match(/\b(?:last|past) (\d{1,3}|seven) days?\b/i)?.[1];
    if (days) {
      const count = days.toLowerCase() === 'seven' ? 7 : Math.max(1, Math.min(365, Number(days)));
      return [dateKey(shift(now, 1 - count)), dateKey(now)];
    }
    return null;
  }
  function answer(question, data, cycle, now = new Date()) {
    if (/\b(chest pain|trouble breathing|difficulty breathing|fainting|passed out|severe pelvic pain)\b/i.test(question)) {
      return { text: 'If you are experiencing chest pain, trouble breathing, fainting or sudden severe pelvic pain, seek urgent medical care now and contact local emergency services if symptoms feel emergent', sources: [] };
    }
    const selected = fields.filter(([, pattern]) => pattern.test(question));
    const personal = /\b(my|me|mine|i|last|today|yesterday|compare|summarize|summary|trend|patterns?)\b/i.test(question);
    const range = rangeFor(question, now);
    if (!personal && !range) {
      if (selected.length) return { text: education[selected[0][0]], sources: [] };
      return { text: 'Ask about your sleep, mood, energy, symptoms, period or recent check-ins and I can summarize your saved entries here in your browser', sources: [] };
    }
    if (selected.some(([key]) => key === 'period') && /\b(next|estimate|phase|prediction|when)\b/i.test(question) && !cycle) {
      return { text: 'Set up your cycle first to see an estimate, as cycle timing can vary', sources: [] };
    }
    if (selected.some(([key]) => key === 'period') && /\b(next|estimate|phase|prediction|when)\b/i.test(question) && cycle) {
      return { text: 'Your next period is estimated around ' + cycle.next + ', with current cycle day ' + cycle.day + ' of ' + cycle.length + ' (timing can vary and this estimate is unsuitable for contraception)', sources: ['Cycle settings'] };
    }
    const generic = /\b(check.ins?|logs?|entries|records?|summary|summarize|trends?|patterns?|compare)\b/i.test(question);
    const requested = selected.length ? selected : generic ? fields.slice(0, 3) : [];
    if (!requested.length) {
      // Search the current notes and symptoms for specific words, entirely on this device.
      const ignored = new Set('what when where which that this have has had did does were was about with from into were been some show find tell more much many days last past week weeks month months mention mentioned write wrote recorded record notes journal'.split(' '));
      const terms = [...new Set((question.toLowerCase().match(/[a-z]{3,}/g) || []).filter(word => !ignored.has(word)))];
      const hits = data.entries.filter(entry => !range || (entry.date >= range[0] && entry.date <= range[1]))
        .map(entry => {
          const body = (String(entry.symptoms || '') + ' ' + String(entry.notes || '')).toLowerCase();
          return { entry, score: terms.filter(term => body.includes(term)).length };
        }).filter(hit => hit.score > 0)
        .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date));
      if (!hits.length) return { text: 'I could not find matching notes or symptoms, so try a specific word from a check-in', sources: [] };
      const top = hits.slice(0, 5);
      return { text: 'Matching check-ins:\n' + top.map(({ entry }) => entry.date + ' · ' + [entry.symptoms, entry.notes].filter(Boolean).join(' · ').slice(0, 300)).join('\n'),
        sources: top.map(({ entry }) => entry.date) };
    }
    const entries = [...data.entries]
      .filter(entry => !range || (entry.date >= range[0] && entry.date <= range[1]))
      .sort((a, b) => b.date.localeCompare(a.date));
    const matching = entries.map(entry => {
      const values = requested.flatMap(([key, , label, unit]) => {
        const value = entry[key];
        if (value === null || value === undefined || value === '') return [];
        if (key === 'period') return value ? [label + ' logged'] : [];
        return [label + ': ' + String(value).slice(0, 180) + (unit === 'hours' ? ' hours' : unit ? ' ' + unit : '')];
      });
      return { entry, values };
    }).filter(row => row.values.length);
    if (!matching.length) return { text: 'I could not find matching check-ins' + (range ? ' in that date range' : '') + ', so add an entry in your health journal or try another question', sources: [] };
    let text = 'From your matching check-ins:\n' + matching.slice(0, 5).map(row => row.entry.date + ' · ' + row.values.join(' · ')).join('\n');
    if (requested.length === 1 && ['sleep', 'mood', 'energy'].includes(requested[0][0]) && /\b(average|trend|compare|pattern|change)\b/i.test(question)) {
      const values = matching.map(row => row.entry[requested[0][0]]).filter(Number.isFinite);
      const average = items => (items.reduce((sum, value) => sum + value, 0) / items.length).toFixed(1);
      if (values.length) text += '\nAverage across ' + values.length + ' recorded values: ' + average(values) + (requested[0][0] === 'sleep' ? ' hours' : ' out of 5');
      if (values.length >= 4 && /\b(trends?|patterns?|compare|change)\b/i.test(question)) {
        const half = Math.floor(values.length / 2);
        text += ', with the newer ' + half + ' averaged ' + average(values.slice(0, half)) + ' and the older ' + half + ' averaged ' + average(values.slice(-half));
      }
    }
    return { text, sources: matching.slice(0, 5).map(row => row.entry.date) };
  }
  window.NariAidLocalAssistant = { answer };
})();
