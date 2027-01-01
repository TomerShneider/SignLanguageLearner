// The words being taught. To add one, add it here and add its demo to demos.json.
//
// id             the sign's name in labels.json, which lists the 250 signs the model knows
// en, he         the word. The English one is written like the names of signs are, in capitals
// how            how to sign it, in both languages
// palm           where correct signers hold the palm: how far below the nose, in shoulder widths (lowest 10% to highest 10%)
// fingers        index, middle, ring, pinky: 1 open, 0 closed, - does not matter
// Only where needed:
// needsMovement  holding the hand still is a mistake worth pointing out
// upright        the fingers point up. Pointing them sideways is a mistake worth pointing out
// openHandAtChin checked directly too, because the model misses some hands that are right: see openhand.js
// twoHands       may also be signed with both hands
// alsoSeenAs     other signs the model takes it for, although the learner did it right
// repeat         the movement is done twice, but the recorded demo holds it once
// still          the moment of the demo that its sticker shows, from 0 to 1 (0.5 when not written)
// mood           the character's expression, when it is not calm: see character/head.js
// dictionary     the word's address on signasl.org, when it differs from the id
export const WORDS = [
  {
    id: 'hello', en: 'HELLO', he: 'שלום',
    how: {
      he: 'יד שטוחה ליד המצח, ואז מרחיקים אותה החוצה, כמו הצדעה.',
      en: 'Flat hand at your forehead, then move it outward, like a salute.',
    },
    palm: [-0.25, 0.08], fingers: '1111', still: 0.9,
  },
  {
    id: 'thankyou', en: 'THANK YOU', he: 'תודה',
    how: {
      he: 'יד שטוחה, קצות האצבעות נוגעים בסנטר, והיד יורדת קדימה.',
      en: 'Flat hand, fingertips on your chin, then the hand comes down and forward.',
    },
    palm: [0.5, 1.2], fingers: '1111', dictionary: 'thank-you', still: 0.2,
  },
  {
    id: 'please', en: 'PLEASE', he: 'בבקשה',
    how: {
      he: 'כף יד פתוחה על החזה, בתנועה סיבובית.',
      en: 'Open palm on your chest, moving in circles.',
    },
    palm: [0.82, 0.97], fingers: '1111', needsMovement: true, mood: 'wish',
  },
  {
    id: 'yes', en: 'YES', he: 'כן',
    how: {
      he: 'אגרוף שמהנהן למעלה ולמטה, כמו ראש. כמה פעמים.',
      en: 'A fist that nods up and down, like a head. A few times.',
    },
    palm: [0.35, 0.65], fingers: '0000', alsoSeenAs: ['can'], repeat: true,
  },
  {
    id: 'no', en: 'NO', he: 'לא',
    how: {
      he: 'האצבע המורה והאמה נסגרות יחד על האגודל.',
      en: 'Your index and middle fingers close together on your thumb.',
    },
    palm: [0.31, 0.88], fingers: '--00', mood: 'firm', still: 0.4,
  },
  {
    id: 'mom', en: 'MOM', he: 'אמא',
    how: {
      he: 'יד פתוחה, אצבעות פרושות למעלה, והאגודל נוגע בסנטר.',
      en: 'Open hand, fingers up and spread, thumb on your chin.',
    },
    palm: [0.27, 0.49], fingers: '1111', upright: true, openHandAtChin: true,
  },
  {
    id: 'dad', en: 'DAD', he: 'אבא',
    how: {
      he: 'אותה יד פתוחה, אבל האגודל נוגע במצח.',
      en: 'The same open hand, but the thumb touches your forehead.',
    },
    palm: [-0.3, -0.16], fingers: '1111', upright: true,
  },
  {
    id: 'bye', en: 'BYE', he: 'ביי',
    how: {
      he: 'יד פתוחה, האצבעות מתקפלות ונפתחות.',
      en: 'Open hand. The fingers fold and open.',
    },
    palm: [0.41, 0.71], fingers: '----', dictionary: 'goodbye',
  },
  {
    id: 'drink', en: 'DRINK', he: 'לשתות',
    how: {
      he: 'מחזיקים כוס דמיונית ומטים אותה אל הפה.',
      en: 'Hold an imaginary cup and tip it to your mouth.',
    },
    palm: [0.11, 0.37], fingers: '----',
  },
  {
    id: 'water', en: 'WATER', he: 'מים',
    how: {
      he: 'שלוש אצבעות זקופות (W), והאצבע המורה נוגעת בסנטר פעמיים.',
      en: 'Three fingers up (W), and the index finger touches your chin twice.',
    },
    palm: [0.39, 0.68], fingers: '111-', repeat: true,
  },
  {
    id: 'hungry', en: 'HUNGRY', he: 'רעב',
    how: {
      he: 'היד בצורת C, יורדת פעם אחת מהחזה אל הבטן.',
      en: 'A hand shaped like a C moves down once, from your chest to your belly.',
    },
    palm: [0.76, 1.54], fingers: '----', needsMovement: true, mood: 'wish',
  },
  {
    id: 'happy', en: 'HAPPY', he: 'שמח',
    how: {
      he: 'כף היד מלטפת את החזה כלפי מעלה, פעמיים.',
      en: 'Your palm brushes up your chest, twice.',
    },
    palm: [0.66, 1.01], fingers: '1111', needsMovement: true, twoHands: true, mood: 'joy',
  },
  {
    id: 'sad', en: 'SAD', he: 'עצוב',
    how: {
      he: 'יד פתוחה מול הפנים יורדת למטה. האצבעות נשארות פתוחות עד הסוף, אחרת זה "לישון". אפשר גם בשתי ידיים.',
      en: 'Open hand in front of your face, moving down. Keep the fingers open, or it means “sleep”. Both hands work too.',
    },
    palm: [0.2, 0.6], fingers: '1111', needsMovement: true, twoHands: true, mood: 'sad', still: 0.8,
  },
  {
    id: 'home', en: 'HOME', he: 'בית',
    how: {
      he: 'קצות האצבעות צמודים לאגודל, נוגעים בלחי ליד הפה ואז שוב קרוב לאוזן.',
      en: 'Fingertips together with the thumb touch your cheek near the mouth, and then again near the ear.',
    },
    palm: [0.13, 0.35], fingers: '----', still: 0.2,
  },
  {
    id: 'sleep', en: 'SLEEP', he: 'לישון',
    how: {
      he: 'יד פתוחה מול הפנים יורדת אל הסנטר, והאצבעות נסגרות אל האגודל. עוצמים עיניים.',
      en: 'Open hand in front of your face moves down to your chin, and the fingers close onto the thumb. Close your eyes.',
    },
    palm: [0.13, 0.65], fingers: '----', needsMovement: true, alsoSeenAs: ['sleepy', 'nap'], mood: 'asleep',
    still: 0.85,
  },
];
