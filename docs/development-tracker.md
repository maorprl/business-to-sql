# Business to SQL — מעקב פיתוח

| מזהה | משימה | סטטוס | תלות ישירה |
| --- | --- | --- | --- |
| DEV-01 | הקמת תשתית הפרויקט | אושר ומוזג ל־main ב־30.11.2026 | — |
| DEV-02 | Data Model ו־Zod Schemas | אושר ומוזג ל־main | DEV-01 |
| DEV-03 | Knowledge Index & Retrieval | אושר ומוזג ל־main | DEV-02 |
| DEV-04 | OpenRouter Integration | אושר ומוזג ל־main | DEV-03 |
| DEV-05 | Workflow Controller | תוקן לביקורת חוזרת, JOIN חי ממתין להשלמה | DEV-04 |
| DEV-06 | State Management | ממתין לאישור התחלה | DEV-05 |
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

## DEV-05 — בקר ואב־טיפוס מקומי

נוסף תהליך של עד שלוש קריאות AI, עם אחזור מאומת, בדיקות עקיבות, פלט BigQuery מותנה לפי הצורך ודף התנסות מקומי. [בקר התהליך והפעלה](workflow-controller-v0.1.md)
