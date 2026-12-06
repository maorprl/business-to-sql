# פתרונות למורה — v0.2

נתוני FDB: הסכימה נבדקה מול blob `e59476e21ec251aece28f7ebd4b743100a1fda4d`. אין גישה לנתוני אמת. שמות הסקטורים והקטגוריות, משמעות `raised` ו־`publicly_raised`, יחידות הסכום ומפתחות הקשרים הם הנחות תרגול כפי שהוגדרו בגרסה 0.1; יש לאמת מול מילון הנתונים לפני שימוש תפעולי. ספי סכום הם ביחידות מקור אחידות, במדגם בלבד; אין לייחס מטבע או סדר גודל לסכומים. תאריכים הם מחרוזות ISO תקינות במדגם הרגיל, אלא אם נאמר אחרת. מפתחות חברות וסבבים ייחודיים במדגם, לא הוכחה ב־FDB. שאלות על מזהה חברה שאינו חסר אינן בהכרח שאלות על חברה מאומתת; `X` מדגים זאת. אין עמודות מקור מומצאות; כינויים הם פלט מחושב.

## P01 — Q01

צוות פיתוח עסקי מכין רשימת סטארטאפים לפנייה: בסקטורים Health ו־Cyber, חברות שהוקמו מ־2018 עד 2024, שטרם תועדה להן שנת רכישה. סדר העדיפויות לכניסה לרשימה: לפחות 50 עובדים, או מספר עובדים חסר אך סכום גיוס ידוע של לפחות 100. נדרש שם, סקטור, שנת הקמה, עובדים וסכום גיוס; מיין לפי סקטור ושנת הקמה מהחדשה לישנה. היעדר שנת רכישה אינו הוכחה לעצמאות — הוא קריטריון ראשוני בלבד.

**1. תוצאה:** חברה; עמודות: `name`, `sector`, `founded_year`, `employees_exact`, `raised`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** תנאי בסיס לכל האוכלוסייה, שתי חלופות זכאות; חסר אינו אפס. במדגם Beta ו־Gamma עומדות בתנאי. Epsilon חסרה בשני המדדים ולכן אינה זכאית.

**4. מימוש ובקרה:**

```sql
SELECT name,sector,founded_year,employees_exact,raised
FROM `fdb.New_Company`
WHERE type='Startup' AND sector IN ('Health','Cyber')
  AND founded_year BETWEEN 2018 AND 2024 AND acquired_year IS NULL
  AND (employees_exact>=50 OR (employees_exact IS NULL AND raised>=100))
ORDER BY sector,founded_year DESC,name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector | founded_year | employees_exact | raised |
|---|---|---|---|---|
| Gamma | Health | 2021 | 100 | 300 |
| Beta | Health | 2020 | 50 | 200 |

## P02 — Q02

מנהל הדוחות צריך להגדיר אילו חברות ואילו חודשי פעילות נכללים במעקב גיוסים לשנת 2025. החזר רשימת צירופים של מזהה חברה וחודש (YYYY-MM) שבהם תועד לפחות סבב אחד; גם סבב ללא סכום נחשב פעילות. אל תכלול מזהה חברה חסר. בשלב זה אין לבדוק התאמה לטבלת החברות.

**1. תוצאה:** חברה וחודש; עמודות: `startup`, `month`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** נדרשת רשימת צירופים, לא ספירה ולא רשומת סבב; חזרות של אותה חברה בחודש מתאחדות. X נשאר במכוון, לא ניתן לאמת קיום חברה ממקור יחיד.

**4. מימוש ובקרה:**

```sql
SELECT DISTINCT startup,SUBSTR(date,1,7) AS month
FROM `fdb.New_Funding_Round`
WHERE date LIKE '2025-%' AND startup IS NOT NULL
ORDER BY startup,month;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| startup | month |
|---|---|
| A | 2025-01 |
| B | 2025-01 |
| C | 2025-01 |
| D | 2025-02 |
| G | 2025-03 |
| X | 2025-03 |

## P03 — Q03

לצורך הכנת רשומות חברות לבדיקת פרסום, הצג לכל חברה מזהה, תיאור קצר נקי מרווחים (אם אין תיאור, השתמש בכתובת האתר הנקייה; אם גם היא חסרה השאר NULL) ואת הסכום שגויס אך לא פורסם, כלומר ההפרש בין סכום הגיוס הכולל לסכום הפומבי. אין להציג אפס במקום סכום חסר.

**1. תוצאה:** חברה; עמודות: `id`, `display_text`, `undisclosed`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** שני ערכים מחושבים בלתי תלויים באותה שורה; NULL אחרי ניקוי טקסט; חיסור מחזיר NULL אם קלט חסר.

**4. מימוש ובקרה:**

```sql
SELECT id,COALESCE(NULLIF(TRIM(tag_line),''),NULLIF(TRIM(homepage),'')) AS display_text,
 raised-publicly_raised AS undisclosed
FROM `fdb.New_Company` ORDER BY id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| id | display_text | undisclosed |
|---|---|---|
| A | Care | 30 |
| B | https://beta.test | 150 |
| C | NULL | 0 |
| D | Security | 0 |
| E | NULL | NULL |
| F | Food | 50 |
| G | Health | 150 |
| H | NULL | NULL |

## P03T — Q03

צוות הנתונים מכין תור מעקב אחר גיוסים. לכל סבב מינואר 2025 הצג את מזהה הסבב, תאריך הסבב כ־DATE, תחילת חודש הדיווח, תאריך המעקב המתוכנן 30 יום לאחר הגיוס ומספר הימים שחלפו עד היום. בבדיקת המדגם בלבד השתמש ב־1 במרץ 2025 כתחליף ליום הנוכחי. מחרוזות date במדגם הן ISO תקין.

**1. תוצאה:** סבב; עמודות: `id`, `date(date)`, `date(date,'start of month')`, `date(date,'+30 days')`, `CAST(julianday('2025-03-01')-julianday(date) AS INTEGER)`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** יש להמיר טיפוס לפני חישובי תאריך; יום נוכחי הוא פרמטר בדיקה ולא ערך קבוע בפרודקשן.

**4. מימוש ובקרה:**

```sql
SELECT id,CAST(date AS DATE) AS round_date,
 DATE_TRUNC(CAST(date AS DATE),MONTH) AS report_month,
 DATE_ADD(CAST(date AS DATE),INTERVAL 30 DAY) AS follow_up,
 DATE_DIFF(CURRENT_DATE('Asia/Jerusalem'),CAST(date AS DATE),DAY) AS age_days
FROM `fdb.New_Funding_Round`
WHERE CAST(date AS DATE) >= DATE '2025-01-01' AND CAST(date AS DATE) < DATE '2025-02-01'
ORDER BY id;
```

חלופת SQLite נבדקה, לא תחביר BigQuery עצמו.

| id | date(date) | date(date,'start of month') | date(date,'+30 days') | CAST(julianday('2025-03-01')-julianday(date) AS INTEGER) |
|---|---|---|---|---|
| r05 | 2025-01-15 | 2025-01-01 | 2025-02-14 | 45 |
| r06 | 2025-01-10 | 2025-01-01 | 2025-02-09 | 50 |
| r12 | 2025-01-20 | 2025-01-01 | 2025-02-19 | 40 |

## P04 — Q04

בקרת איכות דיווחים: תן לכל סבב ב־2025 סטטוס יחיד לתור טיפול. אם מזהה החברה חסר — Missing company; אחרת אם סכום הגיוס חסר — Missing amount; אחרת אם הסכום לפחות 200 — Priority; אחרת Ready. נדרש מזהה סבב, מזהה חברה, סכום וסטטוס. אין להעלים סבבים בעייתיים. אין לבצע בשלב זה בדיקת התאמה לטבלת החברות.

**1. תוצאה:** סבב; עמודות: `id`, `startup`, `amount`, `review_status`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** סיווג עם קדימות בין תנאים, אינו סינון; מזהה X ידוע אף שהוא יתום.

**4. מימוש ובקרה:**

```sql
SELECT id,startup,amount,
 CASE WHEN startup IS NULL THEN 'Missing company'
      WHEN amount IS NULL THEN 'Missing amount'
      WHEN amount>=200 THEN 'Priority' ELSE 'Ready' END AS review_status
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%' ORDER BY id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| id | startup | amount | review_status |
|---|---|---|---|
| r05 | B | NULL | Missing amount |
| r06 | C | 50 | Ready |
| r07 | D | 150 | Ready |
| r08 | G | 300 | Priority |
| r09 | G | 100 | Ready |
| r10 | X | 80 | Ready |
| r11 | NULL | 10 | Missing company |
| r12 | A | 100 | Ready |

## P05A — Q05

הכן סיכום בקרת גיוסים לשנת 2025 לפי חודש. לכל חודש פעיל הצג מספר סבבים, מספר סבבים שסכומם ידוע, מספר מזהי חברות שונים ידועים, סכום גיוסים ידוע וממוצע סכומי הגיוסים הידועים. מדד החברות מתייחס למזהים בטבלת הסבבים, לא לחברות מאומתות.

**1. תוצאה:** חודש; עמודות: `month`, `rounds`, `known_amounts`, `company_ids`, `total`, `avg_amount`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** יחידות שונות באותה קבוצה; סכום חסר לא נספר כערך ידוע; מזהה חסר לא נספר כישות. אין להסיר סבבים בלי סכום.

**4. מימוש ובקרה:**

```sql
SELECT SUBSTR(date,1,7) AS month,COUNT(*) AS rounds,
 COUNT(amount) AS known_amounts,COUNT(DISTINCT startup) AS company_ids,
 SUM(amount) AS total,AVG(amount) AS avg_amount
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%'
GROUP BY SUBSTR(date,1,7) ORDER BY month;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| month | rounds | known_amounts | company_ids | total | avg_amount |
|---|---|---|---|---|---|
| 2025-01 | 3 | 2 | 3 | 150 | 75 |
| 2025-02 | 1 | 1 | 1 | 150 | 150 |
| 2025-03 | 3 | 3 | 2 | 480 | 160 |
| 2025-04 | 1 | 1 | 0 | 10 | 10 |

## P05B — Q05

לישיבת הנהלה הצג לכל סקטור את מספר החברות שהוקמו מ־2018 ואילך, מספרן של אלה שמעסיקות לפחות 50 עובדים, כמה מתוך האחרונות מסרו סכום גיוס, וסכום הגיוסים הידועים שלהן. הצג גם סקטור שאין בו חברות שעומדות בתנאי העובדים.

**1. תוצאה:** סקטור; עמודות: `sector`, `companies`, `large_companies`, `known_raised`, `total_raised`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** סינון שנת הקמה על כל הקלט; תנאי עובדים על חלק מהמדדים; COUNT של ערך לעומת ספירת רשומות; SUM של אוכלוסייה ריקה נשאר NULL.

**4. מימוש ובקרה:**

```sql
SELECT sector,COUNT(*) AS companies,
 COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS large_companies,
 COUNT(CASE WHEN employees_exact>=50 THEN raised END) AS known_raised,
 SUM(CASE WHEN employees_exact>=50 THEN raised END) AS total_raised
FROM `fdb.New_Company` WHERE founded_year>=2018
GROUP BY sector ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | companies | large_companies | known_raised | total_raised |
|---|---|---|---|---|
| Cyber | 3 | 1 | 1 | 0 |
| Food | 1 | 0 | 0 | NULL |
| Health | 2 | 2 | 2 | 500 |

## P06 — Q06

בחר חודשים לשיחת בירור איכות מול ספק הנתונים: חודשים ב־2025 שבהם קיימים לפחות שני סבבים, ולפחות סבב אחד חסר סכום או מזהה חברה. הצג חודש, מספר סבבים, מספר סבבים חסרי סכום ומספר סבבים חסרי מזהה חברה. כל הסבבים של החודש נספרים, גם התקינים.

**1. תוצאה:** חודש; עמודות: `month`, `rounds`, `missing_amount`, `missing_company`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** זכאות של קבוצה; שני מדדים מותנים אינם תנאי WHERE. ינואר עובר, אפריל לא בגלל גודל הקבוצה.

**4. מימוש ובקרה:**

```sql
SELECT SUBSTR(date,1,7) AS month,COUNT(*) AS rounds,
 COUNT(CASE WHEN amount IS NULL THEN 1 END) AS missing_amount,
 COUNT(CASE WHEN startup IS NULL THEN 1 END) AS missing_company
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%'
GROUP BY SUBSTR(date,1,7)
HAVING COUNT(*)>=2 AND COUNT(CASE WHEN amount IS NULL OR startup IS NULL THEN 1 END)>=1
ORDER BY month;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| month | rounds | missing_amount | missing_company |
|---|---|---|---|
| 2025-01 | 3 | 1 | 0 |

## P08A — Q08

הכן רשימת חברות לצוות קשרי משקיעים: חברות שהוקמו מ־2018 ואילך. לכל חברה הצג שם, סקטור, מספר סבבי 2025, מספר סבבים שסכומם ידוע וסכום גיוסים ידוע. שמור גם חברות ללא סבבים; במקרה זה סכום אפס, אך אם יש פעילות וכל הסכומים חסרים — NULL.

**1. תוצאה:** חברה; עמודות: `name`, `sector`, `rounds`, `known_amounts`, `total`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** מפתח c.id=f.startup; 1:N. שנת הקמה מסננת חברות, שנת גיוס רק התאמות. COUNT של מזהה סבב, לא COUNT(*).

**4. מימוש ובקרה:**

```sql
SELECT c.name,c.sector,COUNT(f.id) AS rounds,COUNT(f.amount) AS known_amounts,
 CASE WHEN COUNT(f.id)=0 THEN 0 ELSE SUM(f.amount) END AS total
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f
 ON c.id=f.startup AND f.date LIKE '2025-%'
WHERE c.founded_year>=2018 GROUP BY c.id,c.name,c.sector ORDER BY c.name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector | rounds | known_amounts | total |
|---|---|---|---|---|
| Beta | Health | 1 | 0 | NULL |
| Cedar | Cyber | 1 | 1 | 50 |
| Delta | Cyber | 1 | 1 | 150 |
| Epsilon | Cyber | 0 | 0 | 0 |
| Gamma | Health | 2 | 2 | 400 |
| Horizon | Food | 0 | 0 | 0 |

## P08B — Q08

הכן טבלת מחקר לכל סבב 2024 עם חברה תואמת: שם החברה, מזהה הסבב, סכום הסבב ומספר משקיעים שונים ידועים. הצג גם סבב ללא משקיע ידוע. אותו משקיע יכול להופיע יותר מפעם אחת בטבלת הגישור. סכום הסבב חייב להישמר בדיוק כפי שנרשם.

**1. תוצאה:** סבב; עמודות: `name`, `id`, `amount`, `investors`.

**2. מקורות:** `New_Funding_Round`, `New_Company`, `New_Funding_Round_known_investors`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** שלוש טבלאות; 1:N מהחברה לסבב ועוד 1:N לגישור. שימור grain של סבב; לא לסכום סכום משוכפל.

**4. מימוש ובקרה:**

```sql
SELECT c.name,f.id,f.amount,COUNT(DISTINCT i.known_investors) AS investors
FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c ON f.startup=c.id
LEFT JOIN `fdb.New_Funding_Round_known_investors` i ON f.id=i.origin_entity_id
WHERE f.date LIKE '2024-%' GROUP BY f.id,c.name,f.amount ORDER BY f.id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | id | amount | investors |
|---|---|---|---|
| Alpha | r01 | 100 | 2 |
| Alpha | r02 | 200 | 1 |
| Alpha | r03 | 200 | 1 |
| Beta | r04 | 300 | 2 |

## P09 — Q09

צוות קשרי משקיעים רוצה לפנות לחברות עם פעילות גיוס קודמת שלא תועד להן סבב ב־2025. הצג שם וסקטור של חברות שקיים עבורן לפחות סבב לפני 2025 אך אין להן אף סבב ב־2025. גם סבב שסכומו חסר נחשב פעילות. כל חברה פעם אחת.

**1. תוצאה:** חברה; עמודות: `name`, `sector`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** קיום ואי־קיום בשתי אוכלוסיות; סכום אינו רלוונטי; לא לצרף פרטי סבב. NULL במזהי סבבים אינו מבטל NOT EXISTS.

**4. מימוש ובקרה:**

```sql
SELECT c.name,c.sector FROM `fdb.New_Company` c
WHERE EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date<'2025-01-01')
AND NOT EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025-%')
ORDER BY c.name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector |
|---|---|
| Futura | Food |

## P10 — Q10

בנה טבלת מעבר בין אוכלוסיות גיוס 2024 ו־2025 לצורך השוואת פעילות: כל מזהה חברה לא חסר שהופיע באחת השנים, מספר סבבים בכל שנה וסטטוס New (רק 2025), Returning (שתיהן), Inactive (רק 2024). אל תדרוש התאמה לטבלת החברות, זהו דוח כיסוי של מקור הסבבים.

**1. תוצאה:** מזהה חברה; עמודות: `company_id`, `rounds_2024`, `rounds_2025`, `status`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** סיכום כל אוכלוסייה לפני FULL JOIN; אפס כשאין פעילות בשנה; סטטוס תלוי בשייכות. לא INNER JOIN שמאבד צדדים.

**4. מימוש ובקרה:**

```sql
WITH a AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2024-%' AND startup IS NOT NULL GROUP BY startup),
 b AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%' AND startup IS NOT NULL GROUP BY startup)
SELECT COALESCE(a.startup,b.startup) AS company_id,COALESCE(a.n,0) AS rounds_2024,COALESCE(b.n,0) AS rounds_2025,
 CASE WHEN a.n IS NULL THEN 'New' WHEN b.n IS NULL THEN 'Inactive' ELSE 'Returning' END AS status
FROM a FULL OUTER JOIN b ON a.startup=b.startup ORDER BY company_id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| company_id | rounds_2024 | rounds_2025 | status |
|---|---|---|---|
| A | 3 | 1 | Returning |
| B | 1 | 1 | Returning |
| C | 0 | 1 | New |
| D | 0 | 1 | New |
| G | 0 | 2 | New |
| X | 0 | 1 | New |

## P11 — Q11

לצוות פיתוח עסקי: הצג זוגות של חברות שונות מאותו סקטור בסקטורים Health ו־Cyber, שתיהן עם מספר עובדים ידוע ולפחות 50, והן רשומות במדינות שונות. נדרש סקטור ושמות שתי החברות; כל זוג פעם אחת בלבד, לא שני כיוונים. זו רשימת מועמדות ראשונית לשיתוף פעולה, לא קשר מתועד.

**1. תוצאה:** זוג חברות; עמודות: `sector`, `company_a`, `company_b`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** חיבור עצמי; תנאי על שני צדדים; id קטן מ־id מבטיח שאין זוג הפוך או עצמי.

**4. מימוש ובקרה:**

```sql
SELECT a.sector,a.name AS company_a,b.name AS company_b
FROM `fdb.New_Company` a JOIN `fdb.New_Company` b ON a.sector=b.sector AND a.id<b.id
WHERE a.sector IN ('Health','Cyber') AND a.employees_exact>=50 AND b.employees_exact>=50
 AND a.country<>b.country ORDER BY a.sector,a.name,b.name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | company_a | company_b |
|---|---|---|
| Health | Alpha | Gamma |
| Health | Beta | Gamma |

## P12A — Q12

צוות השקעות מבקש רשימת חברות צעירות בעלות כוח אדם חריג לסקטור שלהן. הצג חברות שהוקמו מ־2018 ואילך ומספר עובדיהן גבוה מהממוצע של כלל החברות בסקטור שלהן, בכל שנות ההקמה. הצג שם, עובדים וממוצע סקטור. אפס עובדים הוא ערך ידוע; ערך חסר לא משתתף בממוצע.

**1. תוצאה:** חברה; עמודות: `name`, `employees_exact`, `sector_avg`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** אוכלוסיית הפלט שונה מאוכלוסיית המדד; ממוצע מחושב לכל סקטור לפני סינון שנה. אפשר scalar מתואם או סיכום וחיבור.

**4. מימוש ובקרה:**

```sql
SELECT c.name,c.employees_exact,
 (SELECT AVG(x.employees_exact) FROM `fdb.New_Company` x WHERE x.sector=c.sector) AS sector_avg
FROM `fdb.New_Company` c WHERE c.founded_year>=2018 AND c.employees_exact>
 (SELECT AVG(x.employees_exact) FROM `fdb.New_Company` x WHERE x.sector=c.sector)
ORDER BY c.name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | employees_exact | sector_avg |
|---|---|---|
| Cedar | 50 | 35 |
| Gamma | 100 | 83.333 |
| Horizon | 10 | 5 |

## P12B — Q12

לדיון על ריכוז הפעילות: מצא סקטורים שבהם מספר החברות גבוה מהממוצע של מספר החברות בכל הסקטורים הידועים. הצג סקטור, מספר חברות וסף ההשוואה. אין לשקלל את ממוצע הסקטורים לפי מספר החברות.

**1. תוצאה:** סקטור; עמודות: `sector`, `n`, `threshold`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** ספירה לכל סקטור, ממוצע על תוצאת הספירה, סינון לאחר חישוב. הסף הוא 8/3 ולא ממוצע עובדים.

**4. מימוש ובקרה:**

```sql
WITH counts AS (SELECT sector,COUNT(*) AS n FROM `fdb.New_Company` WHERE sector IS NOT NULL GROUP BY sector)
SELECT sector,n,(SELECT AVG(n) FROM counts) AS threshold
FROM counts WHERE n>(SELECT AVG(n) FROM counts) ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | n | threshold |
|---|---|---|
| Cyber | 3 | 2.6667 |
| Health | 3 | 2.6667 |

## P13 — Q13

השווה עומק פעילות גיוס בין סקטורים: לכל סקטור, מה ממוצע מספר הסבבים לחברה בשנת 2025, וכמה חברות נכללו בחישוב? כל החברות בסקטור נכללות, כולל ללא סבב (אפס). סבבים ללא חברה תואמת אינם חלק מהמדד. סבב חסר סכום עדיין נחשב.

**1. תוצאה:** סקטור; עמודות: `sector`, `companies`, `avg_rounds`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** שני grain: חברה ואז סקטור. אסור AVG על פירוט סבבים; ספירה לאחר LEFT JOIN שומרת אפס.

**4. מימוש ובקרה:**

```sql
WITH company_counts AS (
 SELECT c.id,c.sector,COUNT(f.id) AS rounds FROM `fdb.New_Company` c
 LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025-%'
 GROUP BY c.id,c.sector
)
SELECT sector,COUNT(*) AS companies,AVG(rounds) AS avg_rounds
FROM company_counts GROUP BY sector ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | companies | avg_rounds |
|---|---|---|
| Cyber | 3 | 0.66667 |
| Food | 2 | 0 |
| Health | 3 | 1.3333 |

## P08C — Q08 Q13

צוות מודיעין עסקי מבקש מדדי פעילות לכל חברה: מספר סבבים שתועדו, סכום הגיוסים הידועים, ומספר כתבות ייחודיות על החברה. שמור חברות ללא פעילות; אפס סבבים משמעו סכום אפס, סבבים שכולם חסרי סכום משמעם NULL. כתבה מקושרת פעמיים נספרת פעם אחת. הסכום חייב לכלול כל סבב, גם שני סבבים בעלי אותו סכום.

**1. תוצאה:** חברה; עמודות: `name`, `rounds`, `total`, `news_count`.

**2. מקורות:** `New_Funding_Round`, `New_Company_news`, `New_Company`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** סבבים וכתבות מקורות פירוט עצמאיים: חיבור ישיר מכפיל סכומים. סכם כל מקור בנפרד ואז חבר. SUM(DISTINCT amount) שגוי.

**4. מימוש ובקרה:**

```sql
WITH rounds AS (
 SELECT startup,COUNT(*) AS n,SUM(amount) AS total FROM `fdb.New_Funding_Round` GROUP BY startup
), news AS (
 SELECT origin_entity_id,COUNT(DISTINCT news_id) AS n FROM `fdb.New_Company_news` GROUP BY origin_entity_id
)
SELECT c.name,COALESCE(r.n,0) AS rounds,
 CASE WHEN r.n IS NULL THEN 0 ELSE r.total END AS total,COALESCE(n.n,0) AS news_count
FROM `fdb.New_Company` c LEFT JOIN rounds r ON r.startup=c.id
LEFT JOIN news n ON n.origin_entity_id=c.id ORDER BY c.name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | rounds | total | news_count |
|---|---|---|---|
| Alpha | 4 | 600 | 2 |
| Beta | 2 | 300 | 1 |
| Cedar | 1 | 50 | 0 |
| Delta | 1 | 150 | 0 |
| Epsilon | 0 | 0 | 1 |
| Futura | 1 | 40 | 0 |
| Gamma | 2 | 400 | 0 |
| Horizon | 0 | 0 | 0 |

## P14A — Q14

לרענון כרטיסי חברה הצג לכל חברה את הסבב האחרון ב־2024–2025, כולל מזהה, תאריך וסכום. אם יש כמה סבבים באותו תאריך בחר את המזהה הגבוה יותר; גם אם בסבב האחרון הסכום חסר, אין להחליפו בסבב קודם. רק חברות עם סבב ועם רשומת חברה תקינה.

**1. תוצאה:** חברה; עמודות: `name`, `id`, `date`, `amount`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** בחירת רשומת מקור, לא MAX של כל שדה. סינון התקופה לפני דירוג; סדר חד־משמעי.

**4. מימוש ובקרה:**

```sql
WITH ranked AS (SELECT c.name,f.id,f.date,f.amount,
 ROW_NUMBER() OVER(PARTITION BY c.id ORDER BY f.date DESC,f.id DESC) AS rn
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
 WHERE f.date>='2024-01-01' AND f.date<'2026-01-01')
SELECT name,id,date,amount FROM ranked WHERE rn=1 ORDER BY name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | id | date | amount |
|---|---|---|---|
| Alpha | r12 | 2025-01-20 | 100 |
| Beta | r05 | 2025-01-15 | NULL |
| Cedar | r06 | 2025-01-10 | 50 |
| Delta | r07 | 2025-02-15 | 150 |
| Gamma | r09 | 2025-03-21 | 100 |

## P14B — Q14

לוח מובילות: בכל סקטור הצג את החברות בשתי רמות מספר העובדים הגבוהות ביותר, כולל כל החברות השוות באותה רמה. הצג שם, סקטור, מספר עובדים ומקום. אל תכלול מספר עובדים חסר. שתי רמות שונות, לא בדיוק שתי חברות.

**1. תוצאה:** חברה; עמודות: `name`, `sector`, `employees_exact`, `place`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** DENSE_RANK לעומת ROW_NUMBER/RANK; שוויון לא נשבר במפתח בתוך הדירוג; סינון דירוג בשלב חיצוני.

**4. מימוש ובקרה:**

```sql
WITH ranked AS (SELECT name,sector,employees_exact,
 DENSE_RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS place
 FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL)
SELECT name,sector,employees_exact,place FROM ranked WHERE place<=2 ORDER BY sector,place,name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector | employees_exact | place |
|---|---|---|---|
| Cedar | Cyber | 50 | 1 |
| Delta | Cyber | 20 | 2 |
| Horizon | Food | 10 | 1 |
| Futura | Food | 0 | 2 |
| Alpha | Health | 100 | 1 |
| Gamma | Health | 100 | 1 |
| Beta | Health | 50 | 2 |

## P15 — Q15

מנהל השקעות בוחן את התפתחות גודל הסבבים: לכל סבב שבו מזהה החברה אינו חסר, הצג מזהה חברה, מזהה סבב, סכום נוכחי, סכום הסבב הקודם של אותה חברה והפרש ביניהם. סדר לפי תאריך ומזהה; אם הסכום הקודם חסר או שאין קודם, ההפרש חסר. אין להשוות לסבב של חברה אחרת.

**1. תוצאה:** סבב; עמודות: `startup`, `id`, `amount`, `previous`, `difference`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** רשומה קודמת לפי partition וסדר; NULL אינו אפס; הפרש מוחלט, אחוזים בהמשך.

**4. מימוש ובקרה:**

```sql
WITH x AS (SELECT startup,id,date,amount,LAG(amount) OVER(PARTITION BY startup ORDER BY date,id) AS previous
 FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL)
SELECT startup,id,amount,previous,amount-previous AS difference FROM x ORDER BY startup,date,id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| startup | id | amount | previous | difference |
|---|---|---|---|---|
| A | r01 | 100 | NULL | NULL |
| A | r02 | 200 | 100 | 100 |
| A | r03 | 200 | 200 | 0 |
| A | r12 | 100 | 200 | -100 |
| B | r04 | 300 | NULL | NULL |
| B | r05 | NULL | 300 | NULL |
| C | r06 | 50 | NULL | NULL |
| D | r07 | 150 | NULL | NULL |
| F | r13 | 40 | NULL | NULL |
| G | r08 | 300 | NULL | NULL |
| G | r09 | 100 | 300 | -200 |
| X | r10 | 80 | NULL | NULL |

## P16 — Q16

לכל סבב שבו מזהה החברה אינו חסר הצג את סכום הסבב הנוכחי לצד סכום הסבב הראשון והאחרון של אותה חברה. השתמש בסדר תאריך ומזהה; אם סכום הסבב האחרון חסר, הוא יישאר חסר גם בשורות האחרות. אין לבחור את הסכום הגדול ביותר או האחרון הידוע.

**1. תוצאה:** סבב; עמודות: `startup`, `id`, `amount`, `first_amount`, `last_amount`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** FIRST/LAST_VALUE עם מסגרת מלאה, לא מסגרת ברירת מחדל שמסתיימת בשורה נוכחית.

**4. מימוש ובקרה:**

```sql
SELECT startup,id,amount,
 FIRST_VALUE(amount) OVER(PARTITION BY startup ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS first_amount,
 LAST_VALUE(amount) OVER(PARTITION BY startup ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_amount
FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL ORDER BY startup,date,id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| startup | id | amount | first_amount | last_amount |
|---|---|---|---|---|
| A | r01 | 100 | 100 | 100 |
| A | r02 | 200 | 100 | 100 |
| A | r03 | 200 | 100 | 100 |
| A | r12 | 100 | 100 | 100 |
| B | r04 | 300 | 300 | NULL |
| B | r05 | NULL | 300 | NULL |
| C | r06 | 50 | 50 | 50 |
| D | r07 | 150 | 150 | 150 |
| F | r13 | 40 | 40 | 40 |
| G | r08 | 300 | 300 | 100 |
| G | r09 | 100 | 300 | 100 |
| X | r10 | 80 | 80 | 80 |

## P17 — Q17

לדוח גיוסי Alpha הצג צבירה חודשית של סכומי הגיוס הידועים במהלך 2024–2025: חודש שבו תועד סבב, סכום הגיוסים בחודש וסכום מצטבר מתחילת 2024 עד סוף החודש. אין צורך להוסיף חודשים ללא פעילות.

**1. תוצאה:** חודש; עמודות: `month`, `total`, `cumulative`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** סכם קודם לפי חודש, אחר כך חלון מצטבר. לא שורת סבב; גבול תקופה לפני צבירה.

**4. מימוש ובקרה:**

```sql
WITH monthly AS (SELECT SUBSTR(date,1,7) AS month,SUM(amount) AS total
 FROM `fdb.New_Funding_Round` WHERE startup='A' AND date>='2024-01-01' AND date<'2026-01-01' GROUP BY SUBSTR(date,1,7))
SELECT month,total,SUM(total) OVER(ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative
FROM monthly ORDER BY month;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| month | total | cumulative |
|---|---|---|
| 2024-01 | 100 | 100 |
| 2024-03 | 400 | 500 |
| 2025-01 | 100 | 600 |

## P18 — Q18

לצורך הערכת קצב גיוס, לכל סבב של Alpha הצג סכום הגיוס, ממוצע שלושת הסבבים האחרונים (כולל הנוכחי), וסך סכומי הסבבים שנעשו ב־30 הימים האחרונים כולל יום הסבב. אם כמה סבבים באותו יום, כל הסבבים באותו יום נכללים במדד 30 הימים; בממוצע שלושה סבבים סדר מזהה שובר שוויון.

**1. תוצאה:** סבב; עמודות: `id`, `date`, `amount`, `AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`, `SUM(amount) OVER(ORDER BY julianday(date) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW)`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** שני חלונות שונים: מספר רשומות לעומת טווח זמן; RANGE כולל שווים באותו יום. 30 ימים כולל היום = 29 ימים לאחור.

**4. מימוש ובקרה:**

```sql
SELECT id,date,amount,
 AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS avg_last3,
 SUM(amount) OVER(ORDER BY UNIX_DATE(CAST(date AS DATE)) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW) AS total_30d
FROM `fdb.New_Funding_Round` WHERE startup='A' ORDER BY date,id;
```

חלופת SQLite נבדקה, לא תחביר BigQuery עצמו.

| id | date | amount | AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) | SUM(amount) OVER(ORDER BY julianday(date) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW) |
|---|---|---|---|---|
| r01 | 2024-01-10 | 100 | 100 | 100 |
| r02 | 2024-03-05 | 200 | 150 | 400 |
| r03 | 2024-03-05 | 200 | 166.67 | 400 |
| r12 | 2025-01-20 | 100 | 166.67 | 100 |

## W01 — Q03 Q07 Q01

צוות פרסום נתונים מבקש טבלת חברות עם שני סכומי גיוס ידועים וסכום כולל חיובי: שם, סכום כולל, סכום פומבי ושיעור הסכום הפומבי באחוזים. הצג גם סימון אם לפחות מחצית מהסכום פורסמה. חברות עם מכנה אפס או חסר אינן כשירות למדד.

**1. תוצאה:** חברה; עמודות: `name`, `raised`, `publicly_raised`, `pct`, `majority_public`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** מונה פומבי, מכנה כולל; חישוב יחס פעם אחת, כפל 100; הסימון אינו מסיר חברות.

**4. מימוש ובקרה:**

```sql
SELECT name,raised,publicly_raised,100.0*publicly_raised/NULLIF(raised,0) AS pct,
 CASE WHEN publicly_raised*2>=raised THEN 'Yes' ELSE 'No' END AS majority_public
FROM `fdb.New_Company` WHERE raised>0 AND publicly_raised IS NOT NULL ORDER BY name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | raised | publicly_raised | pct | majority_public |
|---|---|---|---|---|
| Alpha | 100 | 70 | 70 | Yes |
| Beta | 200 | 50 | 25 | No |
| Delta | 100 | 100 | 100 | Yes |
| Futura | 50 | 0 | 0 | No |
| Gamma | 300 | 150 | 50 | Yes |

## W02 — Q07 Q05 Q06

הנהלה רוצה לזהות סקטורים שבהם לפחות חצי מהחברות מעסיקות 50 עובדים ומעלה. הצג סקטור, מספר כלל החברות, מספר החברות העומדות בתנאי ואחוז. גם חברות שמספר עובדיהן חסר נשארות במכנה. אל תעגל לפני בדיקת הסף.

**1. תוצאה:** סקטור; עמודות: `sector`, `total`, `eligible`, `pct`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** אוכלוסיית מכנה רחבה ממונה; תנאי זכאות ברמת קבוצה. 100*מונה/מכנה.

**4. מימוש ובקרה:**

```sql
SELECT sector,COUNT(*) AS total,COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS eligible,
 100.0*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)/NULLIF(COUNT(*),0) AS pct
FROM `fdb.New_Company` GROUP BY sector
HAVING 2*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)>=COUNT(*) ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | total | eligible | pct |
|---|---|---|---|
| Health | 3 | 3 | 100 |

## W03 — Q07 Q05 Q08

דוח גיוסים לפי סקטור ב־2025: מה אחוז החברות שביצעו סבב אחד לפחות מכלל החברות בסקטור? הצג מספר חברות כולל, חברות מגייסות ואחוז; גם חברות ללא סבב במכנה וסקטורים ללא פעילות בתוצאה. סכום חסר לא מבטל סבב.

**1. תוצאה:** סקטור; עמודות: `sector`, `companies`, `funded`, `pct`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** fan-out: ספירת חברות ייחודיות בשני המדדים, לא ספירת סבבים. LEFT JOIN ותחולת תקופה רק על סבבים.

**4. מימוש ובקרה:**

```sql
SELECT c.sector,COUNT(DISTINCT c.id) AS companies,
 COUNT(DISTINCT CASE WHEN f.id IS NOT NULL THEN c.id END) AS funded,
 100.0*COUNT(DISTINCT CASE WHEN f.id IS NOT NULL THEN c.id END)/NULLIF(COUNT(DISTINCT c.id),0) AS pct
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025-%'
GROUP BY c.sector ORDER BY c.sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | companies | funded | pct |
|---|---|---|---|
| Cyber | 3 | 2 | 66.667 |
| Food | 2 | 0 | 0 |
| Health | 3 | 3 | 100 |

## W04 — Q07 Q05 Q12

דוח ריכוז סבבים לשנת 2025: לכל סקטור עם לפחות סבב אחד שסכומו ידוע, הצג סכום הגיוסים הידועים ואת חלקו מסך סכומי הגיוסים הידועים לכל החברות התואמות במאגר. אין לכלול סבבים ללא חברה תואמת במונה או במכנה.

**1. תוצאה:** סקטור; עמודות: `sector`, `total`, `pct`.

**2. מקורות:** `New_Funding_Round`, `New_Company`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** קודם SUM לכל סקטור, אחר כך SUM של תוצאות הקבוצות בחלון. לא ממוצע אחוזים.

**4. מימוש ובקרה:**

```sql
WITH s AS (SELECT c.sector,SUM(f.amount) AS total FROM `fdb.New_Funding_Round` f
 JOIN `fdb.New_Company` c ON f.startup=c.id WHERE f.date LIKE '2025-%' AND f.amount IS NOT NULL GROUP BY c.sector)
SELECT sector,total,100.0*total/NULLIF(SUM(total) OVER(),0) AS pct FROM s ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | total | pct |
|---|---|---|
| Cyber | 200 | 28.571 |
| Health | 500 | 71.429 |

## W05 — Q15 Q07

בקרת מגמה: לכל חודש פעיל ב־2024–2025 הצג סכום גיוס ידוע ושיעור שינוי לעומת החודש הקלנדרי הקודם. השתמש בכל הסבבים, גם ללא חברה תואמת. אם אין חודש קודם או סכומו אפס/חסר — שיעור השינוי חסר. אין להשוות לחודש פעיל אחר במקום חודש חסר.

**1. תוצאה:** חודש; עמודות: `month`, `total`, `100.0*(m.total-p.total)/NULLIF(p.total,0)`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** השוואה קלנדרית, לא LAG על רשומות עם חורים; בסיס קודם; שינוי יחסי (חדש-ישן)/ישן.

**4. מימוש ובקרה:**

```sql
WITH m AS (SELECT DATE_TRUNC(CAST(date AS DATE),MONTH) AS month,SUM(amount) AS total
 FROM `fdb.New_Funding_Round` WHERE date>='2024-01-01' AND date<'2026-01-01' GROUP BY 1)
SELECT m.month,m.total,100.0*(m.total-p.total)/NULLIF(p.total,0) AS pct_change
FROM m LEFT JOIN m p ON p.month=DATE_SUB(m.month,INTERVAL 1 MONTH) ORDER BY m.month;
```

חלופת SQLite נבדקה, לא תחביר BigQuery עצמו.

| month | total | 100.0*(m.total-p.total)/NULLIF(p.total,0) |
|---|---|---|
| 2024-01-01 | 100 | NULL |
| 2024-03-01 | 700 | NULL |
| 2025-01-01 | 150 | NULL |
| 2025-02-01 | 150 | 0 |
| 2025-03-01 | 480 | 220 |
| 2025-04-01 | 10 | -97.917 |

## W06 — Q07 Q05

להנהלה חשוב להבחין בין שיעור הסכום הפומבי של סקטור לבין שיעור פומביות ממוצע של חברה בסקטור. חשב את שני המדדים לכל סקטור שבו קיימת חברה עם שני סכומים ידועים וסכום כולל חיובי. אותה אוכלוסייה בשני המדדים.

**1. תוצאה:** סקטור; עמודות: `sector`, `weighted_pct`, `company_avg_pct`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** יחס סכומים משקלל לפי סכום; ממוצע יחסים נותן משקל שווה לכל חברה.

**4. מימוש ובקרה:**

```sql
SELECT sector,100.0*SUM(publicly_raised)/NULLIF(SUM(raised),0) AS weighted_pct,
 AVG(100.0*publicly_raised/NULLIF(raised,0)) AS company_avg_pct
FROM `fdb.New_Company` WHERE raised>0 AND publicly_raised IS NOT NULL GROUP BY sector ORDER BY sector;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | weighted_pct | company_avg_pct |
|---|---|---|
| Cyber | 100 | 100 |
| Food | 0 | 0 |
| Health | 45 | 48.333 |

## X01 — Q01 Q05 Q08 Q13 Q14

צוות קשרי משקיעים בונה רשימת מיקוד: בכל סקטור, החברה בעלת סך הגיוסים הידועים הגבוה ביותר ב־2025 מבין חברות שהוקמו מ־2018 ואילך. הצג את כל השוות, שם, סקטור, מספר סבבים וסכום ידוע. רק חברות עם לפחות סכום סבב ידוע בשנת היעד מתחרות; סכום חסר בסבב נוסף עדיין נחשב לספירת סבבים.

**1. תוצאה:** חברה; עמודות: `name`, `sector`, `rounds`, `total`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** סנן אוכלוסייה, אגד סבבים לכל חברה, דרג מדד חברה בתוך סקטור. לא לדרג סבב בודד; COUNT(amount) אינו COUNT(id).

**4. מימוש ובקרה:**

```sql
WITH a AS (SELECT c.id,c.name,c.sector,COUNT(f.id) AS rounds,SUM(f.amount) AS total
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
 WHERE c.founded_year>=2018 AND f.date LIKE '2025-%'
 GROUP BY c.id,c.name,c.sector HAVING COUNT(f.amount)>0),
 b AS (SELECT a.*,RANK() OVER(PARTITION BY sector ORDER BY total DESC) AS r FROM a)
SELECT name,sector,rounds,total FROM b WHERE r=1 ORDER BY sector,name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector | rounds | total |
|---|---|---|---|
| Delta | Cyber | 1 | 150 |
| Gamma | Health | 2 | 400 |

## X02 — Q11 Q08 Q05 Q15

בנה לוח מעקב לכל סקטור ידוע ולכל אחת מהשנים 2024 ו־2025. הצג מספר סבבים עם חברה תואמת, מספר חברות שונות שגייסו והשינוי במספר החברות המגייסות מול השנה הקודמת (בשנת 2025 בלבד). אפס פעילות צריך להופיע כאפס; סבב שסכומו חסר נחשב פעילות.

**1. תוצאה:** סקטור ושנה; עמודות: `sector`, `yr`, `rounds`, `companies`, `change`.

**2. מקורות:** `New_Company`, `New_Funding_Round`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** שלד סקטור×שנה, סיכום לפני שילוב, השלמת אפסים, חלון שינוי על שתי השנים.

**4. מימוש ובקרה:**

```sql
WITH years AS (SELECT '2024' AS yr UNION ALL SELECT '2025'),
 sectors AS (SELECT DISTINCT sector FROM `fdb.New_Company` WHERE sector IS NOT NULL),
 activity AS (SELECT c.sector,SUBSTR(f.date,1,4) AS yr,COUNT(f.id) AS rounds,COUNT(DISTINCT c.id) AS companies
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup WHERE f.date>='2024-01-01' AND f.date<'2026-01-01'
 GROUP BY c.sector,SUBSTR(f.date,1,4)),
 complete AS (SELECT s.sector,y.yr,COALESCE(a.rounds,0) AS rounds,COALESCE(a.companies,0) AS companies
 FROM sectors s CROSS JOIN years y LEFT JOIN activity a ON s.sector=a.sector AND y.yr=a.yr)
SELECT sector,yr,rounds,companies,companies-LAG(companies) OVER(PARTITION BY sector ORDER BY yr) AS change
FROM complete ORDER BY sector,yr;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | yr | rounds | companies | change |
|---|---|---|---|---|
| Cyber | 2024 | 0 | 0 | NULL |
| Cyber | 2025 | 2 | 2 | 2 |
| Food | 2024 | 0 | 0 | NULL |
| Food | 2025 | 0 | 0 | 0 |
| Health | 2024 | 4 | 2 | NULL |
| Health | 2025 | 4 | 3 | 1 |

## X03 — Q08 Q13 Q12

הנהלה רוצה לאתר חברות עם סכום גיוסים ידוע גבוה מממוצע סכומי הגיוס לחברה בסקטור שלהן. הצג שם, סקטור, סכום לחברה, ממוצע סקטור ומספר כתבות ייחודיות. כל החברות במאגר נכללות באוכלוסיית ההשוואה: ללא סבבים סכום 0; סבבים שכולם חסרי סכום — NULL שאינו נכנס לממוצע. אל תכפיל סכומים עקב כתבות.

**1. תוצאה:** חברה; עמודות: `name`, `sector`, `total`, `sector_avg`, `articles`.

**2. מקורות:** `New_Funding_Round`, `New_Company_news`, `New_Company`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** סכם לפי חברה; ממוצע על אוכלוסייה מלאה; סנן לאחר חלון; כתבות מסוכמות בנפרד.

**4. מימוש ובקרה:**

```sql
WITH r AS (SELECT startup,COUNT(*) AS n,SUM(amount) AS total FROM `fdb.New_Funding_Round` GROUP BY startup),
 n AS (SELECT origin_entity_id,COUNT(DISTINCT news_id) AS articles FROM `fdb.New_Company_news` GROUP BY origin_entity_id),
 c AS (SELECT c.id,c.name,c.sector,CASE WHEN r.n IS NULL THEN 0 ELSE r.total END AS total,COALESCE(n.articles,0) AS articles
 FROM `fdb.New_Company` c LEFT JOIN r ON c.id=r.startup LEFT JOIN n ON c.id=n.origin_entity_id),
 benchmark AS (SELECT c.*,AVG(total) OVER(PARTITION BY sector) AS sector_avg FROM c)
SELECT name,sector,total,sector_avg,articles FROM benchmark WHERE total>sector_avg ORDER BY name;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| name | sector | total | sector_avg | articles |
|---|---|---|---|---|
| Alpha | Health | 600 | 433.33 | 2 |
| Delta | Cyber | 150 | 66.667 | 0 |
| Futura | Food | 40 | 20 | 0 |

## X04 — Q09 Q10 Q05

בקרת סיקור: מבין חברות במאגר, מצא את אלה שגייסו ב־2024 ולא גייסו ב־2025 אך קושרה אליהן לפחות כתבה אחת. הצג מזהה ושם. סבב עם סכום חסר נחשב גיוס; כתבה עם מזהה חסר אינה נחשבת כתבה. כל חברה פעם אחת.

**1. תוצאה:** חברה; עמודות: `id`, `name`.

**2. מקורות:** `New_Company`, `New_Funding_Round`, `New_Company_news`. יש לבדוק מפתחות וריבוי לפני השילוב; פירוט ההכרעה להלן.

**3. לוגיקה והכרעת הליבה:** שלוש בדיקות קיום/אי־קיום; לא לצרף פירוט. במדגם אין זכאים, לכן דרוש מדגם נוסף עם זכאי ממשי.

**4. מימוש ובקרה:**

```sql
SELECT c.id,c.name FROM `fdb.New_Company` c
WHERE EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2024-%')
AND NOT EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025-%')
AND EXISTS(SELECT 1 FROM `fdb.New_Company_news` n WHERE n.origin_entity_id=c.id AND n.news_id IS NOT NULL)
ORDER BY c.id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| id | name |
|---|---|

אין שורות במדגם הבסיס; נבדק גם מדגם עם מועמד זכאי.

## X05 — Q15 Q16 Q17 Q18

לוח פעילות היסטורי לכל סבב של Beta: הצג מזהה ותאריך, סכום, פער מהסבב הקודם, סכום הסבב הראשון, סכום מצטבר וממוצע סכומים בשני הסבבים האחרונים. סכום חסר לא הופך לאפס. ממוצע מתעלם מחסר; פער תלוי בשני סכומים ידועים. סדר לפי תאריך ומזהה.

**1. תוצאה:** סבב; עמודות: `id`, `date`, `amount`, `difference`, `first_amount`, `cumulative`, `last2_avg`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** הבחנה בין חלון מלא, חלון מצטבר, חלון נע ושכן; פלט נשאר סבב.

**4. מימוש ובקרה:**

```sql
SELECT id,date,amount,amount-LAG(amount) OVER(ORDER BY date,id) AS difference,
 FIRST_VALUE(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS first_amount,
 SUM(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative,
 AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS last2_avg
FROM `fdb.New_Funding_Round` WHERE startup='B' ORDER BY date,id;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| id | date | amount | difference | first_amount | cumulative | last2_avg |
|---|---|---|---|---|---|---|
| r04 | 2024-03-20 | 300 | NULL | 300 | 300 | 300 |
| r05 | 2025-01-15 | NULL | NULL | 300 | 300 | 300 |

## X06 — Q01 Q02 Q03 Q04

צוות תוכן בונה רשימת מקטעים חסרי תיאור באתר. עבור חברות שהוקמו מ־2018 ואילך, הצג פעם אחת כל צירוף של סקטור וסטטוס תיאור: Missing כאשר גם תיאור וגם אתר ריקים או חסרים לאחר ניקוי; Website only כאשר אין תיאור אך קיים אתר; Description כאשר תיאור זמין. אל תציג מקטעי Description. אין לספור חברות.

**1. תוצאה:** סקטור וסטטוס; עמודות: `sector`, `status`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** חישוב סטטוס ואז סינון וייחודיות על צירוף, לא DISTINCT על מזהה.

**4. מימוש ובקרה:**

```sql
WITH c AS (SELECT sector,CASE WHEN NULLIF(TRIM(tag_line),'') IS NOT NULL THEN 'Description'
 WHEN NULLIF(TRIM(homepage),'') IS NOT NULL THEN 'Website only' ELSE 'Missing' END AS status
 FROM `fdb.New_Company` WHERE founded_year>=2018)
SELECT DISTINCT sector,status FROM c WHERE status<>'Description' ORDER BY sector,status;
```

נבדק מקומית לאחר התאמת שמות טבלאות, לא ב־BigQuery.

| sector | status |
|---|---|
| Cyber | Missing |
| Food | Missing |
| Health | Website only |

## S01 — Q03

הפקת שדה לדוח אינטגרציה: ספק גיוסים חיצוני מוסר date כמחרוזת DD/MM/YYYY. בתרגיל ההשלמה בלבד שני תאריכים במדגם הוחלפו במחרוזת תקינה ובמחרוזת לא תקינה בפורמט זה. הצג מזהה סבב, תאריך תקין כ־DATE וחודש דיווח בפורמט YYYY-MM; אם הפענוח נכשל השאר NULL. הצג רק סבבים r01 ו־r02.

**1. תוצאה:** סבב; עמודות: `id`, `round_date`, `month`.

**2. מקורות:** `New_Funding_Round`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** פורמט מקור מוגדר, פענוח בטוח; אין CAST עיוור; הפלט נשאר סבב.

**4. מימוש ובקרה:**

```sql
SELECT id,SAFE.PARSE_DATE('%d/%m/%Y',date) AS round_date,
 FORMAT_DATE('%Y-%m',SAFE.PARSE_DATE('%d/%m/%Y',date)) AS month
FROM `fdb.New_Funding_Round` WHERE id IN ('r01','r02') ORDER BY id;
```

חלופת SQLite נבדקה, לא תחביר BigQuery עצמו.

| id | round_date | month |
|---|---|---|
| r01 | 2024-01-10 | 2024-01 |
| r02 | NULL | NULL |

## S02 — Q03

טיוב קישורי אתרים: הצג שם חברה ודומיין מתוך כתובת HTTPS, ללא הנתיב אחרי הלוכסן הראשון; במדגם אין פרוטוקולים אחרים או כתובות לא תקינות. שורה לכל חברה בעלת כתובת.

**1. תוצאה:** חברה; עמודות: `name`, `split_domain(homepage)`.

**2. מקורות:** `New_Company`. מקור אחד; החישוב עשוי לדרוש רמת ביניים.

**3. לוגיקה והכרעת הליבה:** חילוץ לפי מפריד, ולא אורך קבוע; split index אחרי פרוטוקול ואז מפריד נתיב.

**4. מימוש ובקרה:**

```sql
SELECT name,SPLIT(SUBSTR(homepage,9),'/')[SAFE_OFFSET(0)] AS domain
FROM `fdb.New_Company` WHERE homepage LIKE 'https://%' ORDER BY name;
```

חלופת SQLite נבדקה, לא תחביר BigQuery עצמו.

| name | split_domain(homepage) |
|---|---|
| Alpha | alpha.test |
| Beta | beta.test |
| Delta | delta.test |
| Futura | futura.test |
| Gamma | gamma.test |

