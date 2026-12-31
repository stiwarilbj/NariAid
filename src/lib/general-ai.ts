// Only these fixed, non-personal prompts may be sent to the free Gemini API.
const generalTopics = {
  sleep: 'Explain general sleep tracking and healthy sleep habits.',
  cycle: 'Explain general menstrual cycle tracking and its limitations.',
  pain: 'Explain general menstrual cramp tracking and when to seek medical care.',
  stress: 'Explain general stress tracking and basic stress management habits.',
  mood: 'Explain general mood tracking and its limitations.',
  energy: 'Explain general energy tracking and everyday factors that affect energy.',
  hydration: 'Explain general hydration tracking and healthy hydration habits.',
  activity: 'Explain general physical activity tracking and everyday movement.',
  wellness: 'Explain general journaling and wellness tracking practices.',
} as const

export type GeneralTopic = keyof typeof generalTopics

export function generalTopicFor(message: string): GeneralTopic | null {
  if (/\b(chest pain|trouble breathing|fainting|severe pelvic pain|emergency)\b/i.test(message)) return null
  const patterns: Array<[GeneralTopic, RegExp]> = [
    ['cycle', /\b(cycle|period|menstrual|menstruation|ovulation|bleeding|spotting)\b/i],
    ['pain', /\b(pain|cramp|cramps|pelvic|headache)\b/i],
    ['sleep', /\b(sleep|sleeping|insomnia|bedtime|rest)\b/i],
    ['stress', /\b(stress|anxiety|anxious)\b/i],
    ['mood', /\b(mood|emotion|emotions)\b/i],
    ['energy', /\b(energy|fatigue|tired)\b/i],
    ['hydration', /\b(water|hydration|hydrate)\b/i],
    ['activity', /\b(exercise|activity|workout|walking)\b/i],
    ['wellness', /\b(journal|journaling|meditation|wellness)\b/i],
  ]
  return patterns.find(([, pattern]) => pattern.test(message))?.[0] ?? null
}

export function generalPrompt(topic: GeneralTopic) {
  return {
    systemInstruction: 'Provide concise, general health education in two or three short sentences. Avoid diagnoses, prescriptions, personalized claims and certainty. Suggest professional care for persistent or concerning symptoms.',
    contents: [{ role: 'user' as const, parts: [{ text: generalTopics[topic] }] }],
  }
}

const localEducation: Record<GeneralTopic, string> = {
  sleep: 'A regular sleep schedule and a comfortable, dark room can support sleep. Track duration and how rested you feel over time. Talk with a clinician if sleep problems persist.',
  cycle: 'Cycle tracking can help identify changes in timing and flow. Predictions are estimates and can vary from month to month. Seek medical advice for unusually heavy or persistent bleeding.',
  pain: 'Tracking the timing, location and intensity of pain can help you describe it to a clinician. Seek prompt care for sudden severe pain or pain that is worsening.',
  stress: 'Tracking stress alongside sleep and activity can help reveal patterns. Rest, movement and support from someone you trust may help manage stress.',
  mood: 'Mood logs can reveal changes over time, but a single score cannot explain their cause. Consider talking with a clinician if low mood persists or disrupts daily life.',
  energy: 'Energy can vary with sleep, stress, activity and other factors. Track these together and speak with a clinician about persistent or unexplained fatigue.',
  hydration: 'Water needs vary with activity, climate and health. Tracking drinks can help you notice your usual habits. Ask a clinician about fluid limits if you have a condition that affects them.',
  activity: 'A simple activity log can record the type, duration and how you felt afterward. Choose movement that feels comfortable and adjust for symptoms.',
  wellness: 'A journal can help you notice patterns in mood, stress and daily habits. Keep entries brief and only record details you feel comfortable storing.',
}

export function localGeneralGuidance(topic: GeneralTopic) {
  return localEducation[topic]
}
