# Business to SQL — יומן בדיקות כללי ההכרעה

גרסה 2.2 · מסמך נלווה ל־[כללי ההכרעה](business-to-sql-decision-rules-v2.2.md).

## מצב האימות

- 23 מסלולי הכרעה מתועדים; זו בדיקה לוגית, לא הוכחת ייחודיות או כיסוי מלא.
- 13 מתוך 13 בדיקות SQLite עברו בהרצה מקומית בגרסה זו (11 בדיקות קיימות, כולל תיקון 21, ושתי בדיקות ממוקדות ל־07 ול־10). מקרי בקרה שליליים עוברים כאשר מתקבלת תוצאת הכשל הצפויה; הם אינם פתרונות עסקיים תקינים.
- בסבב הביקורת הקודם דווח על הרצת DuckDB של 05, 10, 16–19. הדיווח לא אומת מחדש כאן ואינו מחושב במניין 13 הבדיקות.
- `SAFE_DIVIDE`, `COUNTIF` ו־`DATE_TRUNC` ב־GoogleSQL: ממתינים להרצה ב־BigQuery. אין כאן חיבור פעיל ל־BigQuery. אין לסמן בדיקות אלה כעברו עד לקבלת תוצאות מהמנוע עצמו.
- לא נערכה הרצה מול FDB.

## מסלולי הכרעה

הטבלה מפעילה את שאלות 1–7 על כל מקרה: רמת פלט וסוג ערך (1–2), מקורות ואוכלוסייה (3–4), בסיס חישוב וסדר (5–6), ותלות ומבנה (7). תשובה כגון "ללא מדד" או "ללא מיון" מסיימת את הענף הרלוונטי; אין צורך להמציא שלב נוסף. הטבלה מציגה פתרון ישיר אפשרי, לא הוכחת ייחודיות. הגדרות עסקיות ומפתחות חייבים להיבדק מול נתוני אמת.

| מס׳ | שאלה עסקית | 1–2: רמת פלט וערך | 3–4: מקורות וסינון | 5–6: בסיס חישוב וסדר | 7: הכרעה ומבנה | בדיקת נכונות צפויה |
|---|---|---|---|---|---|---|
| 01 | רשימת סקטורים ייחודיים | סקטור; ערך קיים | חברות; ללא סינון | ללא מדד; ללא מיון | בלוק אחד: `DISTINCT` (1). | כל ערך מופיע פעם אחת. |
| 02 | ממוצע עובדים בכל סקטור | סקטור; ממוצע עובדים | חברות; ללא סינון | חברות בסקטור; ללא מיון | בלוק אחד: `GROUP BY` + `AVG` (5.1). | שורה לסקטור; NULL אינו משתתף בממוצע. |
| 03 | כל חברה לצד ממוצע העובדים בסקטור שלה | חברה; עובדים וממוצע | חברות; ללא סינון | חברות בסקטור לצד פירוט; ללא מיון | בלוק אחד: `AVG OVER(PARTITION BY sector)` (5.1–5.2). | מספר שורות החברה נשמר. |
| 04 | חברות מעל ממוצע העובדים של חברות שהוקמו לפני 2020 | חברה; נתוני חברה וסף להשוואה | חברות; סף מאוכלוסייה נפרדת, סינון חיצוני לפי הסף | ממוצע חברות לפני 2020; ללא מיון | שני בלוקים: `WHERE` + Scalar Subquery (4.3, 5.2, 7.2). | סף אחד קבוע לכל החברות; הסינון אינו משנה אותו. |
| 05 | דירוג סקטורים לפי סך גיוסים | סקטור; סכום ודירוג | חברות וגיוסים; התאמות ומפתח חברה (3.2–3.4) | סכום לסקטור ואז דירוג כלל הסקטורים (5.5); סדר לפי סכום | בלוק אחד: `GROUP BY`, `SUM`, `RANK OVER` (7.1). | הדירוג מחושב על סקטורים, לא על גיוסים. |
| 06 | ממוצע סך גיוסים לחברה (חברות שגייסו בלבד) | שורת סיכום; ממוצע סכומים | גיוסים בעלי מזהה תקין; ללא סינון נוסף | סכום לכל חברה, ואז ממוצע על חברות (5.5); ללא מיון | שני בלוקים במימוש הישיר: `WITH` + `SUM` + `AVG` (7.1–7.2). | כל חברה תורמת ערך אחד לממוצע. |
| 07 | אחוז חברות עם לפחות 50 עובדים בכל סקטור | סקטור; יחס ספירות | חברות; לא מסירים קטנות; חסרים במכנה לפי הגדרה (4.2) | כל חברות הסקטור למכנה, מתאימות למונה; ללא מיון | בלוק אחד: `GROUP BY`, `COUNTIF`, `COUNT`, `SAFE_DIVIDE` (2.1, 4.2). | המכנה אינו מוגבל לחברות גדולות. |
| 08 | חברות שביצעו לפחות גיוס אחד | חברה; נתוני חברה | חברות וגיוסים; בדיקת קיום בלבד (3.1, 4.3) | ללא מדד; ללא מיון | שאילתה חיצונית ובלוק `EXISTS` (7.2), ללא JOIN מרבה. | כל חברה תואמת מופיעה פעם אחת בהנחת מזהה ייחודי. |
| 09 | חברות שמעולם לא גייסו | חברה; נתוני חברה | חברות וגיוסים; בדיקת היעדר (4.3) | ללא מדד; ללא מיון | שאילתה חיצונית ובלוק `NOT EXISTS` (7.2). | חברות ללא התאמה נשמרות גם אם במקור הגיוסים יש NULL. |
| 10 | כל חברה לצד סך גיוסיה, כולל ללא גיוסים | חברה; סכום מלא | חברות וגיוסים; שימור בסיס ובקרת 1:N (3.4); מקור שלם במדגם | סכום לכל חברה; אין גיוס ידוע = 0; גיוס שסכומו חסר = סכום מלא לא ידוע (`NULL`); ללא מיון | CTE לסכום ולספירת גיוסים וסכומים ידועים ברמת חברה, ואז `LEFT JOIN` ו־`CASE` (3.5, 7.2). | שורה לחברה; אפס רק בהיעדר גיוס ידוע, לא בהיעדר סכום. |
| 11 | מזהי חברות שקיבלו מענקים או גיוסים | מזהה חברה ייחודי; ערך קיים | מענקים וגיוסים; איחוד אוכלוסיות (3.1); מדיניות NULL מפורשת | ללא מדד; ללא מיון | שני ענפי SELECT עם `UNION DISTINCT`; אין צורך ב־CTE. | איחוד המזהים ללא כפילויות. |
| 12 | מספר חברות וסך גיוסים בכל סקטור, כולל חברות שלא גייסו | סקטור; ספירת חברות וסכום | חברות LEFT JOIN גיוסים; 1:N (3.4); אין סינון מסיר | ספירה ייחודית וסכום גיוסים ללא שכפול (2.1); ללא מיון | בלוק אחד: `COUNT(DISTINCT c.id)`, `SUM(f.amount)` + `GROUP BY`, אם כל גיוס מתאים פעם אחת. | ספירת החברות וסך הגיוסים תואמים למדדי המקור; חזרה ל־3.5 אם יש עיוות. |
| 13 | כל החברות לצד גיוסיהן ב־2025, כולל ללא התאמה | חברה×גיוס או שורת חברה ללא התאמה; נתוני גיוס | חברות LEFT JOIN גיוסים; שנה ב־ON (4.4) | ללא מדד; ללא מיון | בלוק אחד: `LEFT JOIN ... ON ... AND year=2025`. | חברות עם גיוסים רק בשנה אחרת נשמרות גם הן. |
| 14 | סקטורים הכוללים יותר מ־100 חברות | סקטור; ספירה | חברות; תנאי על הקבוצה (4.1) | חברות בסקטור; ללא מיון | בלוק אחד: `GROUP BY` + `HAVING COUNT(*) > 100`. | סינון לאחר הספירה. |
| 15 | עשר החברות הגדולות בכלל האוכלוסייה | חברה; עובדים | חברות; מדיניות ערך חסר | אין מדד חוצה שורות; מיון עובדים יורד ומפתח ייחודי (6.2) | בלוק אחד: `ORDER BY` + `LIMIT 10`. | עד עשר חברות; בחירה עקבית בשוויון. |
| 16 | שלוש החברות הגדולות בכל סקטור (בדיוק ככל שיש) | חברה נבחרת; עובדים | חברות; סינון לאחר דירוג (4.1) | דירוג בתוך סקטור, מפתח הכרעה ייחודי; סדר פלט נפרד | בלוק אחד ב־BigQuery: `ROW_NUMBER` + `PARTITION BY` + `QUALIFY`. | לכל סקטור לכל היותר 3 חברות. |
| 17 | חברות בשלושת מקומות הדירוג הראשונים בכל סקטור, כולל שוויון | חברה נבחרת; דירוג | חברות; סינון אחרי חלון | דירוג בסקטור לפי עובדים בלבד; שוויון נשמר (6.2) | בלוק אחד ב־BigQuery: `RANK` + `QUALIFY rank <= 3`. | כל השוות בגבול נכללות; ייתכנו יותר מ־3 חברות. |
| 18 | ממוצע עובדים של שלוש החברות הגדולות בכל סקטור | סקטור; ממוצע | חברות; בחירה לפי דירוג קודם | חברות נבחרות בסקטור בלבד (5.5); סדר דירוג ומפתח הכרעה | שני בלוקים: דירוג+`QUALIFY`, ואז `AVG` עם `GROUP BY`. | לא ממוצע של כלל החברות. |
| 19 | סך גיוסים מצטבר לפי שנה | שנה; סכום ומצטבר | גיוסים; מפתח שנה (2.2); אין הסרת שנים לאחר חישוב שלא במתכוון | סכום לשנה, ואז חלון מצטבר על השנים (5.4–5.5); סדר שנה | בלוק אחד: `GROUP BY` + `SUM(SUM(amount)) OVER(ORDER BY year ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`. | מצטבר אחרון שווה לסכום התקופות הכלולות. |
| 20 | אחוז הגיוסים בכל סקטור מתוך הגיוסים המשויכים לסקטור | סקטור; יחס סכומים | חברות וגיוסים; רק גיוסים המשויכים לחברה ולסקטור; אותו היקף למונה ומכנה (3.4, 4.2) | מונה לסקטור, מכנה על כלל סכומי הסקטורים (5.5); ללא מיון | בלוק אחד: `SAFE_DIVIDE(SUM(amount), SUM(SUM(amount)) OVER())` + `GROUP BY`. | האחוזים מסתכמים ל־100% אם המכנה אינו אפס וכל הסקטורים נכללים. |
| 21 | שינוי בגיוסים לעומת החודש הקלנדרי הקודם בתוך חלון הדיווח ינואר–מרץ 2025 | חודש; סכום ושיעור שינוי | כל הגיוסים המתוארכים בחלון, כולל `startup IS NULL`; לוח מלא; המדגם שלם וסכומים ידועים; חודש ללא גיוסים = 0 | סכום חודשי ואז `LAG` על לוח מלא (5.4–5.5); סדר חודש; אין תקופת השוואה לפני תחילת החלון | CTE לסכומים ושילוב לוח (3.5, 7); חלון וחילוק בטוח. | ינואר 10; פברואר 0; מרץ 117; אין השוואה מחוץ לחלון; מכנה אפס מחזיר NULL. |
| 22 | הגיוס האחרון של כל חברה שגייסה | חברה; פרטי גיוס אחרון | גיוסים; תאריך ידוע ומזהה תקין; בחירה לאחר דירוג | סדר תאריך יורד לכל חברה, מפתח גיוס ייחודי בשוויון (6.2) | בלוק אחד ב־BigQuery: `ROW_NUMBER` + `QUALIFY = 1`. | שורה לחברה שגייסה; הכרעה עקבית בגיוסים באותו יום. |
| 23 | בדיקה שלילית: חברות שלא גייסו כאשר יש NULL במזהי הגיוסים | חברה; מזהה | חברות וגיוסים; בדיקת היעדר; מזהי בסיס תקינים (4.3) | ללא מדד; ללא מיון | `NOT EXISTS`; `NOT IN` ללא סינון NULL נדחה (4.3). | מזהה לא תואם נשמר ב־NOT EXISTS, אך עלול להיעלם ב־NOT IN. |


## בדיקות הרצה מקומיות — SQLite

הערכים הצפויים להלן חושבו ידנית מנתוני המדגם ונקבעו לפני הרצת השאילתות בסבב זה. בבדיקות הקיימות הם מבוססים גם על הציפיות שתועדו בגרסה 2.1, למעט תיקון 21. הם אינם אישור בדיעבד של פלט השאילתה. תוצאות ההרצה מובאות בנפרד. תחביר SQLite אינו הוכחת תאימות GoogleSQL: נעשה שימוש ב־`NULLIF`, `COUNT(CASE WHEN ...)`, בחילוץ מחרוזת לתאריך ובסינון חיצוני של חלונות לפי הצורך.

### נתוני המדגם

```sql
CREATE TABLE companies(id TEXT PRIMARY KEY, sector TEXT, employees INTEGER);
INSERT INTO companies VALUES ('A','Cyber',100),('B','Cyber',80),('C','Cyber',80),('D','Cyber',80),('E','Fintech',40),('F','Fintech',20);
CREATE TABLE funding(id INTEGER PRIMARY KEY, startup TEXT, dt TEXT, amount INTEGER);
INSERT INTO funding VALUES (1,'A','2025-01-10',10),(2,'A','2025-03-10',20),(3,'B','2024-12-10',30),(4,'E','2025-03-10',40),(5,'E','2025-03-10',50),(6,NULL,'2025-03-20',7);
CREATE TABLE months(m TEXT PRIMARY KEY);
INSERT INTO months VALUES ('2025-01-01'),('2025-02-01'),('2025-03-01');
```

### 06 — ממוצע סכומים לחברה

A=30, B=30, E=90; ממוצע לחברה 50, לא ממוצע סבבים.

**תוצאה צפויה (לפני ההרצה):**

```text
50.0
```

```sql
WITH totals AS (SELECT startup, SUM(amount) AS total FROM funding WHERE startup IS NOT NULL GROUP BY startup)
SELECT AVG(total) FROM totals;
```

**תוצאה שהתקבלה (SQLite):**

```text
50.0
```

**סטטוס:** עבר.

### 20 — אחוז מהסך

סכומים 60 ו־90; המכנה 150. הרשומה ללא מזהה אינה שייכת לסקטור ונפסלת מהיקף המדד.

**תוצאה צפויה (לפני ההרצה):**

```text
Cyber | 40.0
Fintech | 60.0
```

```sql
SELECT c.sector, ROUND(100.0*SUM(f.amount)/NULLIF(SUM(SUM(f.amount)) OVER(),0),2) AS pct
FROM companies c JOIN funding f ON c.id=f.startup GROUP BY c.sector ORDER BY c.sector;
```

**תוצאה שהתקבלה (SQLite):**

```text
Cyber | 40.0
Fintech | 60.0
```

**סטטוס:** עבר.

### 21 — תקופה קודמת עם פער

כל הגיוסים בחלון ינואר–מרץ נכללים גם אם מזהה החברה חסר. ינואר 10, פברואר 0 (מדגם שלם), מרץ 20+40+50+7=117. פברואר מושווה לינואר ומרץ לפברואר. אין השוואה לפני תחילת חלון הדיווח; אם נדרשת השוואה גם לינואר מול דצמבר יש להוסיף דצמבר לקלט לפני LAG ולסנן אותו מהפלט לאחר החישוב.

**תוצאה צפויה (לפני ההרצה):**

```text
2025-01-01 | 10 | NULL | NULL
2025-02-01 | 0 | 10 | -100.0
2025-03-01 | 117 | 0 | NULL
```

```sql
WITH monthly AS (SELECT substr(dt,1,7)||'-01' AS m, SUM(amount) AS total FROM funding WHERE dt >= '2025-01-01' AND dt < '2025-04-01' GROUP BY 1),
filled AS (SELECT months.m, COALESCE(monthly.total,0) AS total FROM months LEFT JOIN monthly ON months.m=monthly.m),
prev AS (SELECT m,total,LAG(total) OVER(ORDER BY m) AS previous FROM filled)
SELECT m,total,previous,ROUND(100.0*(total-previous)/NULLIF(previous,0),2) FROM prev ORDER BY m;
```

**תוצאה שהתקבלה (SQLite):**

```text
2025-01-01 | 10 | NULL | NULL
2025-02-01 | 0 | 10 | -100.0
2025-03-01 | 117 | 0 | NULL
```

**סטטוס:** עבר.

### 22 — הגיוס האחרון

בשוויון תאריך של E נבחר מזהה 5 לפי כלל ההכרעה המוצהר.

**תוצאה צפויה (לפני ההרצה):**

```text
A | 2
B | 3
E | 5
```

```sql
WITH ranked AS (SELECT startup,id,ROW_NUMBER() OVER(PARTITION BY startup ORDER BY dt DESC,id DESC) AS rn FROM funding WHERE startup IS NOT NULL AND dt IS NOT NULL)
SELECT startup,id FROM ranked WHERE rn=1 ORDER BY startup;
```

**תוצאה שהתקבלה (SQLite):**

```text
A | 2
B | 3
E | 5
```

**סטטוס:** עבר.

### 12 — Fan-out: חיבור נאיבי מול ספירה תקינה

ספירת ישויות 4 ו־2; סכומי גיוס 60 ו־90. סכומי עובדים נאיביים 440 ו־100 במקום 340 ו־60.

**תוצאה צפויה (לפני ההרצה):**

```text
Cyber | 5 | 4 | 60 | 440
Fintech | 3 | 2 | 90 | 100
```

```sql
SELECT c.sector,COUNT(*) AS joined_rows,COUNT(DISTINCT c.id) AS companies,SUM(f.amount) AS funding,SUM(c.employees) AS inflated_employees
FROM companies c LEFT JOIN funding f ON c.id=f.startup GROUP BY c.sector ORDER BY c.sector;
```

**תוצאה שהתקבלה (SQLite):**

```text
Cyber | 5 | 4 | 60 | 440
Fintech | 3 | 2 | 90 | 100
```

**סטטוס:** עבר.

### 12 — Fan-out: תיקון סכום העובדים

עיבוד מוקדם לשורה לחברה משמר ספירות וסכומים בשני הצדדים.

**תוצאה צפויה (לפני ההרצה):**

```text
Cyber | 4 | 60 | 340
Fintech | 2 | 90 | 60
```

```sql
WITH totals AS (SELECT startup,SUM(amount) AS total FROM funding WHERE startup IS NOT NULL GROUP BY startup)
SELECT c.sector,COUNT(*) AS companies,SUM(t.total) AS funding,SUM(c.employees) AS employees
FROM companies c LEFT JOIN totals t ON c.id=t.startup GROUP BY c.sector ORDER BY c.sector;
```

**תוצאה שהתקבלה (SQLite):**

```text
Cyber | 4 | 60 | 340
Fintech | 2 | 90 | 60
```

**סטטוס:** עבר.

### 13 — ON מול WHERE: המימוש התקין

כל שש החברות נשמרות, כולל B שגייסה רק ב־2024.

**תוצאה צפויה (לפני ההרצה):**

```text
A | 1
A | 2
B | NULL
C | NULL
D | NULL
E | 4
E | 5
F | NULL
```

```sql
SELECT c.id,f.id FROM companies c LEFT JOIN funding f ON c.id=f.startup AND substr(f.dt,1,4)='2025' ORDER BY c.id,f.id;
```

**תוצאה שהתקבלה (SQLite):**

```text
A | 1
A | 2
B | NULL
C | NULL
D | NULL
E | 4
E | 5
F | NULL
```

**סטטוס:** עבר.

### 13 — ON מול WHERE: מקרה שלילי

רק A ו־E נשמרות; זו תוצאה שגויה לדרישת השימור.

**תוצאה צפויה (לפני ההרצה):**

```text
A | 1
A | 2
E | 4
E | 5
```

```sql
SELECT c.id,f.id FROM companies c LEFT JOIN funding f ON c.id=f.startup WHERE substr(f.dt,1,4)='2025' ORDER BY c.id,f.id;
```

**תוצאה שהתקבלה (SQLite):**

```text
A | 1
A | 2
E | 4
E | 5
```

**סטטוס:** עבר.

### 23 — NOT EXISTS: המימוש התקין

שלוש חברות ללא גיוס נשמרות.

**תוצאה צפויה (לפני ההרצה):**

```text
C
D
F
```

```sql
SELECT c.id FROM companies c WHERE NOT EXISTS (SELECT 1 FROM funding f WHERE f.startup=c.id) ORDER BY c.id;
```

**תוצאה שהתקבלה (SQLite):**

```text
C
D
F
```

**סטטוס:** עבר.

### 23 — NOT IN: מקרה שלילי

NULL בשאילתת המשנה גורם להסרת כל החברות שאינן תואמות.

**תוצאה צפויה (לפני ההרצה):**

```text
(0 rows)
```

```sql
SELECT c.id FROM companies c WHERE c.id NOT IN (SELECT startup FROM funding) ORDER BY c.id;
```

**תוצאה שהתקבלה (SQLite):**

```text
(0 rows)
```

**סטטוס:** עבר.

### 17 — שוויון בדירוג

RANK <= 3 מחזיר ארבע חברות; ROW_NUMBER <= 3 מחזיר שלוש. אין להוסיף מזהה לדירוג העסקי RANK.

**תוצאה צפויה (לפני ההרצה):**

```text
A | 1 | 1 | 1
B | 2 | 2 | 2
C | 2 | 3 | 2
D | 2 | 4 | 2
```

```sql
WITH ranked AS (SELECT id,RANK() OVER(ORDER BY employees DESC) AS r,ROW_NUMBER() OVER(ORDER BY employees DESC,id) AS rn,DENSE_RANK() OVER(ORDER BY employees DESC) AS dr FROM companies WHERE sector='Cyber')
SELECT id,r,rn,dr FROM ranked ORDER BY id;
```

**תוצאה שהתקבלה (SQLite):**

```text
A | 1 | 1 | 1
B | 2 | 2 | 2
C | 2 | 3 | 2
D | 2 | 4 | 2
```

**סטטוס:** עבר.

### 07 — אחוז החברות המעסיקות לפחות 50 עובדים

כל החברות במכנה; Cyber ארבע מתוך ארבע, Fintech אפס מתוך שתיים. בדיקה מקומית של המקבילה ל־COUNTIF ו־SAFE_DIVIDE.

**תוצאה צפויה (לפני ההרצה):**

```text
Cyber | 4 | 4 | 100.0
Fintech | 0 | 2 | 0.0
```

```sql
SELECT sector, COUNT(CASE WHEN employees>=50 THEN 1 END) AS qualified, COUNT(*) AS total, 100.0*COUNT(CASE WHEN employees>=50 THEN 1 END)/NULLIF(COUNT(*),0) AS pct FROM companies GROUP BY sector ORDER BY sector;
```

**תוצאה שהתקבלה (SQLite):**

```text
Cyber | 4 | 4 | 100.0
Fintech | 0 | 2 | 0.0
```

**סטטוס:** עבר.

### 10 — היעדר גיוס לעומת סכום חסר

בדיקת בקרה נפרדת: למדגם הקיים מוסיפים באופן מקומי גיוס בסכום NULL ל־B (סכום חלקי ידוע) ול־C (כל הסכומים חסרים). D ו־F לא גייסו ולכן סכומם 0. אצל B ו־C הסכום המלא אינו ידוע. השינוי אינו משפיע על שאר הבדיקות.

**תוצאה צפויה (לפני ההרצה):**

```text
A | 30
B | NULL
C | NULL
D | 0
E | 90
F | 0
```

```sql
WITH test_funding AS (
    SELECT startup, amount FROM funding
    UNION ALL SELECT 'B', NULL
    UNION ALL SELECT 'C', NULL
), totals AS (
    SELECT startup, COUNT(*) AS n, COUNT(amount) AS known_n, SUM(amount) AS total
    FROM test_funding WHERE startup IS NOT NULL GROUP BY startup
)
SELECT c.id, CASE WHEN t.n IS NULL THEN 0 WHEN t.known_n < t.n THEN NULL ELSE t.total END AS total
FROM companies c LEFT JOIN totals t ON c.id=t.startup ORDER BY c.id;
```

**תוצאה שהתקבלה (SQLite):**

```text
A | 30
B | NULL
C | NULL
D | 0
E | 90
F | 0
```

**סטטוס:** עבר.

## בדיקות GoogleSQL — ממתינות להרצה

[סקריפט ההרצה העצמאי ב־BigQuery](business-to-sql-bigquery-tests-v2.2.sql) משתמש באותם נתוני דוגמה עם טיפוס DATE מקורי. הוא יוצר טבלאות זמניות בלבד, מכיל ציפיות קבועות מראש ו־ASSERT להשוואה לשאילתות הנבדקות. נדרש פרויקט BigQuery עם הרשאה להריץ שאילתות. יש להריץ את הסקריפט בשלמותו בעורך SQL. לא נקבע פרויקט ולא בוצעה הרצה בענן.

| מקרה | פונקציות | תוצאה צפויה | תוצאה שהתקבלה ב־BigQuery | סטטוס |
|---|---|---|---|---|
| 07 | `COUNTIF`, `SAFE_DIVIDE` | Cyber: 4/4, 100%; Fintech: 0/2, 0% | לא נמדדה | ממתין |
| 20 | `SAFE_DIVIDE`, חלון על אגרגציה | Cyber: 40%; Fintech: 60% | לא נמדדה | ממתין |
| 21 | `DATE_TRUNC`, `LAG`, `SAFE_DIVIDE` | ינואר: 10, NULL, NULL; פברואר: 0, 10, ‎-100%; מרץ: 117, 0, NULL (סכום, קודם, שינוי) | לא נמדדה | ממתין |

התוצאות הצפויות הן דרישות לבדיקה, לא עדות להרצה. התנהגות הפונקציות נבדקה מול [תיעוד האגרגציות](https://docs.cloud.google.com/bigquery/docs/reference/standard-sql/aggregate_functions), [פונקציות מתמטיות](https://docs.cloud.google.com/bigquery/docs/reference/standard-sql/mathematical_functions), [פונקציות תאריך](https://docs.cloud.google.com/bigquery/docs/reference/standard-sql/date_functions) ו־[שאילתות מרובות פקודות](https://docs.cloud.google.com/bigquery/docs/multi-statement-queries).
