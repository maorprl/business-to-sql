# Business to SQL — מעקב פיתוח

| מזהה | משימה | סטטוס | תלות ישירה |
| --- | --- | --- | --- |
| DEV-01 | הקמת תשתית הפרויקט | אושר ומוזג ל־main ב־30.11.2026 | — |
| DEV-02 | Data Model ו־Zod Schemas | אושר ומוזג ל־main | DEV-01 |
| DEV-03 | Knowledge Index & Retrieval | אושר ומוזג ל־main | DEV-02 |
| DEV-04 | OpenRouter Integration | מומש, ממתין לביקורת | DEV-03 |
| DEV-05 | Workflow Controller | ממתין לאישור התחלה | DEV-04 |
| DEV-06 | State Management | טרם החל | DEV-05 |
| DEV-07 | Chat UI & Analysis Panel | טרם החל | DEV-06 |
| DEV-08 | Integration & Evaluation Tests | טרם החל | DEV-07 |
| DEV-09 | Deployment | טרם החל | DEV-08 |

סדר העבודה מבוסס על היקף האב־טיפוס, הארכיטקטורה ומפרט הטכנולוגיות. [היקף האב־טיפוס](prototype-scope-v0.1.md) · [ארכיטקטורה](technical-architecture-v0.1.md) · [טכנולוגיות](technology-stack-v0.1.md)

## DEV-01 — עבודה מקומית

נדרש Node.js 22.12 ומעלה בסדרת 22, או 24 ומעלה ו־npm. התקנה לפי קובץ הנעילה והרצת שרת הפיתוח:

```sh
npm ci
npm run dev
```

פתחו `http://localhost:3000` לדף הפתיחה. ההרצה בשלב זה אינה דורשת קובץ סביבה או מפתח API.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

`src/app` מכילה את נתיבי App Router. תיקיות `src/ai`, `src/knowledge`, `src/workflow`, `src/state`, `src/validation`, `src/schemas` ו־`src/components` מוכנות למודולים. בדיקות Vitest נמצאות ב־`tests` ונתוני בדיקה עתידיים ב־`tests/fixtures`.

תלויות AI SDK ו־Zod מותקנות. שילוב מתאם OpenRouter, אימות המודלים החינמיים ואכיפת האיסור על מעבר למודלים בתשלום שייכים ל־DEV-04. המשתנה `OPENROUTER_API_KEY` ב־`.env.example` מיועד לשימוש בצד השרת.

## DEV-02 — חוזי נתונים

הוגדרו עשרת חוזי Zod, מיפוי 17 סעיפי הניתוח, תיאורי המחשה וגרסאות מצב. build, בדיקת טיפוסים ו־lint עברו. Vitest דיווח על 56 בדיקות שעברו בשני קבצים. [חוזי הנתונים v0.1](data-model-v0.1.md)

## DEV-03 — אינדקס ואחזור ידע

נוצר אינדקס של 242 רשומות מתוך 13 מסמכי מקור פעילים. מזהי הסכימות נגזרים מהאינדקס. האחזור תומך בשלבים, במזהים, במשפחות, בסעיפי הניתוח ובקישורי תלות מתועדים. [אחזור ידע v0.1](knowledge-retrieval-v0.1.md)

## DEV-04 — חיבור OpenRouter

נוספו מתאם שרת ובדיקה מקומית במודל חינמי שנבדק מול הקטלוג לפני השליחה. בדיקה חיה במצב מובנה עברה עם עלות מדווחת אפס. [חיבור OpenRouter v0.1](ai-integration-v0.1.md)

## עדכון סדר עבודה — 30.11.2026

DEV-04 אושר בביקורת. DEV-05 נמצא בביקורת ב-[PR #5](https://github.com/maorprl/business-to-sql/pull/5); סטטוס הקבלה הסופית יתעדכן עם הכרעה ב-PR. אין להחליף את תוצאות הבדיקות בענף הפעיל.

| משימה | סטטוס | תלות |
| --- | --- | --- |
| UX-01 — אפיון חוויית משתמש בעברית | טיוטה לסקירה | התנסות Alpha |
| DATA-01 — מפרט וייבוא מטא-דאטה מ-BigQuery | מתוכנן | UX-01; תיאום DEV-06/07 |
| DEV-06 — ניהול מצב ושיחה | ממתין | קבלת DEV-05 וסקירת UX-01 |
| DEV-07 — ממשק המוצר והמחשות | ממתין | DEV-06, UX-01 ותיאום DATA-01 |

[אפיון UX/UI](ux-ui-specification-v0.1.md). גרסת Alpha מקדימה לצורכי התנסות אינה קבלת פריסה מלאה. אין הרצת שאילתות בשלב ייבוא הסכימה.
