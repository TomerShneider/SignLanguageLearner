// Everything the page says, in both languages. The signs themselves are always American Sign Language.
// An element with data-text="key" in index.html gets the text of that key, and data-label="key" names it for screen readers.
import { settings } from './settings.js';

export const TEXTS = {
  he: {
    title: 'לומדים לסמן',
    asl: 'שפת סימנים אמריקאית (ASL)',
    otherLanguage: 'English',

    // The home screen
    home: 'בית',
    learn: 'ללמוד',
    nextWord: 'המילה הבאה',
    freeMode: 'מצב חופשי',
    recall: 'מהזיכרון',
    recallNote: 'בלי לראות את הדמות',
    waiting: count => count === 0 ? 'הכול טרי, אפשר לתרגל' : count === 1 ? 'מילה אחת מחכה' : `${count} מילים מחכות`,
    opensLater: 'ייפתח אחרי המדבקה הראשונה',

    // Turning the camera on
    welcome: 'אני מראה לך סימן, אתה עושה אותו מול המצלמה, וכל הצלחה הופכת למדבקה.',
    privacy: 'הכול קורה במכשיר שלך. הווידאו לא נשמר ולא נשלח.',
    start: 'להפעיל מצלמה',
    startAgain: 'לנסות שוב',
    reload: 'טעינה מחדש',
    waitingForCamera: 'ממתין לאישור המצלמה…',
    oneMoment: 'רק רגע…',
    loading: 'בפעם הראשונה זה לוקח קצת זמן, כדאי ב-Wi-Fi. בפעם הבאה זה ייפתח מיד.',
    loaded: percent => `טוען… ${percent}%`,
    noGraphics: 'הדפדפן רץ בלי האצה גרפית, והמעקב צריך אותה. הפעל "האצת חומרה" בהגדרות הדפדפן, או נסה בכרום.',
    loadingFailed: 'הטעינה נכשלה. בדוק את החיבור לאינטרנט.',
    recognitionFailed: 'הזיהוי נעצר בגלל תקלה.',
    NoCameraAccess: 'הדפדפן לא מאפשר מצלמה בכתובת הזאת. פתח את האתר בכתובת שמתחילה ב-https.',
    NotAllowedError: 'אין גישה למצלמה. אשר אותה בהגדרות הדפדפן, או פתח את האתר ב-Safari או בכרום ולא מתוך אפליקציה.',
    NotFoundError: 'לא נמצאה מצלמה מחוברת.',
    NotReadableError: 'המצלמה תפוסה בתוכנה אחרת. סגור אותה ונסה שוב.',
    CameraStopped: 'המצלמה נותקה.',

    // The camera
    camera: 'מצלמה',
    realVideo: 'סרטון אמיתי',
    notSeen: 'לא רואים אותך. היכנס לתמונה.',
    tooClose: 'קרוב מדי. התרחק עד שרואים את הכתפיים והחזה.',
    dark: 'חשוך. הבהרתי את התמונה, אבל עוד אור יעזור לזיהוי.',

    // An attempt
    ready: 'אני מוכן',
    getReady: 'מתכוננים…',
    signNow: 'עכשיו, תסמן',
    stop: 'לעצור',
    next: 'הלאה',
    again: 'עוד פעם',
    anotherWord: 'מילה אחרת',
    wellDone: 'בדיוק ככה. המדבקה שלך.',
    almost: 'כמעט.',
    lookedLike: word => `כמעט. זה יצא ${word}.`,
    noHand: 'לא ראיתי יד.',
    noHandFix: 'תתרחק קצת, כך שהידיים בתוך התמונה.',
    tooSlow: 'התמונה איטית מדי.',
    tooSlowFix: 'תסגור תוכנות כבדות ותנסה שוב.',
    twoHands: 'ראיתי שתי ידיים למעלה.',
    twoHandsFix: 'הסימן הזה ביד אחת.',
    handLow: 'היד נמוכה מדי, תרים אותה.',
    handHigh: 'היד גבוהה מדי, תוריד אותה.',
    fingersUp: 'האצבעות צריכות להצביע למעלה, לא הצידה.',
    openFingers: 'תפתח את האצבעות.',
    closeHand: 'תסגור את היד לאגרוף.',
    foldRing: 'תקפל את הקמיצה והזרת.',
    handStill: 'היד כמעט לא זזה, והסימן הזה צריך תנועה.',

    // From memory
    howToSign: 'איך מסמנים',
    withoutCharacter: 'לסמן בלי לראות את הדמות.',
    hint: 'רמז',
    againOrHint: 'תנסה שוב, או תבקש רמז.',
    turnedToGold: 'זכרת לבד. המדבקה הפכה לזהב.',
    rememberedAgain: 'זכרת לבד, עוד פעם.',
    backIn: days => days === 1 ? 'נחזור אליה מחר.' : `נחזור אליה בעוד ${days} ימים.`,
    withHint: 'הצלחת, עם רמז.',
    backSoon: 'היא תחזור עוד מעט, כדי לנסות בלי.',
    backNextRound: 'ננסה בלי רמז בסיבוב הבא.',
    roundFinished: 'סיימת',
    rememberedAlone: (alone, all) => `${alone} מתוך ${all} בלי רמז.`,
    anotherRound: 'עוד סיבוב',

    demo: 'הדמות מדגימה את הסימן',
    demoFailed: 'ההדגמה לא נטענה. רענן את הדף כדי לנסות שוב.',
    howToSpeak: 'תסמן מילה אחת בכל פעם, עם הפסקה קצרה ביניהן.',
    newSentence: 'להתחיל משפט חדש',

    // The album
    album: 'האלבום שלי',
    stickers: count => count === 1 ? 'מדבקה אחת' : `${count} מדבקות`,
    collected: (count, all) => `${count} מתוך ${all}`,
    hasSticker: word => `${word}, יש מדבקה`,
    hasGoldenSticker: word => `${word}, יש מדבקת זהב`,
    chooseFromAlbum: 'לוחצים על מילה כדי לתרגל אותה.',
    close: 'סגירה',

    // Settings
    settings: 'הגדרות',
    done: 'סיום',
    signsAreAsl: 'הסימנים: שפת סימנים אמריקאית (ASL)',
    signsAreAslNote: 'בשפת הסימנים הישראלית הסימנים אחרים. שינוי השפה כאן לא משנה את הסימנים.',
    language: 'שפת האפליקציה',
    english: 'להציג גם את המילה באנגלית',
    fingerColours: 'צבע לכל אצבע',
    slow: 'הדגמה לאט',
    autoNext: 'להמשיך לבד למילה הבאה',
    autoNextNote: 'אחרי הצלחה, בלי ללחוץ "הלאה".',
    developer: 'מצב מפתחים',
    developerNote: 'מראה מה המחשב ראה אחרי כל ניסיון, ושומר את הניסיונות: נקודות של הגוף והפנים, בלי וידאו.',
    whatWasSeen: 'מה המחשב ראה',
    handCheck: word => `בדיקת היד: אגודל על הסנטר ואצבעות פרושות. לכן ${word}.`,
    speed: fps => `${fps} תמונות בשנייה`,
    attempts: count => count === 1 ? 'ניסיון אחד, שמור רק במכשיר הזה.' : `${count} ניסיונות, שמורים רק במכשיר הזה.`,
    attemptsFailed: 'הדפדפן לא נתן גישה לניסיונות השמורים. רענן את הדף ונסה שוב.',
    saveAttempts: 'לשמור לקובץ',
    deleteAttempts: 'למחוק',
    confirmDelete: 'למחוק את כל הניסיונות השמורים? אי אפשר לשחזר אותם.',
    credits: 'קרדיטים ורישיונות',
    creditDemos: 'ההדגמות מבוססות על תנועות של מסמנים אמיתיים, שתוקנו והודגשו:',
    creditModel: 'מודל הזיהוי:',
    creditTracking: 'מעקב גוף:',
    creditFont: 'הגופן:',
  },

  en: {
    title: 'Learn to Sign',
    asl: 'American Sign Language (ASL)',
    otherLanguage: 'עברית',

    home: 'Home',
    learn: 'Learn',
    nextWord: 'Next word',
    freeMode: 'Free mode',
    recall: 'From memory',
    recallNote: 'Without the character',
    waiting: count => count === 0 ? 'All fresh, practise anyway' : count === 1 ? '1 word is waiting' : `${count} are waiting`,
    opensLater: 'Opens after your first sticker',

    welcome: 'I show you a sign, you do it in front of the camera, and every success becomes a sticker.',
    privacy: 'Everything happens on your device. The video is never saved or sent.',
    start: 'Turn on the camera',
    startAgain: 'Try again',
    reload: 'Load again',
    waitingForCamera: 'Waiting for permission to use the camera…',
    oneMoment: 'One moment…',
    loading: 'The first time takes a while, so Wi-Fi is best. Next time it opens at once.',
    loaded: percent => `Loading… ${percent}%`,
    noGraphics: 'Your browser runs without graphics acceleration, which the tracking needs. '
      + 'Turn on "hardware acceleration" in its settings, or try Chrome.',
    loadingFailed: 'Loading failed. Check your internet connection.',
    recognitionFailed: 'The recognition stopped because of an error.',
    NoCameraAccess: 'The browser does not allow a camera at this address. Open the site at an address that starts with https.',
    NotAllowedError: 'No access to the camera. Allow it in the browser settings, or open the site in Safari or Chrome '
      + 'instead of inside another app.',
    NotFoundError: 'No camera was found.',
    NotReadableError: 'Another program is using the camera. Close it and try again.',
    CameraStopped: 'The camera was disconnected.',

    camera: 'Camera',
    realVideo: 'Real person',
    notSeen: 'I can’t see you. Step into the picture.',
    tooClose: 'Too close. Step back until your shoulders and chest are visible.',
    dark: 'It’s dark. I brightened the picture, but more light will help.',

    ready: 'I’m ready',
    getReady: 'Get ready…',
    signNow: 'Now sign it',
    stop: 'Stop',
    next: 'Next',
    again: 'Again',
    anotherWord: 'Another word',
    wellDone: 'Just like that. The sticker is yours.',
    almost: 'Almost.',
    lookedLike: word => `Almost. That looked like “${word}”.`,
    noHand: 'I didn’t see a hand.',
    noHandFix: 'Step back a little, so that your hands are in the picture.',
    tooSlow: 'The picture is too slow.',
    tooSlowFix: 'Close heavy programs and try again.',
    twoHands: 'I saw two raised hands.',
    twoHandsFix: 'This sign uses one hand.',
    handLow: 'Your hand is too low. Raise it.',
    handHigh: 'Your hand is too high. Lower it.',
    fingersUp: 'Your fingers should point up, not sideways.',
    openFingers: 'Open your fingers.',
    closeHand: 'Close your hand into a fist.',
    foldRing: 'Fold your ring finger and your pinky.',
    handStill: 'Your hand hardly moved, and this sign needs movement.',

    howToSign: 'How do you sign',
    withoutCharacter: 'Sign without seeing the character.',
    hint: 'Hint',
    againOrHint: 'Try again, or ask for a hint.',
    turnedToGold: 'You remembered. The sticker turned to gold.',
    rememberedAgain: 'You remembered, once more.',
    backIn: days => days === 1 ? 'It comes back tomorrow.' : `It comes back in ${days} days.`,
    withHint: 'You did it, with a hint.',
    backSoon: 'It comes back soon, to try without one.',
    backNextRound: 'Next round, try it without one.',
    roundFinished: 'Finished',
    rememberedAlone: (alone, all) => `${alone} of ${all} without a hint.`,
    anotherRound: 'Play again',

    demo: 'The character shows the sign',
    demoFailed: 'The demo did not load. Refresh the page to try again.',
    howToSpeak: 'Sign one word at a time, with a short pause in between.',
    newSentence: 'Start a new sentence',

    album: 'My album',
    stickers: count => count === 1 ? '1 sticker' : `${count} stickers`,
    collected: (count, all) => `${count} of ${all}`,
    hasSticker: word => `${word}, collected`,
    hasGoldenSticker: word => `${word}, collected in gold`,
    chooseFromAlbum: 'Press a word to practise it.',
    close: 'Close',

    settings: 'Settings',
    done: 'Done',
    signsAreAsl: 'The signs: American Sign Language (ASL)',
    signsAreAslNote: 'Other countries have other sign languages. Changing the language here does not change the signs.',
    language: 'App language',
    english: 'Show the English word too',
    fingerColours: 'A colour for every finger',
    slow: 'Slow demo',
    autoNext: 'Go on to the next word by itself',
    autoNextNote: 'After a success, without pressing “Next”.',
    developer: 'Developer mode',
    developerNote: 'Shows what the computer saw after every attempt, and keeps the attempts: '
      + 'points of the body and face, without video.',
    whatWasSeen: 'What the computer saw',
    handCheck: word => `Hand check: thumb on the chin, fingers spread. So it is ${word}.`,
    speed: fps => `${fps} pictures a second`,
    attempts: count => `${count === 1 ? '1 attempt' : `${count} attempts`}, kept only on this device.`,
    attemptsFailed: 'The browser gave no access to the saved attempts. Refresh the page and try again.',
    saveAttempts: 'Save to a file',
    deleteAttempts: 'Delete',
    confirmDelete: 'Delete all the saved attempts? They cannot be restored.',
    credits: 'Credits and licences',
    creditDemos: 'The demos are based on movements of real signers, corrected and made clearer:',
    creditModel: 'Recognition model:',
    creditTracking: 'Body tracking:',
    creditFont: 'Font:',
  },
};

// The text of a key, in the learner's language. Some texts need values.
export function text(key, ...values) {
  const found = TEXTS[settings.language][key];
  return typeof found === 'function' ? found(...values) : found;
}

// In English a word is written like its sign's name, but not in capitals: THANK YOU becomes Thank you.
export function nameOf(word) {
  return settings.language === 'he' ? word.he : word.en[0] + word.en.slice(1).toLowerCase();
}

export const howTo = word => word.how[settings.language];

// Puts the texts into the page.
export function translatePage() {
  document.title = text('title');
  document.documentElement.lang = settings.language;
  document.documentElement.dir = settings.language === 'he' ? 'rtl' : 'ltr';
  for (const element of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-text]'))) {
    element.textContent = text(element.dataset.text);
  }
  for (const element of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-label]'))) {
    element.setAttribute('aria-label', text(element.dataset.label));
  }
}
