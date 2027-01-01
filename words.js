// The words being taught. To add one, add it here and add its demo to demos.json.
//
// id             the sign's name in labels.json, which lists the 250 signs the model knows
// en, he, how    what the learner sees
// palm           where correct signers hold the palm: how far below the nose, in shoulder widths (lowest 10% to highest 10%)
// fingers        index, middle, ring, pinky: 1 open, 0 closed, - does not matter
// Only where needed:
// needsMovement  holding the hand still is a mistake worth pointing out
// twoHands       may also be signed with both hands
// alsoSeenAs     other signs the model takes it for, although the learner did it right
// repeat         the movement is done twice, but the recorded demo holds it once
// still          the moment of the demo that its sticker shows, from 0 to 1 (0.5 when not written)
// mood           the character's expression, when it is not calm: see character/head.js
// dictionary     the word's address on signasl.org, when it differs from the id
export const WORDS = [
  {
    id: 'hello', en: 'HELLO', he: 'שלום',
    how: 'יד שטוחה ליד המצח, ואז מרחיקים אותה החוצה, כמו הצדעה.',
    palm: [-0.25, 0.08], fingers: '1111', still: 0.9,
  },
  {
    id: 'thankyou', en: 'THANK YOU', he: 'תודה',
    how: 'יד שטוחה, קצות האצבעות נוגעים בסנטר, והיד יורדת קדימה.',
    palm: [0.5, 1.2], fingers: '1111', dictionary: 'thank-you',
  },
  {
    id: 'please', en: 'PLEASE', he: 'בבקשה',
    how: 'כף יד פתוחה על החזה, בתנועה סיבובית.',
    palm: [0.82, 0.97], fingers: '1111', needsMovement: true, mood: 'wish',
  },
  {
    id: 'yes', en: 'YES', he: 'כן',
    how: 'אגרוף שמהנהן למעלה ולמטה, כמו ראש. כמה פעמים.',
    palm: [0.35, 0.65], fingers: '0000', alsoSeenAs: ['can'], repeat: true,
  },
  {
    id: 'no', en: 'NO', he: 'לא',
    how: 'האצבע המורה והאמה נסגרות יחד על האגודל.',
    palm: [0.31, 0.88], fingers: '--00', mood: 'firm', still: 0.4,
  },
  {
    id: 'mom', en: 'MOM', he: 'אמא',
    how: 'יד פתוחה, האגודל נוגע בסנטר.',
    palm: [0.27, 0.49], fingers: '1111', repeat: true,
  },
  {
    id: 'dad', en: 'DAD', he: 'אבא',
    how: 'אותה יד פתוחה, אבל האגודל נוגע במצח.',
    palm: [-0.3, -0.16], fingers: '1111',
  },
  {
    id: 'bye', en: 'BYE', he: 'ביי',
    how: 'יד פתוחה, האצבעות מתקפלות ונפתחות.',
    palm: [0.41, 0.71], fingers: '----', dictionary: 'goodbye',
  },
  {
    id: 'drink', en: 'DRINK', he: 'לשתות',
    how: 'מחזיקים כוס דמיונית ומטים אותה אל הפה.',
    palm: [0.11, 0.37], fingers: '----',
  },
  {
    id: 'water', en: 'WATER', he: 'מים',
    how: 'שלוש אצבעות זקופות (W), והאצבע המורה נוגעת בסנטר פעמיים.',
    palm: [0.39, 0.68], fingers: '111-', repeat: true,
  },
  {
    id: 'hungry', en: 'HUNGRY', he: 'רעב',
    how: 'היד בצורת C, יורדת פעם אחת מהחזה אל הבטן.',
    palm: [0.76, 1.54], fingers: '----', needsMovement: true, mood: 'wish',
  },
  {
    id: 'happy', en: 'HAPPY', he: 'שמח',
    how: 'כף היד מלטפת את החזה כלפי מעלה, פעמיים.',
    palm: [0.66, 1.01], fingers: '1111', needsMovement: true, twoHands: true, mood: 'joy',
  },
  {
    id: 'sad', en: 'SAD', he: 'עצוב',
    how: 'יד פתוחה מול הפנים יורדת למטה. האצבעות נשארות פתוחות עד הסוף, אחרת זה "לישון". אפשר גם בשתי ידיים.',
    palm: [0.2, 0.6], fingers: '1111', needsMovement: true, twoHands: true, mood: 'sad',
  },
  {
    id: 'home', en: 'HOME', he: 'בית',
    how: 'קצות האצבעות צמודים לאגודל, נוגעים בלחי ליד הפה ואז שוב קרוב לאוזן.',
    palm: [0.13, 0.35], fingers: '----',
  },
  {
    id: 'sleep', en: 'SLEEP', he: 'לישון',
    how: 'יד פתוחה מול הפנים יורדת אל הסנטר, והאצבעות נסגרות אל האגודל. עוצמים עיניים.',
    palm: [0.13, 0.65], fingers: '----', needsMovement: true, alsoSeenAs: ['sleepy', 'nap'], mood: 'asleep',
    still: 0.85,
  },
];
