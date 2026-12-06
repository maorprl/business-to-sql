# עיון בלבד — דוגמאות קודמות, לא מסלול חובה

דוגמאות שנבדקו בגרסה 0.1. אין להציג כשאלות חדשות ללא פער ברור.

## S03

### 01F

אתר חברות שהפרופיל שלהן נוצר ב־2 בינואר 2024 לפי שעון ישראל, ולא לפי יום UTC. הצג שם ומחרוזת זמן המקור.

סינון לפי יום מקומי אחרי המרת זמן.

```sql
SELECT name,created_date FROM `fdb.New_Company`
WHERE DATE(SAFE_CAST(created_date AS TIMESTAMP),'Asia/Jerusalem')=DATE '2024-01-02' ORDER BY name;
```

### 03F

בדוק זמני קליטת פרופילי חברות: הצג את יום יצירת הפרופיל לפי שעון ישראל ואת מספר השעות עד העדכון האחרון, רק כאשר שני הזמנים תקינים.

המרת מחרוזת ל־TIMESTAMP, אזור זמן ומשך.

```sql
SELECT name, DATE(SAFE_CAST(created_date AS TIMESTAMP),'Asia/Jerusalem') AS local_day,
 TIMESTAMP_DIFF(SAFE_CAST(last_modification_date AS TIMESTAMP), SAFE_CAST(created_date AS TIMESTAMP), HOUR) AS hours_to_update
FROM `fdb.New_Company`
WHERE SAFE_CAST(created_date AS TIMESTAMP) IS NOT NULL AND SAFE_CAST(last_modification_date AS TIMESTAMP) IS NOT NULL
ORDER BY name;
```

## S04

### 03D

הכן את נתוני הגיוסים לניתוח שנתי: עבור סבבי 2025 (מחרוזות ISO תקינות במדגם) הצג מזהה, השנה כמספר ותאריך כטיפוס DATE.

טיפוס המקור STRING; המרת טקסט לתאריך ולמספר.

```sql
SELECT id, SAFE_CAST(SUBSTR(date,1,4) AS INT64) AS funding_year,
 SAFE_CAST(date AS DATE) AS funding_date
FROM `fdb.New_Funding_Round` WHERE SAFE_CAST(date AS DATE) >= DATE '2025-01-01'
 AND SAFE_CAST(date AS DATE) < DATE '2026-01-01' ORDER BY id;
```

### 03H

לכל חברה הצג את מזהה החברה, שנת ההקמה כמחרוזת, ואת תאריך היצירה שהומר מטקסט ליום UTC. זמן שאינו תקין יישאר חסר.

המרה מספר→טקסט והמרה בטוחה של טקסט→זמן/תאריך.

```sql
SELECT id,CAST(founded_year AS STRING) AS founded_year_text,
 DATE(SAFE_CAST(created_date AS TIMESTAMP)) AS creation_day_utc FROM `fdb.New_Company` ORDER BY id;
```

## S05

### 04A

סווג את כל החברות לפי מספר עובדים: לא ידוע, 100 ומעלה, 50–99, פחות מ־50. הצג שם וקטגוריה.

תנאים חופפים: להתחיל בסף הגבוה, לטפל בחסר במפורש.

```sql
SELECT name, CASE WHEN employees_exact IS NULL THEN 'Unknown'
 WHEN employees_exact>=100 THEN 'Large' WHEN employees_exact>=50 THEN 'Medium' ELSE 'Small' END AS size
FROM `fdb.New_Company` ORDER BY name;
```

### 04B

בתוכנית מענקים להמחשה, חברה עם 50 עובדים ומעלה זכאית ל־1000 לעובד; חברה קטנה יותר ל־1500 לעובד; אם מספר העובדים חסר, המענק אינו ידוע. הצג שם ומענק לכל חברה.

תנאי משנה ערך, לא מסנן.

```sql
SELECT name, CASE WHEN employees_exact IS NULL THEN NULL
 WHEN employees_exact>=50 THEN employees_exact*1000 ELSE employees_exact*1500 END AS grant_amount
FROM `fdb.New_Company` ORDER BY name;
```

### 05E

פלח את החברות לפי קבוצות גודל: 50 ומעלה, מתחת ל־50, לא ידוע. הצג מספר חברות בכל קבוצה.

קטגוריה מחושבת לפני הקיבוץ.

```sql
SELECT CASE WHEN employees_exact IS NULL THEN 'Unknown' WHEN employees_exact>=50 THEN '50+' ELSE 'Under 50' END AS size,
 COUNT(*) AS companies FROM `fdb.New_Company` GROUP BY size ORDER BY size;
```

## S06

### 05B

לכל סקטור ושנת הקמה הצג מספר חברות ומספר חברות שמספר העובדים שלהן ידוע. מיין לפי סקטור ושנה.

קיבוץ בשני ממדים; ספירת ערך ידוע.

```sql
SELECT sector,founded_year, COUNT(*) AS companies, COUNT(employees_exact) AS known_employees
FROM `fdb.New_Company` GROUP BY sector,founded_year ORDER BY sector,founded_year;
```

### 05F

לכל סקטור הצג את מספר החברות ואת מספר המדינות השונות הידועות שבהן הן רשומות לפי העמודה country.

ספירת ערכים ייחודיים בתוך קבוצה, לא מספר חברות.

```sql
SELECT sector,COUNT(*) AS companies,COUNT(DISTINCT country) AS countries FROM `fdb.New_Company` GROUP BY sector ORDER BY sector;
```

## S07

### 06B

אתר זוגות (חברה, מזהה כתבה) המופיעים יותר מפעם אחת בטבלת הקישור לכתבות. הצג מזהה חברה, מזהה כתבה ומספר מופעים.

קיבוץ לפי המפתח העסקי ולא מזהה רשומת הקישור.

```sql
SELECT origin_entity_id,news_id,COUNT(*) AS occurrences FROM `fdb.New_Company_news`
GROUP BY origin_entity_id,news_id HAVING COUNT(*)>1 ORDER BY origin_entity_id,news_id;
```

## S08

### 08A

הצג את מזהה הסבב, שם החברה וסכום הסבב לכל סבב עם חברה תואמת, שגויס בשנת ההקמה של החברה.

התאמה לפי מזהה ולפי השוואה בין מקורות.

```sql
SELECT f.id,c.name,f.amount FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c
 ON f.startup=c.id AND SUBSTR(f.date,1,4)=CAST(c.founded_year AS STRING) ORDER BY f.id;
```

## S09

### 08C

בבדיקת איכות קישורים, הצג מזהה סבב ומזהה החברה המופנה לכל סבב שאין לו חברה תואמת, והבחן בין מזהה חסר להפניה שבורה.

שומרים את כל הסבבים; לא מניחים שכל FK תקין.

```sql
SELECT f.id,f.startup,CASE WHEN f.startup IS NULL THEN 'Missing key' ELSE 'Orphan' END AS issue
FROM `fdb.New_Funding_Round` f LEFT JOIN `fdb.New_Company` c ON f.startup=c.id
WHERE c.id IS NULL ORDER BY f.id;
```

## S10

### 08D

לכל חברה עם חברה רוכשת מזוהה במאגר הצג את שם הנרכשת ואת שם הרוכשת.

אותה טבלה בשני תפקידים.

```sql
SELECT c.name AS acquired_company,a.name AS acquirer FROM `fdb.New_Company` c
JOIN `fdb.New_Company` a ON c.acquired_by_key=a.id ORDER BY c.name;
```

### 08E

לכל סבב גיוס עם משקיעים מזוהים, הצג שם החברה המגייסת, מזהה הסבב ושם המשקיע. אל תציג אותו משקיע פעמיים באותו סבב.

שרשור דרך טבלת גישור; הגדרת ייחודיות הצירוף.

```sql
SELECT c.name AS startup_name,f.id AS round_id,v.name AS investor_name
FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
JOIN (SELECT DISTINCT origin_entity_id,known_investors FROM `fdb.New_Funding_Round_known_investors`) i ON f.id=i.origin_entity_id
JOIN `fdb.New_Company` v ON v.id=i.known_investors ORDER BY round_id,investor_name;
```

## S11

### 09C

הצג את שמות החברות השייכות לסקטורים שבהם יש לפחות שלוש חברות.

רשימת זכאות מחושבת ברמת הסקטור.

```sql
SELECT name FROM `fdb.New_Company` WHERE sector IN
 (SELECT sector FROM `fdb.New_Company` GROUP BY sector HAVING COUNT(*)>=3) ORDER BY name;
```

### 09D

הצג חברות שמעולם לא גייסו לפי רשימת מזהי החברות בסבבים. כתוב פתרון המבוסס על אי־שייכות לרשימה.

NOT IN חייב להחריג NULL מרשימת ההשוואה.

```sql
SELECT name FROM `fdb.New_Company` WHERE id NOT IN
 (SELECT startup FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL) ORDER BY name;
```

## S12

### 10A

צור רשימת מזהי חברות עם גיוס ב־2024 או ב־2025, ללא כפילויות וללא מזהה חסר. בשלב ראשון כלול גם הפניות שאין להן חברה תואמת.

UNION של שתי אוכלוסיות; לא JOIN.

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
UNION DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

### 10B

הצג מזהי חברות שביצעו סבבי גיוס גם ב־2024 וגם ב־2025. כל מזהה פעם אחת.

חפיפה של קבוצות.

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
INTERSECT DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

### 10C

הצג מזהי חברות שביצעו סבב ב־2025 אך לא ב־2024. החרג מזהים חסרים, כלול הפניות שבורות לצורך הבדיקה.

הפרש אוכלוסיות; כיוון ההפרש חשוב.

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL
EXCEPT DISTINCT
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL ORDER BY startup;
```

### 10E

הכן רשימה אחת של כל מזהי החברות מתוך סבבי 2024 ו־2025, שורה לכל מופע גיוס. אין להסיר חזרות; החרג מזהה חסר.

UNION ALL משמר חזרות.

```sql
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2024%' AND startup IS NOT NULL
UNION ALL
SELECT startup FROM `fdb.New_Funding_Round` WHERE date LIKE '2025%' AND startup IS NOT NULL ORDER BY startup;
```

## S13

### 12A

הצג את שמות החברות שמספר עובדיהן גבוה מממוצע העובדים בכלל החברות, כולל חברות עם 0 עובדים באוכלוסיית הממוצע.

הסף מחושב על כלל האוכלוסייה; אינו אגרגציה מותנית.

```sql
SELECT name,employees_exact FROM `fdb.New_Company` WHERE employees_exact>
 (SELECT AVG(employees_exact) FROM `fdb.New_Company`) ORDER BY name;
```

### 12C

הצג רק חברות שהוקמו מ־2020 ואילך, יחד עם ממוצע העובדים בסקטור שלהן המחושב על כל שנות ההקמה. הצג גם ממוצע כלל החברות.

סינון התצוגה אחרי חישוב ההקשר; לא למחוק חברות ותיקות לפני החלון.

```sql
WITH x AS (SELECT name,founded_year,employees_exact,AVG(employees_exact) OVER (PARTITION BY sector) AS sector_avg,
 AVG(employees_exact) OVER () AS overall_avg FROM `fdb.New_Company`)
SELECT name,ROUND(sector_avg,2) AS sector_avg,ROUND(overall_avg,2) AS overall_avg FROM x WHERE founded_year>=2020 ORDER BY name;
```

## S14

### 14A

הצג שתי חברות עם מספר העובדים הגבוה ביותר. בשוויון בחר לפי מזהה חברה עולה. לאחר מכן הצג את עמוד התוצאות השני (שתי החברות הבאות).

מיון, מכסה, שובר שוויון ודפדוף.

```sql
SELECT name,employees_exact FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL
ORDER BY employees_exact DESC,id LIMIT 2 OFFSET 2;
```

### 14E

הצג את שני הסקטורים שבהם סכום סבבי הגיוס הידועים ב־2025 הוא הגבוה ביותר, מתוך סבבים עם חברה תואמת. הצג סקטור וסכום; בשוויון מיין לפי שם הסקטור.

קיבוץ קודם לבחירת קבוצות מובילות.

```sql
SELECT c.sector,SUM(f.amount) AS total FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
WHERE f.date LIKE '2025%' AND f.amount IS NOT NULL GROUP BY c.sector ORDER BY total DESC,c.sector LIMIT 2;
```

### 14F

הצג ארבע חברות ראשונות ברשימת כל החברות המסודרת לפי מספר עובדים עולה, כאשר ערכים חסרים יופיעו בתחילה; בשוויון מיין לפי שם.

סדר חסרים מפורש; הגבלה לאחר מיון.

```sql
SELECT name,employees_exact FROM `fdb.New_Company` ORDER BY employees_exact ASC NULLS FIRST,name LIMIT 4;
```

## S15

### 16A

לכל סבב של Alpha הצג את סכום הסבב הראשון, האחרון והשני, לצד סכום הסבב הנוכחי.

מסגרת מלאה, לא ברירת מחדל של LAST_VALUE; סדר יציב.

```sql
SELECT id,amount,FIRST_VALUE(amount) OVER w AS first_amount,LAST_VALUE(amount) OVER w AS last_amount,
 NTH_VALUE(amount,2) OVER w AS second_amount FROM `fdb.New_Funding_Round` WHERE startup='A'
WINDOW w AS (ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) ORDER BY date,id;
```

### 15A

לכל סבב של Alpha הצג את סכום הסבב הקודם והבא ואת הפער מהקודם. סדר לפי תאריך ואז מזהה.

LAG/LEAD מחזירים רשומה סמוכה; הסכום הראשון הקודם חסר.

```sql
SELECT f.id,f.amount,LAG(f.amount) OVER(ORDER BY f.date,f.id) AS previous_amount,
 LEAD(f.amount) OVER(ORDER BY f.date,f.id) AS next_amount,
 f.amount-LAG(f.amount) OVER(ORDER BY f.date,f.id) AS change_amount
FROM `fdb.New_Funding_Round` f WHERE f.startup='A' ORDER BY f.date,f.id;
```

## S16

### M05

אתר מזהי משקיעים שהשתתפו בכל סבבי הגיוס של Alpha בשנת 2024 (שלושה סבבים במדגם). הצג כל מזהה משקיע פעם אחת; אם אין סבבים נדרשים, אין זכאים.

קיום מלא; double NOT EXISTS; כפילות גישור אינה עדות לכיסוי נוסף.

```sql
WITH required AS (SELECT id FROM `fdb.New_Funding_Round` WHERE startup='A' AND date LIKE '2024%'),
 investors AS (SELECT DISTINCT known_investors AS investor FROM `fdb.New_Funding_Round_known_investors` WHERE known_investors IS NOT NULL)
SELECT investor FROM investors v WHERE EXISTS (SELECT 1 FROM required)
 AND NOT EXISTS (SELECT 1 FROM required r WHERE NOT EXISTS (SELECT 1 FROM `fdb.New_Funding_Round_known_investors` i WHERE i.origin_entity_id=r.id AND i.known_investors=v.investor)) ORDER BY investor;
```

## W07

### 03C

לכל חברה שמספר עובדיה ידוע וחיובי, חשב בכמה אחוזים יש להגדיל או להקטין את מספר העובדים כדי להגיע ליעד תכנוני של 100 עובדים. הצג שם ושיעור שינוי חתום.

הערך הנוכחי הוא בסיס השינוי, לא היעד.

```sql
SELECT name, ROUND(100.0*(100-employees_exact)/NULLIF(employees_exact,0),1) AS change_pct
FROM `fdb.New_Company` WHERE employees_exact>0 ORDER BY name;
```

