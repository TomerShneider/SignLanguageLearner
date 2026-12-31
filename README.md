# לומדים לסמן

תרגול שפת סימנים אמריקאית (ASL) מול המצלמה: מסמנים מילה, והיא קופצת על המסך. 15 מילים, ממשק בעברית.

הכול רץ בדפדפן. אין שרת, אין בנייה (build), והווידאו לא יוצא מהמחשב.

## הרצה מקומית

```
npx serve .
```

ואז לפתוח את הכתובת שמודפסת. פתיחת `index.html` בלחיצה כפולה לא תעבוד, כי הדפדפן חוסם טעינת מודולים מקובץ מקומי.

## GitHub Pages

Settings → Pages → Deploy from a branch → `main` / `(root)`. אחרי כמה דקות:
`https://tomershneider.github.io/SignLanguageLearner/`

## מבנה

| קובץ | תפקיד |
| --- | --- |
| `index.html` | המסך, רשימת המילים (`WORDS`), מצב תרגול ומצב חופשי |
| `engine.js` | מעקב גוף, הרצת המודל והחלטה איזו מילה זוהתה |
| `demos.json` | תנועות ההדגמה לכל מילה |
| `labels.json` | 250 הסימנים שהמודל מכיר, לפי הסדר |
| `bin/` | קובצי המודלים, מקודדים כ-base64 |
| `mp/`, `ort/` | MediaPipe Holistic ו-ONNX Runtime Web |

## איך הזיהוי עובד

1. MediaPipe Holistic מוצא 543 נקודות בכל פריים (פנים, גוף, ידיים).
2. מודל שאומן על 250 סימנים נותן ציון לרצף הפריימים.
3. `decide()` משווה רק בין המילים שנלמדות. הספים הם `RECORDED` (תרגול) ו-`LIVE` (חופשי).

**הוספת מילה:** היא חייבת להופיע ב-`labels.json`. מוסיפים שורה ל-`WORDS` ותנועת הדגמה ל-`demos.json`
(רשימת פריימים של 67 נקודות: 25 גוף, 21 יד שמאל, 21 יד ימין).

## קרדיטים

- מודל הזיהוי: hoyso48, מקום ראשון ב-Google Isolated Sign Language Recognition (MIT). פרטים ב-`LICENSE-NOTICE.txt`.
- נתוני האימון וההדגמות: Google Isolated Sign Language Recognition (CC BY 4.0).
- MediaPipe (Apache 2.0), ONNX Runtime (MIT).
