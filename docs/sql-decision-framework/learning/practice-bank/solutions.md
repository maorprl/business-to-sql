# מאגר תרגול — פתרונות למורה

עובדים לפי הסדר Q01–Q18. בכל תרגיל מציינים מראש את הדפוס, אך לא את רכיב ה־SQL. ארבעת שלבי המתודולוגיה נשמרים: 1.1 שורות (Grain), 1.2 עמודות, 1.3 מיון/הגבלה; 2 מקורות ומבנה; 3 לוגיקה עסקית; 4 אסטרטגיית פתרון. המורה מתעד ממצאים ברורים בלי לשאול עליהם; שאלה מנחה אחת רק אם היא נדרשת להכרעה. ניסיון עצמאי לפני רמז או פתרון; בסוף פתרון ופלט. מסמנים מעבר רק כאשר הלומד פתר או הסביר את ההכרעה, לא כאשר קרא פתרון. תרגילי ליבה הם מסלול ראשון מוצע; תרגילי השלמה נפתחים לפי פער או להשלמת הכיסוי. לאחר התרגול המונחה עוברים ל־M01–M11 בלי לציין דפוסים. כשנדרש כלי שטרם נלמד (למשל 07C חלון, 08G תוצאת ביניים), דוחים את ההשלמה לשלב המתאים; אפשר להשתמש בתרגיל 08G כגשר לקראת Q13. לא משנים את המתודולוגיה בעקבות טעות יחידה; רושמים בעיה חוזרת לביקורת.

כל הנתונים בקבצים הם מדגם מלאכותי, לא שליפה מ־FDB. עמודות המקור אומתו מול schema_columns.csv (blob e59476e21ec251aece28f7ebd4b743100a1fda4d). מזהי חברות וסבבים ייחודיים במדגם. שמות קטגוריות, משמעות השדות raised/publicly_raised, קשרי acquired_by_key ו־known_investors, פורמט התאריך ויחידות המטבע הם הגדרות תרגיל; לא אומתו מול נתוני אמת. כאשר תרגיל דורש השוואת סכומים מניחים מטבע אחיד. אין להוסיף עמודות מקור שאינן בסכימה. כינויים ותוצאות ביניים אינם עמודות מקור.

[מסמך האב המעודכן](https://github.com/maorprl/business-to-sql/blob/040ad15a146813be8cd649d67c7694a237a113c3/docs/sql-decision-framework/problem-analysis-v2.0-working-master.md) · [סכימת FDB](https://github.com/maorprl/fdb/blob/main/schema_columns.csv) · דוח 18 הדפוסים v0.2.1 · חוברות A(2), B-updated, C(2), D(1), E(1).

כל התוצאות הצפויות הן על המדגם. לא בוצעה הרצה ב־BigQuery.

## 01A — Q01

הכן רשימת חברות Health או Cyber שהוקמו בשנים 2018–2024, שמספר עובדיהן לפחות 50 או אינו ידוע. החרג שמות שמתחילים ב־G. הצג שם (company_name), סקטור, שנת הקמה, עובדים ותווית מקור קבועה FDB. מיין לפי שנה יורדת ואז שם עולה.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** תנאי הסקטור, השנים והחרגת השם חלים על שתי חלופות העובדים.

**בקרה / הנחה:** סוגריים; NULL אינו 0; שמות הסקטורים במדגם להמחשה בלבד.

**4. SQL:**

```sql
SELECT name AS company_name, sector, founded_year, employees_exact, 'FDB' AS source
FROM `fdb.New_Company`
WHERE sector IN ('Health','Cyber') AND founded_year BETWEEN 2018 AND 2024
  AND (employees_exact >= 50 OR employees_exact IS NULL)
  AND name NOT LIKE 'G%'
ORDER BY founded_year DESC, name;
```

**פלט צפוי:**

| company_name | sector | founded_year | employees_exact | source |
|---|---|---|---|---|
| Epsilon | Cyber | 2023 | NULL | FDB |
| Beta | Health | 2020 | 50 | FDB |
| Cedar | Cyber | 2018 | 50 | FDB |

מיפוי: A01, A02, A03, A04. בדיקה מקומית עברה.

## 01B — Q01

אתר חברות שסקטורן ידוע ואינו Food או Health, ושמן מכיל את האות e הקטנה (ללא הבחנה בין אותיות גדולות וקטנות). הצג שם בלבד בסדר א״ב.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** רשימת החרגה, קיום ערך וחיפוש טקסט.

**4. SQL:**

```sql
SELECT name FROM `fdb.New_Company`
WHERE sector IS NOT NULL AND sector NOT IN ('Food','Health') AND LOWER(name) LIKE '%e%'
ORDER BY name;
```

**פלט צפוי:**

| name |
|---|
| Cedar |
| Delta |
| Epsilon |

מיפוי: A02, A03. בדיקה מקומית עברה.

## 01C — Q01

אתר חברות שנרכשו לכל היותר 5 שנים לאחר שנת הקמתן. יש להחריג תאריכי רכישה שקדמו להקמה. הצג שם ושתי השנים.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** הפרש בין שנים, ובדיקת תקינות נפרדת.

**בקרה / הנחה:** הפער נמדד בשנים קלנדריות בלבד, לא במספר שנים מלאות.

**4. SQL:**

```sql
SELECT name, founded_year, acquired_year FROM `fdb.New_Company`
WHERE acquired_year - founded_year BETWEEN 0 AND 5 ORDER BY name;
```

**פלט צפוי:**

| name | founded_year | acquired_year |
|---|---|---|
| Alpha | 2010 | 2014 |

מיפוי: A08. בדיקה מקומית עברה.

## 01D — Q01

אתר חברות שלפחות 30% מסכום הגיוס הכולל שלהן פורסם לציבור. הצג שם ושני סכומי הגיוס.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** אחוז בשורה; המכנה חייב להיות חיובי; אין צורך באגרגציה.

**בקרה / הנחה:** משמעות raised/publicly_raised היא הגדרת התרגיל, לא מילון עסקי מאומת. BigQuery: SAFE_DIVIDE חלופה.

**4. SQL:**

```sql
SELECT name, raised, publicly_raised FROM `fdb.New_Company`
WHERE raised > 0 AND 100.0 * publicly_raised / NULLIF(raised,0) >= 30
ORDER BY name;
```

**פלט צפוי:**

| name | raised | publicly_raised |
|---|---|---|
| Alpha | 100 | 70 |
| Delta | 100 | 100 |
| Gamma | 300 | 150 |

מיפוי: A08, A09. בדיקה מקומית עברה.

## 01E — Q01

אתר רשומות עם שנת רכישה המוקדמת משנת ההקמה, לצורך תיקון נתונים. הצג שם ושתי השנים.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** השוואת שתי עמודות באותה רשומה.

**4. SQL:**

```sql
SELECT name, founded_year, acquired_year FROM `fdb.New_Company`
WHERE acquired_year < founded_year ORDER BY name;
```

**פלט צפוי:**

| name | founded_year | acquired_year |
|---|---|---|
| Cedar | 2018 | 2017 |

מיפוי: A02. בדיקה מקומית עברה.

## 01F — Q01

אתר חברות שהפרופיל שלהן נוצר ב־2 בינואר 2024 לפי שעון ישראל, ולא לפי יום UTC. הצג שם ומחרוזת זמן המקור.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סינון לפי יום מקומי אחרי המרת זמן.

**בקרה / הנחה:** פורמט זמן UTC מפורש במדגם.

**4. SQL:**

```sql
SELECT name,created_date FROM `fdb.New_Company`
WHERE DATE(SAFE_CAST(created_date AS TIMESTAMP),'Asia/Jerusalem')=DATE '2024-01-02' ORDER BY name;
```

**פלט צפוי:**

| name | created_date |
|---|---|
| Alpha | 2024-01-01T22:30:00Z |
| Beta | 2024-01-02T08:00:00Z |

מיפוי: A15, A02. בדיקה מקומית עברה עם חלופה מקומית.

## 02A — Q02

הצג רשימת סקטורים ידועים. כל סקטור פעם אחת, בסדר א״ב.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** נדרשים הערכים עצמם, לא מספרם.

**4. SQL:**

```sql
SELECT DISTINCT sector FROM `fdb.New_Company` WHERE sector IS NOT NULL ORDER BY sector;
```

**פלט צפוי:**

| sector |
|---|
| Cyber |
| Food |
| Health |

מיפוי: A06. בדיקה מקומית עברה.

## 02B — Q02

הצג את כל הצירופים הקיימים של סקטור ושנת הקמה, לחברות Cyber או Health. כל צירוף פעם אחת.

**1. תוצאה:** סקטור ושנה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** DISTINCT פועל על כל הצירוף, לא על כל עמודה בנפרד.

**4. SQL:**

```sql
SELECT DISTINCT sector, founded_year FROM `fdb.New_Company`
WHERE sector IN ('Cyber','Health') ORDER BY sector, founded_year;
```

**פלט צפוי:**

| sector | founded_year |
|---|---|
| Cyber | 2018 |
| Cyber | 2022 |
| Cyber | 2023 |
| Health | 2010 |
| Health | 2020 |
| Health | 2021 |

מיפוי: A06. בדיקה מקומית עברה.

## 03A — Q03

הכן תצוגת כרטיס חברה: תיאור קצר נקי מרווחים; אם ריק או חסר השתמש בכתובת האתר; ואם גם היא חסרה הצג No description. הצג את כל החברות.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סדר חלופות וניקוי לפני בדיקת ריק.

**4. SQL:**

```sql
SELECT name, COALESCE(NULLIF(TRIM(tag_line),''),NULLIF(TRIM(homepage),''),'No description') AS label
FROM `fdb.New_Company` ORDER BY name;
```

**פלט צפוי:**

| name | label |
|---|---|
| Alpha | Care |
| Beta | https://beta.test |
| Cedar | No description |
| Delta | Security |
| Epsilon | No description |
| Futura | Food |
| Gamma | Health |
| Horizon | No description |

מיפוי: A07, A12. בדיקה מקומית עברה.

## 03B — Q03

לכל חברה עם סכום גיוס חיובי, הצג סכום שטרם פורסם, שיעורו באחוזים (ספרה אחת אחרי הנקודה) וסכום הגיוס הכולל.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** הפרש, יחס, אחוז ועיגול; מכנה מוגן.

**בקרה / הנחה:** הגדרת סכומים כמו 01D; NULL נשאר חסר.

**4. SQL:**

```sql
SELECT name, raised, raised-publicly_raised AS unpublished_amount,
 ROUND(100.0*(raised-publicly_raised)/NULLIF(raised,0),1) AS unpublished_pct
FROM `fdb.New_Company` WHERE raised>0 ORDER BY name;
```

**פלט צפוי:**

| name | raised | unpublished_amount | unpublished_pct |
|---|---|---|---|
| Alpha | 100 | 30 | 30 |
| Beta | 200 | 150 | 75 |
| Delta | 100 | 0 | 0 |
| Futura | 50 | 50 | 100 |
| Gamma | 300 | 150 | 50 |

מיפוי: A08, A09. בדיקה מקומית עברה.

## 03C — Q03

לכל חברה שמספר עובדיה ידוע וחיובי, חשב בכמה אחוזים יש להגדיל או להקטין את מספר העובדים כדי להגיע ליעד תכנוני של 100 עובדים. הצג שם ושיעור שינוי חתום.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** הערך הנוכחי הוא בסיס השינוי, לא היעד.

**בקרה / הנחה:** היעד הוא הנחת תרחיש, לא מידע עסקי קיים.

**4. SQL:**

```sql
SELECT name, ROUND(100.0*(100-employees_exact)/NULLIF(employees_exact,0),1) AS change_pct
FROM `fdb.New_Company` WHERE employees_exact>0 ORDER BY name;
```

**פלט צפוי:**

| name | change_pct |
|---|---|
| Alpha | 0 |
| Beta | 100 |
| Cedar | 100 |
| Delta | 400 |
| Gamma | 0 |
| Horizon | 900 |

מיפוי: A08, A09. בדיקה מקומית עברה.

## 03D — Q03

הכן את נתוני הגיוסים לניתוח שנתי: עבור סבבי 2025 (מחרוזות ISO תקינות במדגם) הצג מזהה, השנה כמספר ותאריך כטיפוס DATE.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** טיפוס המקור STRING; המרת טקסט לתאריך ולמספר.

**בקרה / הנחה:** BigQuery בלבד: SAFE_CAST. בדיקה מקומית באמצעות פונקציות Python המחקות את המקרה הנבדק.

**4. SQL:**

```sql
SELECT id, SAFE_CAST(SUBSTR(date,1,4) AS INT64) AS funding_year,
 SAFE_CAST(date AS DATE) AS funding_date
FROM `fdb.New_Funding_Round` WHERE SAFE_CAST(date AS DATE) >= DATE '2025-01-01'
 AND SAFE_CAST(date AS DATE) < DATE '2026-01-01' ORDER BY id;
```

**פלט צפוי:**

| id | funding_year | funding_date |
|---|---|---|
| r05 | 2025 | 2025-01-15 |
| r06 | 2025 | 2025-01-10 |
| r07 | 2025 | 2025-02-15 |
| r08 | 2025 | 2025-03-01 |
| r09 | 2025 | 2025-03-21 |
| r10 | 2025 | 2025-03-28 |
| r11 | 2025 | 2025-04-01 |
| r12 | 2025 | 2025-01-20 |

מיפוי: A11, A13, A14. בדיקה מקומית עברה עם חלופה מקומית.

## 03E — Q03

לכל חברה עם אתר בפורמט HTTPS כפי שבמדגם, חלץ את הדומיין, בנה תווית שם + דומיין והצג את אורך הדומיין. אין לכלול את הקידומת https://.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** חילוץ לפי תבנית; חיבור טקסט ומדידת אורך.

**בקרה / הנחה:** הפורמט הוא הנחה מפורשת למדגם. אין להסיק שכתובות אמת אחידות.

**4. SQL:**

```sql
SELECT name, REGEXP_EXTRACT(homepage,r'^https://([^/]+)') AS domain,
 CONCAT(name,' | ',REGEXP_EXTRACT(homepage,r'^https://([^/]+)')) AS label,
 LENGTH(REGEXP_EXTRACT(homepage,r'^https://([^/]+)')) AS domain_length
FROM `fdb.New_Company` WHERE homepage LIKE 'https://%' ORDER BY name;
```

**פלט צפוי:**

| name | domain | label | domain_length |
|---|---|---|---|
| Alpha | alpha.test | Alpha \| alpha.test | 10 |
| Beta | beta.test | Beta \| beta.test | 9 |
| Delta | delta.test | Delta \| delta.test | 10 |
| Futura | futura.test | Futura \| futura.test | 11 |
| Gamma | gamma.test | Gamma \| gamma.test | 10 |

מיפוי: A12, A13. בדיקה מקומית עברה עם חלופה מקומית.

## 03F — Q03

בדוק זמני קליטת פרופילי חברות: הצג את יום יצירת הפרופיל לפי שעון ישראל ואת מספר השעות עד העדכון האחרון, רק כאשר שני הזמנים תקינים.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** המרת מחרוזת ל־TIMESTAMP, אזור זמן ומשך.

**בקרה / הנחה:** טיפוסי זמן ופורמט ISO נבדקים במדגם; הפונקציות המקומיות אינן מנוע BigQuery.

**4. SQL:**

```sql
SELECT name, DATE(SAFE_CAST(created_date AS TIMESTAMP),'Asia/Jerusalem') AS local_day,
 TIMESTAMP_DIFF(SAFE_CAST(last_modification_date AS TIMESTAMP), SAFE_CAST(created_date AS TIMESTAMP), HOUR) AS hours_to_update
FROM `fdb.New_Company`
WHERE SAFE_CAST(created_date AS TIMESTAMP) IS NOT NULL AND SAFE_CAST(last_modification_date AS TIMESTAMP) IS NOT NULL
ORDER BY name;
```

**פלט צפוי:**

| name | local_day | hours_to_update |
|---|---|---|
| Alpha | 2024-01-02 | 2 |
| Beta | 2024-01-02 | 2 |
| Cedar | 2024-01-03 | 2 |
| Delta | 2024-01-04 | 3 |
| Futura | 2024-01-05 | 1 |
| Gamma | 2024-01-06 | 2 |
| Horizon | 2024-01-07 | 2 |

מיפוי: A14, A15, A11. בדיקה מקומית עברה עם חלופה מקומית.

## 03G — Q03

הפק לוח דיווח לסבבי ינואר 2025: לכל סבב הצג תאריך, מספר החודש, תחילת החודש ותאריך מעקב 30 יום לאחר הסבב.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** פעולות תאריך על DATE ולא טקסט.

**בקרה / הנחה:** תאריך המעקב הוא כלל תרגיל, לא שדה קיים.

**4. SQL:**

```sql
SELECT id,SAFE_CAST(date AS DATE) AS funding_date,EXTRACT(MONTH FROM SAFE_CAST(date AS DATE)) AS month_number,
 DATE_TRUNC(SAFE_CAST(date AS DATE),MONTH) AS month_start,DATE_ADD(SAFE_CAST(date AS DATE),INTERVAL 30 DAY) AS followup_date
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-01%' ORDER BY id;
```

**פלט צפוי:**

| id | funding_date | month_number | month_start | followup_date |
|---|---|---|---|---|
| r05 | 2025-01-15 | 1 | 2025-01-01 | 2025-02-14 |
| r06 | 2025-01-10 | 1 | 2025-01-01 | 2025-02-09 |
| r12 | 2025-01-20 | 1 | 2025-01-01 | 2025-02-19 |

מיפוי: A14, A11. בדיקה מקומית עברה עם חלופה מקומית.

## 03H — Q03

לכל חברה הצג את מזהה החברה, שנת ההקמה כמחרוזת, ואת תאריך היצירה שהומר מטקסט ליום UTC. זמן שאינו תקין יישאר חסר.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** המרה מספר→טקסט והמרה בטוחה של טקסט→זמן/תאריך.

**4. SQL:**

```sql
SELECT id,CAST(founded_year AS STRING) AS founded_year_text,
 DATE(SAFE_CAST(created_date AS TIMESTAMP)) AS creation_day_utc FROM `fdb.New_Company` ORDER BY id;
```

**פלט צפוי:**

| id | founded_year_text | creation_day_utc |
|---|---|---|
| A | 2010 | 2024-01-01 |
| B | 2020 | 2024-01-02 |
| C | 2018 | 2024-01-03 |
| D | 2022 | 2024-01-04 |
| E | 2023 | NULL |
| F | 2015 | 2024-01-05 |
| G | 2021 | 2024-01-06 |
| H | 2024 | 2024-01-07 |

מיפוי: A11, A13. בדיקה מקומית עברה עם חלופה מקומית.

## 04A — Q04

סווג את כל החברות לפי מספר עובדים: לא ידוע, 100 ומעלה, 50–99, פחות מ־50. הצג שם וקטגוריה.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** תנאים חופפים: להתחיל בסף הגבוה, לטפל בחסר במפורש.

**4. SQL:**

```sql
SELECT name, CASE WHEN employees_exact IS NULL THEN 'Unknown'
 WHEN employees_exact>=100 THEN 'Large' WHEN employees_exact>=50 THEN 'Medium' ELSE 'Small' END AS size
FROM `fdb.New_Company` ORDER BY name;
```

**פלט צפוי:**

| name | size |
|---|---|
| Alpha | Large |
| Beta | Medium |
| Cedar | Medium |
| Delta | Small |
| Epsilon | Unknown |
| Futura | Small |
| Gamma | Large |
| Horizon | Small |

מיפוי: A10. בדיקה מקומית עברה.

## 04B — Q04

בתוכנית מענקים להמחשה, חברה עם 50 עובדים ומעלה זכאית ל־1000 לעובד; חברה קטנה יותר ל־1500 לעובד; אם מספר העובדים חסר, המענק אינו ידוע. הצג שם ומענק לכל חברה.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** תנאי משנה ערך, לא מסנן.

**4. SQL:**

```sql
SELECT name, CASE WHEN employees_exact IS NULL THEN NULL
 WHEN employees_exact>=50 THEN employees_exact*1000 ELSE employees_exact*1500 END AS grant_amount
FROM `fdb.New_Company` ORDER BY name;
```

**פלט צפוי:**

| name | grant_amount |
|---|---|
| Alpha | 100000 |
| Beta | 50000 |
| Cedar | 50000 |
| Delta | 30000 |
| Epsilon | NULL |
| Futura | 0 |
| Gamma | 100000 |
| Horizon | 15000 |

מיפוי: A10. בדיקה מקומית עברה.

## 05A — Q05

סכם את סבבי הגיוס בשנת 2025: מספר רשומות, מספר סכומים ידועים, מספר חברות שונות בעלות מזהה ידוע, סך סכומים, ממוצע, מינימום ומקסימום.

**1. תוצאה:** שורת סיכום

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** שלוש יחידות ספירה שונות; סכום חסר אינו אפס.

**בקרה / הנחה:** מזהים ידועים בסבבים אינם בהכרח חברות תקינות; כולל X במדגם.

**4. SQL:**

```sql
SELECT COUNT(*) AS rounds, COUNT(amount) AS known_amounts, COUNT(DISTINCT startup) AS startups,
 SUM(amount) AS total, AVG(amount) AS avg_amount, MIN(amount) AS min_amount, MAX(amount) AS max_amount
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%';
```

**פלט צפוי:**

| rounds | known_amounts | startups | total | avg_amount | min_amount | max_amount |
|---|---|---|---|---|---|---|
| 8 | 7 | 6 | 790 | 112.85714285714286 | 10 | 300 |

מיפוי: B01, B02. בדיקה מקומית עברה.

## 05B — Q05

לכל סקטור ושנת הקמה הצג מספר חברות ומספר חברות שמספר העובדים שלהן ידוע. מיין לפי סקטור ושנה.

**1. תוצאה:** סקטור ושנה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** קיבוץ בשני ממדים; ספירת ערך ידוע.

**4. SQL:**

```sql
SELECT sector,founded_year, COUNT(*) AS companies, COUNT(employees_exact) AS known_employees
FROM `fdb.New_Company` GROUP BY sector,founded_year ORDER BY sector,founded_year;
```

**פלט צפוי:**

| sector | founded_year | companies | known_employees |
|---|---|---|---|
| Cyber | 2018 | 1 | 1 |
| Cyber | 2022 | 1 | 1 |
| Cyber | 2023 | 1 | 0 |
| Food | 2015 | 1 | 1 |
| Food | 2024 | 1 | 1 |
| Health | 2010 | 1 | 1 |
| Health | 2020 | 1 | 1 |
| Health | 2021 | 1 | 1 |

מיפוי: B03. בדיקה מקומית עברה.

## 05C — Q05

לכל סקטור הצג מספר חברות, מספר חברות עם 50 עובדים ומעלה, מספר חברות עם סכום גיוס ידוע מתוך אותן חברות, וסכום וממוצע גיוסים של אותן חברות. אין להסיר סקטור שאין בו חברה זכאית.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** תנאי בתוך מדדים בלבד; THEN 1 לעומת THEN raised.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies,
 COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS eligible,
 COUNT(CASE WHEN employees_exact>=50 THEN raised END) AS known_raised,
 SUM(CASE WHEN employees_exact>=50 THEN raised END) AS total_raised,
 AVG(CASE WHEN employees_exact>=50 THEN raised END) AS avg_raised
FROM `fdb.New_Company` GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | companies | eligible | known_raised | total_raised | avg_raised |
|---|---|---|---|---|---|
| Cyber | 3 | 1 | 1 | 0 | 0 |
| Food | 2 | 0 | 0 | NULL | NULL |
| Health | 3 | 3 | 3 | 600 | 200 |

מיפוי: B03, B06. בדיקה מקומית עברה.

## 05D — Q05

לכל שנה הצג מספר סבבי גיוס, מספר סבבים בסכום של לפחות 100, ומספר החברות השונות שביצעו סבב כזה. ספור מזהים ידועים בלבד.

**1. תוצאה:** שנת גיוס

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** COUNT DISTINCT CASE לעומת COUNT CASE.

**4. SQL:**

```sql
SELECT SUBSTR(date,1,4) AS year,COUNT(*) AS rounds,
 COUNT(CASE WHEN amount>=100 THEN 1 END) AS large_rounds,
 COUNT(DISTINCT CASE WHEN amount>=100 THEN startup END) AS distinct_startups
FROM `fdb.New_Funding_Round` GROUP BY SUBSTR(date,1,4) ORDER BY year;
```

**פלט צפוי:**

| year | rounds | large_rounds | distinct_startups |
|---|---|---|---|
| 2015 | 1 | 0 | 0 |
| 2024 | 4 | 4 | 2 |
| 2025 | 8 | 4 | 3 |

מיפוי: B06, B01. בדיקה מקומית עברה.

## 05E — Q05

פלח את החברות לפי קבוצות גודל: 50 ומעלה, מתחת ל־50, לא ידוע. הצג מספר חברות בכל קבוצה.

**1. תוצאה:** קבוצת גודל

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** קטגוריה מחושבת לפני הקיבוץ.

**4. SQL:**

```sql
SELECT CASE WHEN employees_exact IS NULL THEN 'Unknown' WHEN employees_exact>=50 THEN '50+' ELSE 'Under 50' END AS size,
 COUNT(*) AS companies FROM `fdb.New_Company` GROUP BY size ORDER BY size;
```

**פלט צפוי:**

| size | companies |
|---|---|
| 50+ | 4 |
| Under 50 | 3 |
| Unknown | 1 |

מיפוי: B03, A10. בדיקה מקומית עברה.

## 05F — Q05

לכל סקטור הצג את מספר החברות ואת מספר המדינות השונות הידועות שבהן הן רשומות לפי העמודה country.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** ספירת ערכים ייחודיים בתוך קבוצה, לא מספר חברות.

**בקרה / הנחה:** country הוא שדה המדינה במדגם, אין הסקה על מדינה משפטית או מטה בנתוני אמת.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies,COUNT(DISTINCT country) AS countries FROM `fdb.New_Company` GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | companies | countries |
|---|---|---|
| Cyber | 3 | 1 |
| Food | 2 | 1 |
| Health | 3 | 2 |

מיפוי: B03, A06. בדיקה מקומית עברה.

## 06A — Q06

מבין חברות שהוקמו עד 2023, אתר סקטורים שיש בהם לפחות שתי חברות עם 50 עובדים ומעלה. הצג סקטור, מספר כלל החברות באוכלוסייה ומספר החברות הזכאיות.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** WHERE מגביל אוכלוסייה; HAVING מגביל קבוצות לפי מדד מותנה.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies,COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS eligible
FROM `fdb.New_Company` WHERE founded_year<=2023 GROUP BY sector
HAVING COUNT(CASE WHEN employees_exact>=50 THEN 1 END)>=2 ORDER BY sector;
```

**פלט צפוי:**

| sector | companies | eligible |
|---|---|---|
| Health | 3 | 3 |

מיפוי: B05, B06. בדיקה מקומית עברה.

## 06B — Q06

אתר זוגות (חברה, מזהה כתבה) המופיעים יותר מפעם אחת בטבלת הקישור לכתבות. הצג מזהה חברה, מזהה כתבה ומספר מופעים.

**1. תוצאה:** צירוף חברה וכתבה

**2. מקורות:** `fdb.New_Company_news`

**3. הכרעה:** קיבוץ לפי המפתח העסקי ולא מזהה רשומת הקישור.

**4. SQL:**

```sql
SELECT origin_entity_id,news_id,COUNT(*) AS occurrences FROM `fdb.New_Company_news`
GROUP BY origin_entity_id,news_id HAVING COUNT(*)>1 ORDER BY origin_entity_id,news_id;
```

**פלט צפוי:**

| origin_entity_id | news_id | occurrences |
|---|---|---|
| B | N3 | 2 |

מיפוי: B05, C01. בדיקה מקומית עברה.

## 07A — Q07

לכל סקטור הצג אחוז חברות שמעסיקות לפחות 50 עובדים מתוך כל החברות בסקטור, כולל חברות שמספר עובדיהן אינו ידוע במכנה. הצג גם מונה ומכנה.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** המכנה אינו אוכלוסייה מסוננת; חסר נכלל במכנה לפי הגדרה.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS total,COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS eligible,
 ROUND(100.0*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)/NULLIF(COUNT(*),0),1) AS pct
FROM `fdb.New_Company` GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | total | eligible | pct |
|---|---|---|---|
| Cyber | 3 | 1 | 33.3 |
| Food | 2 | 0 | 0 |
| Health | 3 | 3 | 100 |

מיפוי: B07, B06. בדיקה מקומית עברה.

## 07B — Q07

בכל סקטור, עבור חברות שסכום הגיוס שלהן חיובי ושני סכומי הגיוס ידועים, השווה בין שיעור סכום הגיוסים הפומבי מכלל הסכום לבין ממוצע שיעורי הגיוס הפומבי של החברות.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** יחס סכומים שוקלל לפי סכום; ממוצע יחסים משקלל כל חברה באופן שווה.

**בקרה / הנחה:** הגדרת סכומים כמו 01D; אוכלוסייה זהה לשני המדדים.

**4. SQL:**

```sql
SELECT sector, ROUND(100.0*SUM(publicly_raised)/NULLIF(SUM(raised),0),1) AS weighted_pct,
 ROUND(AVG(100.0*publicly_raised/NULLIF(raised,0)),1) AS company_avg_pct
FROM `fdb.New_Company` WHERE raised>0 AND publicly_raised IS NOT NULL GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | weighted_pct | company_avg_pct |
|---|---|---|
| Cyber | 100 | 100 |
| Food | 0 | 0 |
| Health | 45 | 48.3 |

מיפוי: B08. בדיקה מקומית עברה.

## 07C — Q07

לכל סקטור הצג את מספר החברות ואת חלקו באחוזים מכלל החברות במאגר.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** המכנה הוא סך כל הקבוצות לאחר קיבוץ, לא גודל הקבוצה.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies,
 ROUND(100.0*COUNT(*)/NULLIF(SUM(COUNT(*)) OVER (),0),1) AS pct
FROM `fdb.New_Company` GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | companies | pct |
|---|---|---|
| Cyber | 3 | 37.5 |
| Food | 2 | 25 |
| Health | 3 | 37.5 |

מיפוי: E02, D03. בדיקה מקומית עברה.

## 08A — Q08

הצג את מזהה הסבב, שם החברה וסכום הסבב לכל סבב עם חברה תואמת, שגויס בשנת ההקמה של החברה.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company`

**3. הכרעה:** התאמה לפי מזהה ולפי השוואה בין מקורות.

**בקרה / הנחה:** מפתח c.id ייחודי במדגם בלבד; מחרוזות ISO.

**4. SQL:**

```sql
SELECT f.id,c.name,f.amount FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c
 ON f.startup=c.id AND SUBSTR(f.date,1,4)=CAST(c.founded_year AS STRING) ORDER BY f.id;
```

**פלט צפוי:**

| id | name | amount |
|---|---|---|
| r13 | Futura | 40 |

מיפוי: C01, C02. בדיקה מקומית עברה עם חלופה מקומית.

## 08B — Q08

לכל חברה הצג מספר סבבי גיוס בשנת 2025, סכום גיוסים ידוע ומספר סבבים שסכומם ידוע. הצג גם חברות ללא סבבים. אם אין סבבים, סכום 0; אם יש סבבים אך כל סכומיהם חסרים, השאר NULL.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** שימור בסיס, תנאי התאמה ב־ON, COUNT(id) ולא COUNT(*), הבחנה בין אין סבבים לסכום חסר.

**4. SQL:**

```sql
SELECT c.name,COUNT(f.id) AS rounds,COUNT(f.amount) AS known_amounts,
 CASE WHEN COUNT(f.id)=0 THEN 0 ELSE SUM(f.amount) END AS total
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025%'
GROUP BY c.id,c.name ORDER BY c.name;
```

**פלט צפוי:**

| name | rounds | known_amounts | total |
|---|---|---|---|
| Alpha | 1 | 1 | 100 |
| Beta | 1 | 0 | NULL |
| Cedar | 1 | 1 | 50 |
| Delta | 1 | 1 | 150 |
| Epsilon | 0 | 0 | 0 |
| Futura | 0 | 0 | 0 |
| Gamma | 2 | 2 | 400 |
| Horizon | 0 | 0 | 0 |

מיפוי: C03, C04, C09. בדיקה מקומית עברה.

## 08C — Q08

בבדיקת איכות קישורים, הצג מזהה סבב ומזהה החברה המופנה לכל סבב שאין לו חברה תואמת, והבחן בין מזהה חסר להפניה שבורה.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company`

**3. הכרעה:** שומרים את כל הסבבים; לא מניחים שכל FK תקין.

**4. SQL:**

```sql
SELECT f.id,f.startup,CASE WHEN f.startup IS NULL THEN 'Missing key' ELSE 'Orphan' END AS issue
FROM `fdb.New_Funding_Round` f LEFT JOIN `fdb.New_Company` c ON f.startup=c.id
WHERE c.id IS NULL ORDER BY f.id;
```

**פלט צפוי:**

| id | startup | issue |
|---|---|---|
| r10 | X | Orphan |
| r11 | NULL | Missing key |

מיפוי: C01, C03, C05. בדיקה מקומית עברה.

## 08D — Q08

לכל חברה עם חברה רוכשת מזוהה במאגר הצג את שם הנרכשת ואת שם הרוכשת.

**1. תוצאה:** חברה נרכשת

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** אותה טבלה בשני תפקידים.

**בקרה / הנחה:** acquired_by_key → id היא הנחת קשר למדגם; יש לאמת אותה בנתוני אמת.

**4. SQL:**

```sql
SELECT c.name AS acquired_company,a.name AS acquirer FROM `fdb.New_Company` c
JOIN `fdb.New_Company` a ON c.acquired_by_key=a.id ORDER BY c.name;
```

**פלט צפוי:**

| acquired_company | acquirer |
|---|---|
| Alpha | Gamma |
| Cedar | Alpha |

מיפוי: C06. בדיקה מקומית עברה.

## 08E — Q08

לכל סבב גיוס עם משקיעים מזוהים, הצג שם החברה המגייסת, מזהה הסבב ושם המשקיע. אל תציג אותו משקיע פעמיים באותו סבב.

**1. תוצאה:** סבב ומשקיע

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`, `fdb.New_Funding_Round_known_investors`

**3. הכרעה:** שרשור דרך טבלת גישור; הגדרת ייחודיות הצירוף.

**בקרה / הנחה:** לתרגיל: known_investors מזהה ישות ב־New_Company; הסרת כפילויות נעשית לפי מפתחות הסבב והמשקיע לפני השלמת שמות; בנתוני אמת יש לאמת את מפתחות הישויות.

**4. SQL:**

```sql
SELECT c.name AS startup_name,f.id AS round_id,v.name AS investor_name
FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
JOIN (SELECT DISTINCT origin_entity_id,known_investors FROM `fdb.New_Funding_Round_known_investors`) i ON f.id=i.origin_entity_id
JOIN `fdb.New_Company` v ON v.id=i.known_investors ORDER BY round_id,investor_name;
```

**פלט צפוי:**

| startup_name | round_id | investor_name |
|---|---|---|
| Alpha | r01 | Beta |
| Alpha | r01 | Gamma |
| Alpha | r02 | Gamma |
| Alpha | r03 | Gamma |
| Beta | r04 | Alpha |
| Beta | r04 | Gamma |
| Delta | r07 | Alpha |

מיפוי: C07, C01. בדיקה מקומית עברה.

## 08F — Q08

לכל סבב עם חברה תואמת, הצג את סכום הסבב המקורי ואת מספר המשקיעים השונים הידועים, גם כאשר אין משקיעים ידועים.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company`, `fdb.New_Funding_Round_known_investors`

**3. הכרעה:** הסכום שייך לסבב ואסור לסכום אותו לאחר הכפלת שורות. MAX רק אם מזהה הסבב ייחודי והסכום קבוע.

**4. SQL:**

```sql
SELECT f.id,MAX(f.amount) AS round_amount,COUNT(DISTINCT i.known_investors) AS investors
FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c ON f.startup=c.id
LEFT JOIN `fdb.New_Funding_Round_known_investors` i ON f.id=i.origin_entity_id
GROUP BY f.id ORDER BY f.id;
```

**פלט צפוי:**

| id | round_amount | investors |
|---|---|---|
| r01 | 100 | 2 |
| r02 | 200 | 1 |
| r03 | 200 | 1 |
| r04 | 300 | 2 |
| r05 | NULL | 0 |
| r06 | 50 | 0 |
| r07 | 150 | 1 |
| r08 | 300 | 0 |
| r09 | 100 | 0 |
| r12 | 100 | 0 |
| r13 | 40 | 0 |

מיפוי: C08, C07, C01. בדיקה מקומית עברה.

## 08G — Q08

לכל חברה הצג מספר סבבים, סכום גיוסים ומספר כתבות ייחודיות. כל החברות חייבות להופיע. חברה ללא סבבים תקבל סכום 0, חברה עם סבבים שסכומיהם חסרים תקבל NULL.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company_news`, `fdb.New_Company`

**3. הכרעה:** שני מקורות פירוט עצמאיים: סכם כל אחד לפני החיבור.

**בקרה / הנחה:** Fan-out: Alpha 4 סבבים × 2 כתבות. SUM DISTINCT אינו פתרון: r02/r03 הם שני אירועים נפרדים עם אותו סכום.

**4. SQL:**

```sql
WITH f AS (SELECT startup,COUNT(*) AS rounds,SUM(amount) AS total FROM `fdb.New_Funding_Round` GROUP BY startup),
 n AS (SELECT origin_entity_id,COUNT(DISTINCT news_id) AS articles FROM `fdb.New_Company_news` GROUP BY origin_entity_id)
SELECT c.name,COALESCE(f.rounds,0) AS rounds,CASE WHEN f.rounds IS NULL THEN 0 ELSE f.total END AS total,
 COALESCE(n.articles,0) AS articles
FROM `fdb.New_Company` c LEFT JOIN f ON c.id=f.startup LEFT JOIN n ON c.id=n.origin_entity_id ORDER BY c.name;
```

**פלט צפוי:**

| name | rounds | total | articles |
|---|---|---|---|
| Alpha | 4 | 600 | 2 |
| Beta | 2 | 300 | 1 |
| Cedar | 1 | 50 | 0 |
| Delta | 1 | 150 | 0 |
| Epsilon | 0 | 0 | 1 |
| Futura | 1 | 40 | 0 |
| Gamma | 2 | 400 | 0 |
| Horizon | 0 | 0 | 0 |

מיפוי: C08, C10, C09, D03. בדיקה מקומית עברה.

## 09A — Q09

הצג חברות שביצעו לפחות סבב אחד ב־2025, כל חברה פעם אחת.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** בדיקת קיום בלבד; אין צורך בפרטי הסבבים.

**4. SQL:**

```sql
SELECT c.name FROM `fdb.New_Company` c WHERE EXISTS
 (SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025%') ORDER BY c.name;
```

**פלט צפוי:**

| name |
|---|
| Alpha |
| Beta |
| Cedar |
| Delta |
| Gamma |

מיפוי: C05, D04. בדיקה מקומית עברה.

## 09B — Q09

הצג חברות שלא ביצעו אף סבב גיוס ב־2025, כולל חברות שלא גייסו מעולם.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** NOT EXISTS בודק את תנאי השנה בתוך ההתאמה.

**4. SQL:**

```sql
SELECT c.name FROM `fdb.New_Company` c WHERE NOT EXISTS
 (SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025%') ORDER BY c.name;
```

**פלט צפוי:**

| name |
|---|
| Epsilon |
| Futura |
| Horizon |

מיפוי: C05, D04. בדיקה מקומית עברה.

## 09C — Q09

הצג את שמות החברות השייכות לסקטורים שבהם יש לפחות שלוש חברות.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** רשימת זכאות מחושבת ברמת הסקטור.

**4. SQL:**

```sql
SELECT name FROM `fdb.New_Company` WHERE sector IN
 (SELECT sector FROM `fdb.New_Company` GROUP BY sector HAVING COUNT(*)>=3) ORDER BY name;
```

**פלט צפוי:**

| name |
|---|
| Alpha |
| Beta |
| Cedar |
| Delta |
| Epsilon |
| Gamma |

מיפוי: D05, B05. בדיקה מקומית עברה.

## 09D — Q09

הצג חברות שמעולם לא גייסו לפי רשימת מזהי החברות בסבבים. כתוב פתרון המבוסס על אי־שייכות לרשימה.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** NOT IN חייב להחריג NULL מרשימת ההשוואה.

**בקרה / הנחה:** חלופת NOT EXISTS עדיפה אם רשימת המזהים עלולה להכיל NULL.

**4. SQL:**

```sql
SELECT name FROM `fdb.New_Company` WHERE id NOT IN
 (SELECT startup FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL) ORDER BY name;
```

**פלט צפוי:**

| name |
|---|
| Epsilon |
| Horizon |

מיפוי: D05, C05. בדיקה מקומית עברה.

## 10A — Q10

צור רשימת מזהי חברות עם גיוס ב־2024 או ב־2025, ללא כפילויות וללא מזהה חסר. בשלב ראשון כלול גם הפניות שאין להן חברה תואמת.

**1. תוצאה:** מזהה חברה

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** UNION של שתי אוכלוסיות; לא JOIN.

**4. SQL:**

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
UNION DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

**פלט צפוי:**

| startup |
|---|
| A |
| B |
| C |
| D |
| G |
| X |

מיפוי: C11. בדיקה מקומית עברה עם חלופה מקומית.

## 10B — Q10

הצג מזהי חברות שביצעו סבבי גיוס גם ב־2024 וגם ב־2025. כל מזהה פעם אחת.

**1. תוצאה:** מזהה חברה

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** חפיפה של קבוצות.

**4. SQL:**

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
INTERSECT DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

**פלט צפוי:**

| startup |
|---|
| A |
| B |

מיפוי: C11. בדיקה מקומית עברה עם חלופה מקומית.

## 10C — Q10

הצג מזהי חברות שביצעו סבב ב־2025 אך לא ב־2024. החרג מזהים חסרים, כלול הפניות שבורות לצורך הבדיקה.

**1. תוצאה:** מזהה חברה

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** הפרש אוכלוסיות; כיוון ההפרש חשוב.

**4. SQL:**

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL
EXCEPT DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL ORDER BY startup;
```

**פלט צפוי:**

| startup |
|---|
| C |
| D |
| G |
| X |

מיפוי: C11. בדיקה מקומית עברה עם חלופה מקומית.

## 10D — Q10

לכל מזהה שמופיע לפחות באחת משתי אוכלוסיות הגיוס 2024/2025, הצג את מספר הסבבים בכל שנה, כולל אפס כאשר אין פעילות בשנה השנייה. החרג מזהים חסרים.

**1. תוצאה:** מזהה חברה

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** FULL JOIN בין שני סיכומים; שימור שני הצדדים.

**4. SQL:**

```sql
WITH a AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL GROUP BY startup),
 b AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL GROUP BY startup)
SELECT COALESCE(a.startup,b.startup) AS company_id,COALESCE(a.n,0) AS rounds_2024,COALESCE(b.n,0) AS rounds_2025
FROM a FULL OUTER JOIN b ON a.startup=b.startup ORDER BY company_id;
```

**פלט צפוי:**

| company_id | rounds_2024 | rounds_2025 |
|---|---|---|
| A | 3 | 1 |
| B | 1 | 1 |
| C | 0 | 1 |
| D | 0 | 1 |
| G | 0 | 2 |
| X | 0 | 1 |

מיפוי: C03, C11. בדיקה מקומית עברה.

## 10E — Q10

הכן רשימה אחת של כל מזהי החברות מתוך סבבי 2024 ו־2025, שורה לכל מופע גיוס. אין להסיר חזרות; החרג מזהה חסר.

**1. תוצאה:** מופע גיוס

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** UNION ALL משמר חזרות.

**4. SQL:**

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
UNION ALL
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

**פלט צפוי:**

| startup |
|---|
| A |
| A |
| A |
| A |
| B |
| B |
| C |
| D |
| G |
| G |
| X |

מיפוי: C11. בדיקה מקומית עברה.

## 11A — Q11

לצורך מחקר שיתופי פעולה, הצג את כל זוגות החברות השונות בסקטור Health, ללא זוג הפוך וללא התאמה של חברה לעצמה.

**1. תוצאה:** זוג חברות

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** מפתח סדר קובע זוג ייחודי; לא נדרש קשר קיים.

**4. SQL:**

```sql
SELECT a.name AS company_a,b.name AS company_b FROM `fdb.New_Company` a JOIN `fdb.New_Company` b
 ON a.sector=b.sector AND a.id<b.id WHERE a.sector='Health' ORDER BY a.name,b.name;
```

**פלט צפוי:**

| company_a | company_b |
|---|---|
| Alpha | Beta |
| Alpha | Gamma |
| Beta | Gamma |

מיפוי: C06. בדיקה מקומית עברה.

## 11B — Q11

הכן שלד דיווח לכל סקטור ידוע ולכל שנת גיוס 2024 ו־2025, גם אם לסקטור אין פעילות בשנה מסוימת.

**1. תוצאה:** סקטור ושנה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** יצירת צירופים; הגבלת אוכלוסיות לפני CROSS JOIN.

**בקרה / הנחה:** רשימת השנים מוגדרת באופן עצמאי מנתוני הגיוסים, ולכן גם שנה ללא פעילות נשמרת.

**4. SQL:**

```sql
WITH sectors AS (SELECT DISTINCT sector FROM `fdb.New_Company` WHERE sector IS NOT NULL),
 years AS (SELECT '2024' AS year UNION ALL SELECT '2025')
SELECT sector,year FROM sectors CROSS JOIN years ORDER BY sector,year;
```

**פלט צפוי:**

| sector | year |
|---|---|
| Cyber | 2024 |
| Cyber | 2025 |
| Food | 2024 |
| Food | 2025 |
| Health | 2024 |
| Health | 2025 |

מיפוי: C06, C09. בדיקה מקומית עברה.

## 12A — Q12

הצג את שמות החברות שמספר עובדיהן גבוה מממוצע העובדים בכלל החברות, כולל חברות עם 0 עובדים באוכלוסיית הממוצע.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** הסף מחושב על כלל האוכלוסייה; אינו אגרגציה מותנית.

**4. SQL:**

```sql
SELECT name,employees_exact FROM `fdb.New_Company` WHERE employees_exact>
 (SELECT AVG(employees_exact) FROM `fdb.New_Company`) ORDER BY name;
```

**פלט צפוי:**

| name | employees_exact |
|---|---|
| Alpha | 100 |
| Beta | 50 |
| Cedar | 50 |
| Gamma | 100 |

מיפוי: D01, E01. בדיקה מקומית עברה.

## 12B — Q12

הצג חברות שמספר עובדיהן גבוה מממוצע העובדים בסקטור שלהן, יחד עם מספר העובדים.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סף מחושב תלוי סקטור; משווים לכל חברה.

**4. SQL:**

```sql
SELECT c.name,c.employees_exact FROM `fdb.New_Company` c WHERE c.employees_exact>
 (SELECT AVG(x.employees_exact) FROM `fdb.New_Company` x WHERE x.sector=c.sector) ORDER BY c.name;
```

**פלט צפוי:**

| name | employees_exact |
|---|---|
| Alpha | 100 |
| Cedar | 50 |
| Gamma | 100 |
| Horizon | 10 |

מיפוי: D01, E01. בדיקה מקומית עברה.

## 12C — Q12

הצג רק חברות שהוקמו מ־2020 ואילך, יחד עם ממוצע העובדים בסקטור שלהן המחושב על כל שנות ההקמה. הצג גם ממוצע כלל החברות.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סינון התצוגה אחרי חישוב ההקשר; לא למחוק חברות ותיקות לפני החלון.

**4. SQL:**

```sql
WITH x AS (SELECT name,founded_year,employees_exact,AVG(employees_exact) OVER (PARTITION BY sector) AS sector_avg,
 AVG(employees_exact) OVER () AS overall_avg FROM `fdb.New_Company`)
SELECT name,ROUND(sector_avg,2) AS sector_avg,ROUND(overall_avg,2) AS overall_avg FROM x WHERE founded_year>=2020 ORDER BY name;
```

**פלט צפוי:**

| name | sector_avg | overall_avg |
|---|---|---|
| Beta | 83.33 | 47.14 |
| Delta | 35 | 47.14 |
| Epsilon | 35 | 47.14 |
| Gamma | 83.33 | 47.14 |
| Horizon | 5 | 47.14 |

מיפוי: D01, E01. בדיקה מקומית עברה.

## 12D — Q12

הצג סקטורים שבהם מספר החברות גבוה מממוצע מספר החברות בסקטור. הצג סקטור ומספר חברות.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סף הוא אגרגציה על תוצאות קיבוץ; HAVING משתמש בשאילתת משנה.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies FROM `fdb.New_Company` GROUP BY sector
HAVING COUNT(*)>(SELECT AVG(n) FROM (SELECT COUNT(*) AS n FROM `fdb.New_Company` GROUP BY sector) AS sizes) ORDER BY sector;
```

**פלט צפוי:**

| sector | companies |
|---|---|
| Cyber | 3 |
| Health | 3 |

מיפוי: D02, B05. בדיקה מקומית עברה.

## 13A — Q13

מה ממוצע מספר סבבי הגיוס לחברה בכל סקטור? כלול חברות ללא גיוסים (אפס) והחרג סבבים ללא חברה תואמת.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** ספירה לחברה תחילה, ואז ממוצע לסקטור.

**4. SQL:**

```sql
WITH per_company AS (SELECT c.id,c.sector,COUNT(f.id) AS rounds FROM `fdb.New_Company` c
 LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup GROUP BY c.id,c.sector)
SELECT sector,ROUND(AVG(rounds),2) AS avg_rounds FROM per_company GROUP BY sector ORDER BY sector;
```

**פלט צפוי:**

| sector | avg_rounds |
|---|---|
| Cyber | 0.67 |
| Food | 0.5 |
| Health | 2.67 |

מיפוי: D02, D03, C09. בדיקה מקומית עברה.

## 13B — Q13

חשב את ממוצע סכומי הגיוס המצטברים לחברות שביצעו לפחות שני סבבים. כלול רק חברות במאגר וסכומים ידועים. הצג מספר החברות ששימשו לחישוב ואת הממוצע.

**1. תוצאה:** שורת סיכום

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** סכום וספירה לחברה, סינון ביניים, ואז AVG; מדד אחר על אותה תוצאה.

**4. SQL:**

```sql
WITH totals AS (SELECT c.id,COUNT(f.id) AS rounds,SUM(f.amount) AS total FROM `fdb.New_Company` c
 JOIN `fdb.New_Funding_Round` f ON c.id=f.startup GROUP BY c.id), eligible AS (SELECT * FROM totals WHERE rounds>=2 AND total IS NOT NULL)
SELECT COUNT(*) AS companies,ROUND(AVG(total),2) AS avg_total FROM eligible;
```

**פלט צפוי:**

| companies | avg_total |
|---|---|
| 3 | 433.33 |

מיפוי: D02, D03. בדיקה מקומית עברה.

## 14A — Q14

הצג שתי חברות עם מספר העובדים הגבוה ביותר. בשוויון בחר לפי מזהה חברה עולה. לאחר מכן הצג את עמוד התוצאות השני (שתי החברות הבאות).

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** מיון, מכסה, שובר שוויון ודפדוף.

**4. SQL:**

```sql
SELECT name,employees_exact FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL
ORDER BY employees_exact DESC,id LIMIT 2 OFFSET 2;
```

זהו פתרון העמוד השני. לעמוד הראשון הסר OFFSET 2: Alpha ו־Gamma. בדיקת עמוד ראשון נכללת בנפרד.

**פלט צפוי:**

| name | employees_exact |
|---|---|
| Beta | 50 |
| Cedar | 50 |

מיפוי: A04, A05. בדיקה מקומית עברה.

## 14B — Q14

דרג את כל החברות עם מספר עובדים ידוע בכל סקטור לפי מספר עובדים יורד. חברות שוות יקבלו אותו דירוג ללא פערים.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** DENSE_RANK מול RANK ו־ROW_NUMBER; שובר סדר תצוגה אינו חלק ממפתח הדירוג.

**4. SQL:**

```sql
SELECT name,sector,employees_exact,DENSE_RANK() OVER (PARTITION BY sector ORDER BY employees_exact DESC) AS ranking
FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL ORDER BY sector,ranking,name;
```

**פלט צפוי:**

| name | sector | employees_exact | ranking |
|---|---|---|---|
| Cedar | Cyber | 50 | 1 |
| Delta | Cyber | 20 | 2 |
| Horizon | Food | 10 | 1 |
| Futura | Food | 0 | 2 |
| Alpha | Health | 100 | 1 |
| Gamma | Health | 100 | 1 |
| Beta | Health | 50 | 2 |

מיפוי: E03. בדיקה מקומית עברה.

## 14C — Q14

הצג את הגיוס האחרון של כל חברה לפי תאריך; בשוויון בחר מזהה סבב גבוה יותר. הצג מזהה חברה, מזהה סבב, תאריך וסכום. רק חברות עם סבב וחברה תואמת.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company`

**3. הכרעה:** בחירת רשומת מקור, לא MAX על כל עמודה.

**4. SQL:**

```sql
WITH x AS (SELECT f.startup,f.id,f.date,f.amount,ROW_NUMBER() OVER(PARTITION BY f.startup ORDER BY f.date DESC,f.id DESC) AS rn
 FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c ON f.startup=c.id)
SELECT startup,id,date,amount FROM x WHERE rn=1 ORDER BY startup;
```

**פלט צפוי:**

| startup | id | date | amount |
|---|---|---|---|
| A | r12 | 2025-01-20 | 100 |
| B | r05 | 2025-01-15 | NULL |
| C | r06 | 2025-01-10 | 50 |
| D | r07 | 2025-02-15 | 150 |
| F | r13 | 2015-06-01 | 40 |
| G | r09 | 2025-03-21 | 100 |

מיפוי: E03. בדיקה מקומית עברה.

## 14D — Q14

הצג בכל סקטור את החברה המובילה במספר עובדים, כולל כל החברות השוות במקום הראשון.

**1. תוצאה:** חברה מובילה בסקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** RANK עם שוויון; לא ROW_NUMBER.

**4. SQL:**

```sql
WITH x AS (SELECT name,sector,employees_exact,RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS r
 FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL)
SELECT name,sector,employees_exact FROM x WHERE r=1 ORDER BY sector,name;
```

**פלט צפוי:**

| name | sector | employees_exact |
|---|---|---|
| Cedar | Cyber | 50 |
| Horizon | Food | 10 |
| Alpha | Health | 100 |
| Gamma | Health | 100 |

מיפוי: E03. בדיקה מקומית עברה.

## 14E — Q14

הצג את שני הסקטורים שבהם סכום סבבי הגיוס הידועים ב־2025 הוא הגבוה ביותר, מתוך סבבים עם חברה תואמת. הצג סקטור וסכום; בשוויון מיין לפי שם הסקטור.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** קיבוץ קודם לבחירת קבוצות מובילות.

**4. SQL:**

```sql
SELECT c.sector,SUM(f.amount) AS total FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
WHERE f.date LIKE '2025%' AND f.amount IS NOT NULL GROUP BY c.sector ORDER BY total DESC,c.sector LIMIT 2;
```

**פלט צפוי:**

| sector | total |
|---|---|
| Health | 500 |
| Cyber | 200 |

מיפוי: B04, A05. בדיקה מקומית עברה.

## 14F — Q14

הצג ארבע חברות ראשונות ברשימת כל החברות המסודרת לפי מספר עובדים עולה, כאשר ערכים חסרים יופיעו בתחילה; בשוויון מיין לפי שם.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סדר חסרים מפורש; הגבלה לאחר מיון.

**4. SQL:**

```sql
SELECT name,employees_exact FROM `fdb.New_Company` ORDER BY employees_exact ASC NULLS FIRST,name LIMIT 4;
```

**פלט צפוי:**

| name | employees_exact |
|---|---|
| Epsilon | NULL |
| Futura | 0 |
| Horizon | 10 |
| Delta | 20 |

מיפוי: A05, A04. בדיקה מקומית עברה.

## 15A — Q15

לכל סבב של Alpha הצג את סכום הסבב הקודם והבא ואת הפער מהקודם. סדר לפי תאריך ואז מזהה.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** LAG/LEAD מחזירים רשומה סמוכה; הסכום הראשון הקודם חסר.

**4. SQL:**

```sql
SELECT f.id,f.amount,LAG(f.amount) OVER(ORDER BY f.date,f.id) AS previous_amount,
 LEAD(f.amount) OVER(ORDER BY f.date,f.id) AS next_amount,
 f.amount-LAG(f.amount) OVER(ORDER BY f.date,f.id) AS change_amount
FROM `fdb.New_Funding_Round` f WHERE f.startup='A' ORDER BY f.date,f.id;
```

**פלט צפוי:**

| id | amount | previous_amount | next_amount | change_amount |
|---|---|---|---|---|
| r01 | 100 | NULL | 200 | NULL |
| r02 | 200 | 100 | 200 | 100 |
| r03 | 200 | 200 | 100 | 0 |
| r12 | 100 | 200 | NULL | -100 |

מיפוי: E04. בדיקה מקומית עברה.

## 15B — Q15

לכל חודש שבו קיימים סבבים במהלך 2024–2025, הצג סכום גיוסים ידועים ואת שיעור השינוי ביחס לחודש הקלנדרי הקודם. אם החודש הקודם חסר או סכומו אפס, הצג NULL.

**1. תוצאה:** חודש

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** חודש קלנדרי קודם אינו בהכרח הרשומה הקודמת. התאמת חודש מדויקת.

**בקרה / הנחה:** כל הסבבים במדגם, גם הפניות שבורות. אם נדרש ציר חודשים מלא יש להשלים חודשים בנפרד.

**4. SQL:**

```sql
WITH m AS (SELECT DATE_TRUNC(SAFE_CAST(date AS DATE),MONTH) AS month,SUM(amount) AS total
 FROM `fdb.New_Funding_Round` WHERE date>='2024-01-01' AND date<'2026-01-01' GROUP BY month)
SELECT a.month,a.total,b.total AS previous_total,ROUND(100.0*(a.total-b.total)/NULLIF(b.total,0),1) AS change_pct
FROM m a LEFT JOIN m b ON b.month=DATE_SUB(a.month,INTERVAL 1 MONTH) ORDER BY a.month;
```

**פלט צפוי:**

| month | total | previous_total | change_pct |
|---|---|---|---|
| 2024-01-01 | 100 | NULL | NULL |
| 2024-03-01 | 700 | NULL | NULL |
| 2025-01-01 | 150 | NULL | NULL |
| 2025-02-01 | 150 | 150 | 0 |
| 2025-03-01 | 480 | 150 | 220 |
| 2025-04-01 | 10 | 480 | -97.9 |

מיפוי: E04, A09, D03. בדיקה מקומית עברה עם חלופה מקומית.

## 16A — Q16

לכל סבב של Alpha הצג את סכום הסבב הראשון, האחרון והשני, לצד סכום הסבב הנוכחי.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** מסגרת מלאה, לא ברירת מחדל של LAST_VALUE; סדר יציב.

**4. SQL:**

```sql
SELECT id,amount,FIRST_VALUE(amount) OVER w AS first_amount,LAST_VALUE(amount) OVER w AS last_amount,
 NTH_VALUE(amount,2) OVER w AS second_amount FROM `fdb.New_Funding_Round` WHERE startup='A'
WINDOW w AS (ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) ORDER BY date,id;
```

**פלט צפוי:**

| id | amount | first_amount | last_amount | second_amount |
|---|---|---|---|---|
| r01 | 100 | 100 | 100 | 200 |
| r02 | 200 | 100 | 100 | 200 |
| r03 | 200 | 100 | 100 | 200 |
| r12 | 100 | 100 | 100 | 200 |

מיפוי: E06. בדיקה מקומית עברה.

## 17A — Q17

הצג לכל סבב של Alpha את סכומו ואת סכום הגיוסים המצטבר עד אותו סבב. סדר לפי תאריך ואז מזהה.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** מסגרת מתחילת הרצף עד השורה הנוכחית; ROWS.

**4. SQL:**

```sql
SELECT id,date,amount,SUM(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative
FROM `fdb.New_Funding_Round` WHERE startup='A' ORDER BY date,id;
```

**פלט צפוי:**

| id | date | amount | cumulative |
|---|---|---|---|
| r01 | 2024-01-10 | 100 | 100 |
| r02 | 2024-03-05 | 200 | 300 |
| r03 | 2024-03-05 | 200 | 500 |
| r12 | 2025-01-20 | 100 | 600 |

מיפוי: E05. בדיקה מקומית עברה.

## 18A — Q18

לכל סבב של Alpha הצג את ממוצע הסכומים של שלושת הסבבים האחרונים, כולל הנוכחי. בתחילת הרצף השתמש בכל הסבבים הזמינים.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** מסגרת של 3 רשומות, לא 3 חודשים.

**4. SQL:**

```sql
SELECT id,ROUND(AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW),2) AS moving_avg
FROM `fdb.New_Funding_Round` WHERE startup='A' ORDER BY date,id;
```

**פלט צפוי:**

| id | moving_avg |
|---|---|
| r01 | 100 |
| r02 | 150 |
| r03 | 166.67 |
| r12 | 166.67 |

מיפוי: E05. בדיקה מקומית עברה.

## 18B — Q18

לכל סבב של Alpha הצג את סכום כל סבביה ב־30 הימים האחרונים, כולל היום הנוכחי וכל הסבבים באותו יום.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** טווח ימים קלנדרי, לא מספר שורות; RANGE כולל שווים באותו מפתח.

**בקרה / הנחה:** 30 ימים כולל היום = היום ו־29 ימים לפניו. BigQuery UNIX_DATE; מקומי julianday.

**4. SQL:**

```sql
SELECT id,date,SUM(amount) OVER(ORDER BY UNIX_DATE(SAFE_CAST(date AS DATE)) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW) AS trailing_30_days
FROM `fdb.New_Funding_Round` WHERE startup='A' ORDER BY date,id;
```

**פלט צפוי:**

| id | date | trailing_30_days |
|---|---|---|
| r01 | 2024-01-10 | 100 |
| r02 | 2024-03-05 | 400 |
| r03 | 2024-03-05 | 400 |
| r12 | 2025-01-20 | 100 |

מיפוי: E05, A14. בדיקה מקומית עברה עם חלופה מקומית.

## M01 — Q05 Q07 Q08

לכל סקטור הצג מספר חברות, מספר חברות שביצעו לפחות סבב ב־2025 ואחוז החברות שגייסו באותה שנה. כל החברות במכנה, כולל ללא פעילות.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** קודם זכאות לחברה, אחר כך סיכום; לא לספור חברה פעמיים בעקבות סבבים.

**4. SQL:**

```sql
SELECT c.sector,COUNT(DISTINCT c.id) AS companies,COUNT(DISTINCT f.startup) AS funded,
 ROUND(100.0*COUNT(DISTINCT f.startup)/NULLIF(COUNT(DISTINCT c.id),0),1) AS pct
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025%'
GROUP BY c.sector ORDER BY c.sector;
```

**פלט צפוי:**

| sector | companies | funded | pct |
|---|---|---|---|
| Cyber | 3 | 2 | 66.7 |
| Food | 2 | 0 | 0 |
| Health | 3 | 3 | 100 |

מיפוי: B06, B07, C09. בדיקה מקומית עברה.

## M02 — Q08 Q13 Q14

לכל סקטור הצג את החברה בעלת סכום הגיוסים הידועים הגבוה ביותר (מתוך חברות עם לפחות סבב אחד שסכומו ידוע). כלול את כל השוות במקום הראשון.

**1. תוצאה:** חברה מובילה בסקטור

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** תחילה סכום לחברה, אחר כך דירוג; לא לבחור סבב בודד.

**4. SQL:**

```sql
WITH totals AS (SELECT c.id,c.name,c.sector,SUM(f.amount) AS total FROM `fdb.New_Company` c
 JOIN `fdb.New_Funding_Round` f ON c.id=f.startup GROUP BY c.id,c.name,c.sector HAVING COUNT(f.amount)>0),
 ranked AS (SELECT *,RANK() OVER(PARTITION BY sector ORDER BY total DESC) AS r FROM totals)
SELECT name,sector,total FROM ranked WHERE r=1 ORDER BY sector,name;
```

**פלט צפוי:**

| name | sector | total |
|---|---|---|
| Delta | Cyber | 150 |
| Futura | Food | 40 |
| Alpha | Health | 600 |

מיפוי: C10, D03, E03. בדיקה מקומית עברה.

## M03 — Q07 Q05 Q06

אתר סקטורים שבהם לפחות מחצית החברות מעסיקות 50 עובדים ומעלה. הצג סקטור, מספר חברות ואחוז הזכאיות. כל החברות במכנה.

**1. תוצאה:** סקטור

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** סינון על תוצאת יחס אגרגטיבי; לא WHERE על עובדים.

**4. SQL:**

```sql
SELECT sector,COUNT(*) AS companies,ROUND(100.0*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)/NULLIF(COUNT(*),0),1) AS pct
FROM `fdb.New_Company` GROUP BY sector
HAVING 100.0*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)/NULLIF(COUNT(*),0)>=50 ORDER BY sector;
```

**פלט צפוי:**

| sector | companies | pct |
|---|---|---|
| Health | 3 | 100 |

מיפוי: B06, B07, B05. בדיקה מקומית עברה.

## M04 — Q11 Q08 Q05 Q15

לכל סקטור ולשנים 2024 ו־2025 הצג מספר סבבי גיוס עם חברה תואמת, גם כשלא היה גיוס, ואת השינוי במספר הסבבים מ־2024 ל־2025 (לשנה השנייה בלבד).

**1. תוצאה:** סקטור ושנה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** ציר מלא, שימור עם אפסים, ואז השוואת שנה.

**4. SQL:**

```sql
WITH sectors AS (SELECT DISTINCT sector FROM `fdb.New_Company` WHERE sector IS NOT NULL),
 years AS (SELECT '2024' AS year UNION ALL SELECT '2025'), counts AS (
 SELECT c.sector,SUBSTR(f.date,1,4) AS year,COUNT(*) AS n FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
 WHERE f.date>='2024-01-01' AND f.date<'2026-01-01' GROUP BY c.sector,year),
 grid AS (SELECT s.sector,y.year,COALESCE(n.n,0) AS rounds FROM sectors s CROSS JOIN years y LEFT JOIN counts n ON s.sector=n.sector AND y.year=n.year)
SELECT sector,year,rounds,rounds-LAG(rounds) OVER(PARTITION BY sector ORDER BY year) AS change FROM grid ORDER BY sector,year;
```

**פלט צפוי:**

| sector | year | rounds | change |
|---|---|---|---|
| Cyber | 2024 | 0 | NULL |
| Cyber | 2025 | 2 | 2 |
| Food | 2024 | 0 | NULL |
| Food | 2025 | 0 | 0 |
| Health | 2024 | 4 | NULL |
| Health | 2025 | 4 | 0 |

מיפוי: C06, C09, E04, D03. בדיקה מקומית עברה.

## M05 — Q09 Q11

אתר מזהי משקיעים שהשתתפו בכל סבבי הגיוס של Alpha בשנת 2024 (שלושה סבבים במדגם). הצג כל מזהה משקיע פעם אחת; אם אין סבבים נדרשים, אין זכאים.

**1. תוצאה:** משקיע

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Funding_Round_known_investors`

**3. הכרעה:** קיום מלא; double NOT EXISTS; כפילות גישור אינה עדות לכיסוי נוסף.

**4. SQL:**

```sql
WITH required AS (SELECT id FROM `fdb.New_Funding_Round` WHERE startup='A' AND date LIKE '2024%'),
 investors AS (SELECT DISTINCT known_investors AS investor FROM `fdb.New_Funding_Round_known_investors` WHERE known_investors IS NOT NULL)
SELECT investor FROM investors v WHERE EXISTS (SELECT 1 FROM required)
 AND NOT EXISTS (SELECT 1 FROM required r WHERE NOT EXISTS (SELECT 1 FROM `fdb.New_Funding_Round_known_investors` i WHERE i.origin_entity_id=r.id AND i.known_investors=v.investor)) ORDER BY investor;
```

**פלט צפוי:**

| investor |
|---|
| G |

מיפוי: C07, D04. בדיקה מקומית עברה.

## M06 — Q01 Q02 Q03

הצג את רשימת החודשים בשנת 2025 שבהם קיימים סבבי גיוס, כחודש קלנדרי בפורמט YYYY-MM. כל חודש פעם אחת, כולל חודשים שבהם לא ידועים סכומים.

**1. תוצאה:** חודש

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** הפקת חודש ממחרוזת ISO ולאחר מכן ייחודיות; אין אגרגציה.

**4. SQL:**

```sql
SELECT DISTINCT SUBSTR(date,1,7) AS month FROM `fdb.New_Funding_Round`
WHERE date LIKE '2025%' ORDER BY month;
```

**פלט צפוי:**

| month |
|---|
| 2025-01 |
| 2025-02 |
| 2025-03 |
| 2025-04 |

מיפוי: A06, A14. בדיקה מקומית עברה.

## M07 — Q03 Q04

לכל חברה הצג שם ושיעור סכום גיוס פומבי מתוך הכולל. סווג כחברה עם רוב גיוס פומבי אם האחוז לפחות 50, אחרת מיעוט; אם המכנה לא חיובי או אחד הסכומים חסר, סמן לא ידוע.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`

**3. הכרעה:** שיעור בשורה; חישוב אחד בתוצאת ביניים ושימוש בו לסיווג, לא סינון.

**בקרה / הנחה:** הגדרת סכומי גיוס כמו 01D. הקטגוריה Majority כוללת בדיוק 50% לפי הגדרת התרגיל.

**4. SQL:**

```sql
WITH x AS (SELECT name,CASE WHEN raised>0 THEN 100.0*publicly_raised/NULLIF(raised,0) END AS pct
 FROM `fdb.New_Company`)
SELECT name,pct,CASE WHEN pct IS NULL THEN 'Unknown' WHEN pct>=50 THEN 'Majority' ELSE 'Minority' END AS visibility
FROM x ORDER BY name;
```

**פלט צפוי:**

| name | pct | visibility |
|---|---|---|
| Alpha | 70 | Majority |
| Beta | 25 | Minority |
| Cedar | NULL | Unknown |
| Delta | 100 | Majority |
| Epsilon | NULL | Unknown |
| Futura | 0 | Minority |
| Gamma | 50 | Majority |
| Horizon | NULL | Unknown |

מיפוי: A08, A09, A10. בדיקה מקומית עברה.

## M08 — Q10 Q09

הצג את מזהי החברות שביצעו סבב גיוס בשנת 2024 וגם מופיעות לפחות פעם אחת בטבלת קישורי כתבות. כל מזהה פעם אחת.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Funding_Round`, `fdb.New_Company_news`

**3. הכרעה:** חפיפה בין אוכלוסיות ממקורות שונים; כפילות כתבות אינה מוסיפה חברה.

**4. SQL:**

```sql
SELECT startup AS company_id FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
INTERSECT DISTINCT
SELECT origin_entity_id FROM `fdb.New_Company_news` WHERE origin_entity_id IS NOT NULL ORDER BY company_id;
```

**פלט צפוי:**

| company_id |
|---|
| A |
| B |

מיפוי: C11, D05. בדיקה מקומית עברה עם חלופה מקומית.

## M09 — Q08 Q13 Q12

אתר חברות שסכום גיוסיהן הידועים גבוה מממוצע סכומי הגיוס לחברה בסקטור שלהן. חברות ללא גיוסים נכללות בממוצע עם אפס. חברה עם גיוסים שסכומיהם כולם חסרים אינה משתתפת בממוצע. הצג שם, סקטור, סכום וממוצע סקטור בעיגול לשתי ספרות.

**1. תוצאה:** חברה

**2. מקורות:** `fdb.New_Company`, `fdb.New_Funding_Round`

**3. הכרעה:** סכום לחברה, ממוצע לסקטור, סינון לאחר חישוב החלון.

**4. SQL:**

```sql
WITH t AS (SELECT c.id,c.name,c.sector,CASE WHEN COUNT(f.id)=0 THEN 0 ELSE SUM(f.amount) END AS total
 FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup GROUP BY c.id,c.name,c.sector),
 x AS (SELECT *,AVG(total) OVER(PARTITION BY sector) AS sector_avg FROM t)
SELECT name,sector,total,ROUND(sector_avg,2) AS sector_avg FROM x WHERE total>sector_avg ORDER BY name;
```

**פלט צפוי:**

| name | sector | total | sector_avg |
|---|---|---|---|
| Alpha | Health | 600 | 433.33 |
| Delta | Cyber | 150 | 66.67 |
| Futura | Food | 40 | 20 |

מיפוי: C09, D02, E01. בדיקה מקומית עברה.

## M10 — Q15 Q16

לכל סבב של Gamma הצג את הפער מסכום הסבב הראשון ואת הפער מסכום הסבב הקודם. אם אין סבב קודם, הפער ממנו חסר. סדר לפי תאריך ומזהה.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** מיקום קבוע בקבוצה לעומת שכן ברצף.

**4. SQL:**

```sql
SELECT id,amount,amount-FIRST_VALUE(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS from_first,
 amount-LAG(amount) OVER(ORDER BY date,id) AS from_previous FROM `fdb.New_Funding_Round` WHERE startup='G' ORDER BY date,id;
```

**פלט צפוי:**

| id | amount | from_first | from_previous |
|---|---|---|---|
| r08 | 300 | 0 | NULL |
| r09 | 100 | -200 | -200 |

מיפוי: E04, E06. בדיקה מקומית עברה.

## M11 — Q17 Q18

לכל סבב של Beta הצג סכום גיוסים מצטבר וממוצע סכומי שני הסבבים האחרונים. סכום חסר אינו אפס; הוא לא משתתף בממוצע.

**1. תוצאה:** סבב

**2. מקורות:** `fdb.New_Funding_Round`

**3. הכרעה:** שתי מסגרות שונות; NULL אינו מוחלף באפס.

**4. SQL:**

```sql
SELECT id,amount,SUM(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative,
 AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS moving_avg FROM `fdb.New_Funding_Round` WHERE startup='B' ORDER BY date,id;
```

**פלט צפוי:**

| id | amount | cumulative | moving_avg |
|---|---|---|---|
| r04 | 300 | 300 | 300 |
| r05 | NULL | 300 | 300 |

מיפוי: E05. בדיקה מקומית עברה.