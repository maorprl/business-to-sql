# פתרונות ייחוס וביקורת רצף — חטיבה ב׳ v0.6 (Q50–Q100)

גרסת מקור: blob 90776937832b9e4c69d29233d865ba82edd00bd2. כל 51 השאלות בחטיבה ב׳ נכללות. חטיבה א׳ משמשת ידע מוקדם לפי נוסחי השאלות שלה, לא לפי אימות פתרונותיה. אין שינוי בנוסח השאלות בשלב זה. פתרונות GoogleSQL כתובים במלואם עבור שכבת המקורות המוגדרת להלן; לא הורצו ב-BigQuery ולא בוצעה בדיקת נתונים חיה. הביקורת היא סטטית ופדגוגית, לא אישור תקינות סופי.

## שכבת מקורות והנחות

שמות השדות הפיזיים נבדקו מול schema_columns.csv ב-maorprl/fdb. C ו-F הן שכבות קלט משותפות בלבד; אין להחשיב אותן כשלבי פתרון של השאלות. הנחת פורמט ISO לתאריך דורשת אימות, כמו ייחודיות מזהים, שלמות נתונים וערכי חסר. מזהה תקין בפתרון = לא חסר ולא ריק; אם נדרשת התאמה לישות קיימת, יש לאמת זאת. סכומים בדולר לפי הנחת השאלות. שדה סקטור חסר נכלל כקבוצה כאשר השאלה אינה דורשת סקטור ידוע; יש לאשר מדיניות זו עם בעל הנתונים. Q79–81, Q99 מניחים שרק גיוסים המשויכים לחברה מזוהה מאפשרים קביעת רצף. ב-Q100 שינוי חיובי מציין שיפור.

```sql
CREATE TEMP TABLE C AS
SELECT id,name,sector,employees_exact,founded_year FROM `fdb.New_Company`;

CREATE TEMP TABLE F AS
SELECT id,startup,amount,SAFE.PARSE_DATE('%Y-%m-%d',date) AS d
FROM `fdb.New_Funding_Round`;

-- Q59 בלבד: קשר בין news_id לבין News.id הוא הנחת עבודה שדורשת בדיקת התאמות.
CREATE TEMP TABLE N AS
SELECT DISTINCT b.company_id,b.news_id,SAFE.PARSE_DATE('%Y-%m-%d',n.news_date) AS d
FROM `fdb.CompanyNews` b JOIN `fdb.News` n ON b.news_id=n.id;
```

Q67 משתמש ב-sample_companies(id,sector,employees_exact,founded_year); Q75 משתמש ב-sample_versions(company_id,sector,employees_exact,version_time,version_id). אלה מקורות מדגם מוגדרים לשאלות ולא טבלאות FDB; יש להכין מדגם לפני הרצה. כל שאילתה עצמאית לאחר הקמת מקורותיה. הפלט מציג את העמודות הדרושות; ניתן להרחיב פרטי מקור אם הוגדרו.

## ביקורת התקדמות

| שאלה | חידוש או שילוב בפועל | ידע מוקדם | ממצא |
|---|---|---|---|
| Q50 | שילוב שני תנאי HAVING | Q22,Q24,Q28 | תקין; שני מדדים מוכרים |
| Q51 | SUM מותנה ושימוש בתוצר ב-HAVING | Q14–15,Q25,Q29,Q50 | תקין; חיבור של יכולות קיימות; SUM מותנה חדש |
| Q52 | תקופות חלקיות, תלות בין מדדים, שימור סקטורים ללא פעילות | Q25,Q31,Q46,Q51; עיבוד ביניים Q48 | לפשט; שימור כלל הסקטורים אינו מוקד; CTE אינו הכרח אם חוזרים על ביטויים אך טבעי |
| Q53 | Scalar subquery | Q23,Q04 | תקין; חידוש מבודד |
| Q54 | אוכלוסיית השוואה שונה | Q53,Q51 | תקין |
| Q55 | IN עם רשימה מחושבת | Q28,Q06,Q53 | תקין |
| Q56 | אגרגציה על אגרגציה | Q23,Q50,Q48 | תקין; מבודד תלות בין גרעינים |
| Q57 | שימוש חוזר בתוצר וסקלר | Q53,Q56 | תקין |
| Q58 | שני משקלים, שתי רמות, יחס סכומים | Q25,Q46,Q56 | לשקול העברה אחרי Q59 או פישוט עמודות; עומס עסקי חדש של משקל שווה |
| Q59 | אגרגציות נפרדות ושילוב תוצרים | Q45,Q46,Q56 | תקין רעיונית; קשר כתבות טעון אימות |
| Q60 | Scalar מתואם | Q38,Q53 | תקין; ניגוד לסקלר קבוע |
| Q61 | קיצון מתואם ושימור שווים | Q60,Q23 | תקין |
| Q62 | דגל EXISTS וארבע אגרגציות מותנות | Q25,Q38–40,Q56 | קפיצה בינונית; הדגל כביטוי חדש; AVG מותנה חדש; ניתן להפריד את ההשוואה בלי להוסיף שאלות |
| Q63 | תנאי תקופה תלוי בחברה | Q25,Q38,Q62 | תקין אם Q62 נשמרת לפניה |
| Q64 | חלון כלל האוכלוסייה | Q23,Q53 | תקין; חידוש מבודד |
| Q65 | PARTITION BY | Q50,Q64 | תקין |
| Q66 | חלון לפני LIMIT ושיעור | Q19,Q25,Q64–65 | תקין |
| Q67 | חלון מותנה | Q62,Q65 | תקין; מעבדה |
| Q68 | חלון על אגרגציה | Q56,Q65–66 | תקין |
| Q69 | דירוג RANK | Q19,Q64 | תקין |
| Q70 | ROW_NUMBER, QUALIFY, דירוג קבוצתי | Q65,Q69,Q19 | קפיצה בינונית; רצוי להציג ROW_NUMBER ו-QUALIFY כהכרעה אחת עם פלט דירוג לבקרה |
| Q71 | RANK לעומת ROW_NUMBER | Q69–70 | תקין |
| Q72 | DENSE_RANK | Q71 | תקין |
| Q73 | דירוג קבוצות מסוכמות | Q68,Q69 | תקין |
| Q74 | בחירה לפני חיבור שומר | Q31,Q45,Q56,Q70 | תקין |
| Q75 | בחירה לפני אגרגציה | Q70,Q74,Q23 | תקין |
| Q76 | שני חלונות וסינון לפי יחס | Q65–66,Q70 | תקין |
| Q77 | שתי אוכלוסיות דירוג באותו בלוק | Q69,Q71,Q76 | תקין |
| Q78 | LAG | Q65,Q70 | תקין |
| Q79 | LEAD ו-DATE_DIFF | Q78,Q16 | DATE_DIFF אינו מתורגל במפורש ב-Q16; חידוש קטן לצד LEAD |
| Q80 | LAG ודירוג לסינון | Q70,Q78–79 | תקין |
| Q81 | שלוש פונקציות ניווט ומסגרת מלאה | Q78–80; מסגרת מלאה טרם נלמדה | קפיצה מקומית; מעבדה מחייבת, ללמד מסגרת מלאה במפורש לפני ההשוואה |
| Q82 | שלוש הגדרות התפלגות חדשות | Q69–72 | מעבדת הבחנה: עומס הגדרות, להציג כל מדד בנפרד ואז להשוות; לא מבחן עיוור |
| Q83 | אחוזון רציף ו-DISTINCT לאחר חלון | Q02,Q65,Q82 | תקין; להבחין בין רמת תוצאה למדד חלון |
| Q84 | אחוזון בדיד מול רציף | Q83 | תקין כמעבדה |
| Q85 | סינון לפי חציון חלון | Q76,Q83 | תקין |
| Q86 | אחוזונים על מדד ישות, שימור אפס מול חסר | Q47,Q56,Q83–84 | מורכב אך כל רכיב תורגל; להשאיר כתרגיל שילוב |
| Q87 | יצירת ציר תקופות ושימור חודשים | Q27,Q37,Q45,Q56; GENERATE_DATE_ARRAY ו-DATE_TRUNC חדשים | קפיצה מקומית; אפשר לפתור מול טבלת לוח שנה נתונה ולהפריד יצירת ציר כהדגמה |
| Q88 | מכפלת ציר וקבוצות, מפתח מורכב | Q34,Q48–49,Q87; CROSS JOIN בלתי מותנה טרם תורגל במפורש | קפיצה; לדחות לאחר Q90 או להדגים מכפלה קטנה |
| Q89 | חלון מצטבר על תקופות פעילות | Q68,Q81,Q87 | תקין; עדיף לפני Q87–88 כדי לבודד צבירה |
| Q90 | צבירה על ציר מלא וסדר פלט הפוך | Q87,Q89 | תקין |
| Q91 | LAG מול התאמה קלנדרית | Q78,Q87,Q49 | תקין כמעבדה |
| Q92 | ציר דו-שנתי, השוואת פיגור 12, סינון מאוחר | Q52,Q88,Q90–91 | קפיצה בשילוב מספר שלבים; אפשר למקם אחרי Q95–96, או להסיר ממד סקטור עד שליטה בציר |
| Q93 | מסגרת נעה לפי רשומות | Q78,Q89 | תקין |
| Q94 | RANGE על אינדקס חודשי מול ROWS | Q93,Q91 | תקין כמעבדה מודרכת; אינדקס חודש חידוש טכני |
| Q95 | היסטוריה מחוץ לפלט, שני חלונות | Q90–93,Q52 | תקין לאחר Q93; מחייב הבנת סינון מאוחר |
| Q96 | יחס סכומים בחלון במקום ממוצע ממוצעים | Q58,Q93,Q95 | תקין |
| Q97 | מסגרת היסטורית שאינה כוללת נוכחי | Q93,Q95,Q60 | תקין |
| Q98 | צבירה, סף, בחירה לאחר הסינון | Q65,Q70,Q89,Q97 | תקין כתרגיל שילוב |
| Q99 | בניית זוגות עוקבים ודירוג פערים | Q70,Q78–80 | תקין |
| Q100 | דירוג נפרד ואז שינוי מבנה לשתי עמודות | Q51,Q73,Q92 | תקין; שינוי דירוג חיובי = שיפור, החלטת תצוגה מפורשת |

## Q50 — סינון קבוצות לפי מספר מדדים

```sql
SELECT startup,COUNT(*) AS rounds,SUM(amount) AS total
FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL
GROUP BY startup HAVING COUNT(*)>=3 AND SUM(amount)>=10000000;
```


## Q51 — אגרגציה מותנית וסינון קבוצות לפי מדד מותנה

```sql
SELECT c.sector,SUM(IF(EXTRACT(YEAR FROM f.d)=2024,f.amount,0)) AS total_2024,
 SUM(IF(EXTRACT(YEAR FROM f.d)=2025,f.amount,0)) AS total_2025
FROM F f JOIN C c ON c.id=f.startup WHERE EXTRACT(YEAR FROM f.d) IN (2024,2025)
GROUP BY c.sector HAVING total_2025>total_2024;
```


## Q52 — השוואת תקופות חלקיות מקבילות

```sql
WITH totals AS (
 SELECT c.sector,SUM(IF(f.d>=DATE '2024-01-01' AND f.d<DATE '2024-10-01',f.amount,0)) AS total_2024,
 SUM(IF(f.d>=DATE '2025-01-01' AND f.d<DATE '2025-10-01',f.amount,0)) AS total_2025
 FROM C c LEFT JOIN F f ON c.id=f.startup AND ((f.d>=DATE '2024-01-01' AND f.d<DATE '2024-10-01') OR (f.d>=DATE '2025-01-01' AND f.d<DATE '2025-10-01'))
 WHERE c.sector IS NOT NULL GROUP BY c.sector
)
SELECT *,100*SAFE_DIVIDE(total_2025-total_2024,total_2024) AS pct_change FROM totals;
```


## Q53 — סינון רשומות לפי מדד כלל האוכלוסייה

```sql
SELECT id,name,employees_exact FROM C WHERE employees_exact>(SELECT AVG(employees_exact) FROM C);
```


## Q54 — סינון רשומות לפי מדד מאוכלוסייה אחרת

```sql
SELECT id,startup,d,amount FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount>(SELECT AVG(amount) FROM F WHERE EXTRACT(YEAR FROM d)=2024);
```


## Q55 — סינון רשומות לפי מדד קבוצתי

```sql
SELECT c.* FROM C c WHERE c.sector IN (SELECT sector FROM C WHERE sector IS NOT NULL GROUP BY sector HAVING COUNT(*)>100);
```


## Q56 — אגרגציה על תוצאות אגרגציה

```sql
WITH totals AS (SELECT startup,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL GROUP BY startup)
SELECT AVG(total) AS mean_company_total FROM totals;
```


## Q57 — סינון מדדי ישות לפי ממוצע מדדי האוכלוסייה

```sql
WITH totals AS (SELECT startup,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL GROUP BY startup)
SELECT t.*,(SELECT AVG(total) FROM totals) AS mean_total FROM totals t WHERE t.total>(SELECT AVG(total) FROM totals);
```


## Q58 — השוואת ממוצעים ברמות פירוט שונות

```sql
WITH by_company AS (SELECT c.sector,c.id,SUM(f.amount) AS total,COUNT(*) AS rounds,AVG(f.amount) AS company_mean FROM F f JOIN C c ON c.id=f.startup WHERE f.amount IS NOT NULL AND c.sector IS NOT NULL GROUP BY c.sector,c.id)
SELECT sector,SAFE_DIVIDE(SUM(total),SUM(rounds)) AS round_mean,AVG(company_mean) AS equal_company_mean,SUM(rounds) AS rounds,COUNT(*) AS companies FROM by_company GROUP BY sector;
```


## Q59 — שילוב מדדים שחושבו בנפרד

```sql
WITH funded AS (SELECT startup,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND NULLIF(TRIM(startup),'') IS NOT NULL GROUP BY startup),
 news_counts AS (SELECT company_id,COUNT(DISTINCT news_id) AS articles FROM N WHERE EXTRACT(YEAR FROM d)=2025 GROUP BY company_id)
SELECT f.startup,f.total,COALESCE(n.articles,0) AS articles FROM funded f LEFT JOIN news_counts n ON f.startup=n.company_id;
```


## Q60 — השוואה למדד קבוצתי התלוי ברשומה

```sql
SELECT c.id,c.name,c.employees_exact FROM C c WHERE c.sector IS NOT NULL AND c.employees_exact>(SELECT AVG(x.employees_exact) FROM C x WHERE x.sector=c.sector);
```


## Q61 — בחירת כל הרשומות בעלות ערך קיצון

```sql
SELECT f.* FROM F f WHERE f.amount IS NOT NULL AND NULLIF(TRIM(f.startup),'') IS NOT NULL AND f.amount=(SELECT MAX(x.amount) FROM F x WHERE x.startup=f.startup);
```


## Q62 — השוואת מדדים בין אוכלוסיות המוגדרות לפי קיום קשר

```sql
WITH flags AS (SELECT c.*,EXISTS(SELECT 1 FROM F f WHERE f.startup=c.id AND EXTRACT(YEAR FROM f.d)=2025) AS funded FROM C c WHERE c.sector IS NOT NULL)
SELECT sector,COUNTIF(funded) AS funded_count,COUNTIF(NOT funded) AS other_count,AVG(IF(funded,employees_exact,NULL)) AS funded_mean,AVG(IF(NOT funded,employees_exact,NULL)) AS other_mean FROM flags GROUP BY sector;
```


## Q63 — שיעור עמידה בתנאי זמן לפי שנתון

```sql
WITH flags AS (SELECT c.id,c.founded_year,EXISTS(SELECT 1 FROM F f WHERE f.startup=c.id AND EXTRACT(YEAR FROM f.d) BETWEEN c.founded_year AND c.founded_year+1) AS funded FROM C c WHERE c.founded_year BETWEEN 2018 AND 2024)
SELECT founded_year,COUNT(*) AS companies,100*SAFE_DIVIDE(COUNTIF(funded),COUNT(*)) AS pct FROM flags GROUP BY founded_year;
```


## Q64 — הצגת מדד כלל האוכלוסייה לצד רשומות

```sql
SELECT id,amount,AVG(amount) OVER() AS annual_mean FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL;
```


## Q65 — הצגת מדד קבוצתי לצד רשומות

```sql
SELECT id,amount,SUM(amount) OVER(PARTITION BY startup) AS company_total FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL;
```


## Q66 — הצגת מדדי אגרגציה לצד רשומות

```sql
SELECT id,amount,100*SAFE_DIVIDE(amount,SUM(amount) OVER()) AS pct FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL ORDER BY amount DESC,id LIMIT 10;
```


## Q67 — הצגת מדד מותנה לצד כלל הרשומות

```sql
SELECT id,sector,employees_exact,AVG(IF(founded_year<2020,employees_exact,NULL)) OVER(PARTITION BY sector) AS early_mean FROM sample_companies;
```


## Q68 — חישוב חלקה של קבוצה מתוך הכלל

```sql
WITH totals AS (SELECT c.sector,SUM(f.amount) AS total FROM F f JOIN C c ON c.id=f.startup WHERE EXTRACT(YEAR FROM f.d)=2025 AND f.amount IS NOT NULL AND c.sector IS NOT NULL GROUP BY c.sector)
SELECT sector,total,100*SAFE_DIVIDE(total,SUM(total) OVER()) AS pct FROM totals;
```


## Q69 — דירוג רשומות בכלל האוכלוסייה

```sql
SELECT name,employees_exact,RANK() OVER(ORDER BY employees_exact DESC) AS place FROM C WHERE employees_exact IS NOT NULL;
```


## Q70 — בחירת מספר קבוע של רשומות מובילות בכל קבוצה

```sql
SELECT id,name,sector,employees_exact FROM C WHERE employees_exact IS NOT NULL QUALIFY ROW_NUMBER() OVER(PARTITION BY sector ORDER BY employees_exact DESC,id)<=3;
```


## Q71 — בחירה לפי דירוג עם שוויון ודילוגים

```sql
SELECT id,name,sector,employees_exact,RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS place FROM C WHERE employees_exact IS NOT NULL QUALIFY place<=3;
```


## Q72 — בחירה לפי דירוג ערכים ללא דילוגים

```sql
SELECT id,name,sector,employees_exact,DENSE_RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS place FROM C WHERE employees_exact IS NOT NULL QUALIFY place<=3;
```


## Q73 — דירוג קבוצות לפי מדד אגרגציה

```sql
WITH totals AS (SELECT c.sector,SUM(f.amount) AS total FROM F f JOIN C c ON c.id=f.startup WHERE EXTRACT(YEAR FROM f.d)=2025 AND f.amount IS NOT NULL AND c.sector IS NOT NULL GROUP BY c.sector)
SELECT *,RANK() OVER(ORDER BY total DESC) AS place FROM totals;
```


## Q74 — בחירת רשומה מובילה תוך שימור קבוצות ללא התאמה

```sql
WITH latest AS (SELECT * FROM F WHERE d IS NOT NULL QUALIFY ROW_NUMBER() OVER(PARTITION BY startup ORDER BY d DESC,id DESC)=1)
SELECT c.id,c.name,l.id AS round_id,l.d,l.amount FROM C c LEFT JOIN latest l ON c.id=l.startup;
```


## Q75 — אגרגציה לאחר בחירת גרסה עדכנית

```sql
WITH latest AS (SELECT * FROM sample_versions QUALIFY ROW_NUMBER() OVER(PARTITION BY company_id ORDER BY version_time DESC,version_id DESC)=1)
SELECT sector,COUNT(*) AS companies,SUM(employees_exact) AS employees FROM latest GROUP BY sector;
```


## Q76 — סינון לפי חלקה של רשומה במדד קבוצתי

```sql
SELECT id,startup,amount,SAFE_DIVIDE(amount,SUM(amount) OVER(PARTITION BY startup)) AS share FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND NULLIF(TRIM(startup),'') IS NOT NULL QUALIFY COUNT(*) OVER(PARTITION BY startup)>=2 AND share>=0.5;
```


## Q77 — סינון לפי דירוג קבוצתי והצגת דירוג כללי

```sql
SELECT id,name,sector,employees_exact,RANK() OVER(ORDER BY employees_exact DESC) AS global_rank,RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS sector_rank FROM C WHERE sector IS NOT NULL AND employees_exact IS NOT NULL QUALIFY sector_rank<=5;
```


## Q78 — הצגת ערך מרשומה קודמת

```sql
SELECT id,startup,d,LAG(d) OVER(PARTITION BY startup ORDER BY d,id) AS previous_date FROM F WHERE d IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL;
```


## Q79 — הצגת ערכים מרשומות עוקבות

```sql
SELECT id,startup,d,LEAD(d) OVER w AS next_date,DATE_DIFF(LEAD(d) OVER w,d,DAY) AS days_to_next FROM F WHERE d IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL WINDOW w AS (PARTITION BY startup ORDER BY d,id);
```


## Q80 — בחירת רשומה לפי מיקום בסדר

```sql
SELECT id,startup,d,amount,DATE_DIFF(d,LAG(d) OVER w,DAY) AS days_since_first FROM F WHERE d IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL QUALIFY ROW_NUMBER() OVER w=2 WINDOW w AS (PARTITION BY startup ORDER BY d,id);
```


## Q81 — הצגת ערכים ממיקומים קבועים בקבוצה

```sql
SELECT id,startup,d,amount,FIRST_VALUE(amount) OVER w AS first_amount,NTH_VALUE(amount,2) OVER w AS second_amount,LAST_VALUE(amount) OVER w AS last_amount,amount-FIRST_VALUE(amount) OVER w AS difference FROM F WHERE d IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL WINDOW w AS (PARTITION BY startup ORDER BY d,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING);
```


## Q82 — דירוג יחסי וחלוקת אוכלוסייה לקבוצות גודל

```sql
SELECT id,sector,employees_exact,NTILE(10) OVER(PARTITION BY sector ORDER BY employees_exact,id) AS decile,PERCENT_RANK() OVER(PARTITION BY sector ORDER BY employees_exact) AS relative_rank,CUME_DIST() OVER(PARTITION BY sector ORDER BY employees_exact) AS cumulative_share FROM C WHERE employees_exact IS NOT NULL;
```


## Q83 — חישוב חציון לכל קבוצה

```sql
SELECT DISTINCT sector,PERCENTILE_CONT(employees_exact,0.5) OVER(PARTITION BY sector) AS median FROM C WHERE sector IS NOT NULL AND employees_exact IS NOT NULL;
```


## Q84 — חישוב חציון ואחוזונים לפי קבוצה

```sql
SELECT DISTINCT sector,PERCENTILE_CONT(employees_exact,0.5) OVER(PARTITION BY sector) AS median,PERCENTILE_CONT(employees_exact,0.9) OVER(PARTITION BY sector) AS p90_cont,PERCENTILE_DISC(employees_exact,0.9) OVER(PARTITION BY sector) AS p90_disc FROM C WHERE sector IS NOT NULL AND employees_exact IS NOT NULL;
```


## Q85 — סינון רשומות לפי אחוזון קבוצתי

```sql
SELECT id,name,sector,employees_exact FROM C WHERE sector IS NOT NULL AND employees_exact IS NOT NULL QUALIFY employees_exact>PERCENTILE_CONT(employees_exact,0.5) OVER(PARTITION BY sector);
```


## Q86 — חישוב אחוזונים של מדדי ישות

```sql
WITH totals AS (SELECT c.sector,c.id,CASE WHEN COUNTIF(f.id IS NOT NULL AND f.amount IS NULL)>0 THEN NULL ELSE COALESCE(SUM(f.amount),0) END AS total FROM C c LEFT JOIN F f ON c.id=f.startup AND EXTRACT(YEAR FROM f.d)=2025 WHERE c.sector IS NOT NULL GROUP BY c.sector,c.id)
SELECT DISTINCT sector,COUNT(total) OVER(PARTITION BY sector) AS companies,PERCENTILE_CONT(total,0.5) OVER(PARTITION BY sector) AS median,PERCENTILE_CONT(total,0.9) OVER(PARTITION BY sector) AS p90 FROM totals;
```


## Q87 — השלמת תקופות ללא פעילות

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2025-01-01',DATE '2025-12-01',INTERVAL 1 MONTH)) m), totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 GROUP BY m)
SELECT m.m,COALESCE(t.total,0) AS total FROM months m LEFT JOIN totals t ON m.m=t.m ORDER BY m.m;
```


## Q88 — הצגת כל צירופי הקבוצות והתקופות

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2025-01-01',DATE '2025-03-01',INTERVAL 1 MONTH)) m), sectors AS (SELECT DISTINCT sector FROM C WHERE sector IS NOT NULL), totals AS (SELECT c.sector,DATE_TRUNC(f.d,MONTH) AS m,SUM(f.amount) AS total FROM F f JOIN C c ON c.id=f.startup WHERE f.d>=DATE '2025-01-01' AND f.d<DATE '2025-04-01' GROUP BY c.sector,m)
SELECT s.sector,m.m,COALESCE(t.total,0) AS total FROM sectors s CROSS JOIN months m LEFT JOIN totals t ON t.sector=s.sector AND t.m=m.m;
```


## Q89 — חישוב סכום מצטבר

```sql
WITH totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 AND amount IS NOT NULL GROUP BY m)
SELECT *,SUM(total) OVER(ORDER BY m ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative FROM totals ORDER BY m;
```


## Q90 — אגרגציה מצטברת לאורך זמן

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2025-01-01',DATE '2025-12-01',INTERVAL 1 MONTH)) m), totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE EXTRACT(YEAR FROM d)=2025 GROUP BY m), filled AS (SELECT m.m,COALESCE(t.total,0) AS total FROM months m LEFT JOIN totals t ON m.m=t.m)
SELECT *,SUM(total) OVER(ORDER BY m ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative FROM filled ORDER BY m DESC;
```


## Q91 — השוואה לתקופה קודמת קלנדרית ונצפית

```sql
WITH totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE d IS NOT NULL AND amount IS NOT NULL GROUP BY m)
SELECT a.m,a.total,LAG(a.total) OVER(ORDER BY a.m) AS previous_active,b.total AS previous_calendar FROM totals a LEFT JOIN totals b ON b.m=DATE_SUB(a.m,INTERVAL 1 MONTH) ORDER BY a.m;
```


## Q92 — השוואת תקופות מקבילות בין שנים

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2024-01-01',DATE '2025-12-01',INTERVAL 1 MONTH)) m), sectors AS (SELECT DISTINCT sector FROM C WHERE sector IS NOT NULL), totals AS (SELECT c.sector,DATE_TRUNC(f.d,MONTH) AS m,SUM(f.amount) AS total FROM F f JOIN C c ON c.id=f.startup WHERE EXTRACT(YEAR FROM f.d) IN (2024,2025) GROUP BY c.sector,m), filled AS (SELECT s.sector,m.m,COALESCE(t.total,0) AS total FROM sectors s CROSS JOIN months m LEFT JOIN totals t ON t.sector=s.sector AND t.m=m.m), compared AS (SELECT *,LAG(total,12) OVER(PARTITION BY sector ORDER BY m) AS prior FROM filled)
SELECT sector,m,total,prior,total-prior AS delta,100*SAFE_DIVIDE(total-prior,prior) AS pct FROM compared WHERE EXTRACT(YEAR FROM m)=2025;
```


## Q93 — חישוב ממוצע נע לפי מספר רשומות

```sql
SELECT id,startup,d,amount,AVG(amount) OVER(PARTITION BY startup ORDER BY d,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS moving_avg FROM F WHERE d IS NOT NULL AND amount IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL ORDER BY d,id;
```


## Q94 — אגרגציה נעה לפי מספר רשומות ולפי טווח זמן

```sql
SELECT id,d,amount,SUM(amount) OVER(ORDER BY d,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS last_two_rounds,SUM(amount) OVER(ORDER BY EXTRACT(YEAR FROM d)*12+EXTRACT(MONTH FROM d) RANGE BETWEEN 1 PRECEDING AND CURRENT ROW) AS current_previous_month FROM F WHERE d IS NOT NULL AND amount IS NOT NULL ORDER BY d,id;
```


## Q95 — מדדי שינוי וממוצע נע בתקופות ללא פעילות

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2024-11-01',DATE '2025-12-01',INTERVAL 1 MONTH)) m), totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE d>=DATE '2024-11-01' AND d<DATE '2026-01-01' GROUP BY m), filled AS (SELECT m.m,COALESCE(t.total,0) AS total FROM months m LEFT JOIN totals t ON m.m=t.m), metrics AS (SELECT *,LAG(total) OVER(ORDER BY m) AS prior,AVG(total) OVER(ORDER BY m ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS moving_avg FROM filled)
SELECT m,total,100*SAFE_DIVIDE(total-prior,prior) AS pct,moving_avg FROM metrics WHERE EXTRACT(YEAR FROM m)=2025 ORDER BY m;
```


## Q96 — חישוב ממוצע משוקלל בחלון זמן

```sql
WITH months AS (SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2025-01-01',DATE '2025-12-01',INTERVAL 1 MONTH)) m), totals AS (SELECT DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total,COUNT(amount) AS rounds FROM F WHERE EXTRACT(YEAR FROM d)=2025 GROUP BY m), filled AS (SELECT m.m,COALESCE(t.total,0) AS total,COALESCE(t.rounds,0) AS rounds FROM months m LEFT JOIN totals t ON m.m=t.m), metrics AS (SELECT m,SUM(total) OVER w AS window_total,SUM(rounds) OVER w AS window_rounds FROM filled WINDOW w AS (ORDER BY m ROWS BETWEEN 2 PRECEDING AND CURRENT ROW))
SELECT *,SAFE_DIVIDE(window_total,window_rounds) AS mean_round FROM metrics ORDER BY m;
```


## Q97 — השוואה למדד התלוי ברשומה

```sql
WITH history AS (SELECT id,startup,d,amount,AVG(amount) OVER(PARTITION BY startup ORDER BY d,id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prior_mean FROM F WHERE d IS NOT NULL AND amount IS NOT NULL AND NULLIF(TRIM(id),'') IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL)
SELECT * FROM history WHERE EXTRACT(YEAR FROM d)=2025 AND amount>prior_mean;
```


## Q98 — איתור נקודת חציית סף מצטבר

```sql
WITH monthly AS (SELECT EXTRACT(YEAR FROM d) AS yr,DATE_TRUNC(d,MONTH) AS m,SUM(amount) AS total FROM F WHERE d IS NOT NULL GROUP BY yr,m), metrics AS (SELECT *,SUM(total) OVER(PARTITION BY yr ORDER BY m ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative,SUM(total) OVER(PARTITION BY yr) AS annual FROM monthly)
SELECT yr,m,cumulative,annual FROM metrics WHERE annual>0 AND cumulative>=annual*0.5 QUALIFY ROW_NUMBER() OVER(PARTITION BY yr ORDER BY m)=1;
```


## Q99 — בחירת המרווח המרבי בין אירועים עוקבים

```sql
WITH pairs AS (SELECT startup,id,d,LAG(id) OVER w AS prev_id,LAG(d) OVER w AS prev_date FROM F WHERE d IS NOT NULL AND NULLIF(TRIM(startup),'') IS NOT NULL WINDOW w AS (PARTITION BY startup ORDER BY d,id)), gaps AS (SELECT *,DATE_DIFF(d,prev_date,DAY) AS gap_days FROM pairs WHERE prev_date IS NOT NULL)
SELECT * FROM gaps QUALIFY ROW_NUMBER() OVER(PARTITION BY startup ORDER BY gap_days DESC,d,id)=1;
```


## Q100 — השוואת דירוגים בין תקופות

```sql
WITH totals AS (SELECT c.sector,EXTRACT(YEAR FROM f.d) AS yr,SUM(f.amount) AS total FROM F f JOIN C c ON c.id=f.startup WHERE c.sector IS NOT NULL AND f.amount IS NOT NULL AND EXTRACT(YEAR FROM f.d) IN (2024,2025) GROUP BY c.sector,yr), ranks AS (SELECT *,RANK() OVER(PARTITION BY yr ORDER BY total DESC) AS place FROM totals), wide AS (SELECT sector,MAX(IF(yr=2024,place,NULL)) AS rank_2024,MAX(IF(yr=2025,place,NULL)) AS rank_2025 FROM ranks GROUP BY sector)
SELECT *,rank_2024-rank_2025 AS rank_improvement FROM wide;
```

## החלטות מוצעות לפני תיקון המאגר

1. Q52: להסיר שימור סקטורים שלא גייסו כלל בשתי התקופות; להציג רק סקטורים ידועים פעילים לפחות באחת. לשמור אחוז שינוי ותקופות חלקיות, או להשתמש בשנים מלאות אם מבקשים לבודד את התלות החישובית; אין חובה להוסיף שאלת גישור.
2. Q58: להדגיש שיחידת התצפית בשני הממוצעים שונה. עדיף לשמור כשאלת שילוב אחרי Q59, שהיא המשך ישיר של Q56–57 מבחינת CTE.
3. Q62: לשמור את שתי אוכלוסיות ההשוואה ואת מדיניות NULL; להכיר תחילה שימוש ב-EXISTS כדגל ולא רק כתנאי סינון. Q63 תלויה בכך.
4. Q70: להציג בחירה באמצעות ROW_NUMBER ו-QUALIFY לאחר הבנת דירוג קבוצתי. Q71–72 נשארות מעבדות השוואה.
5. Q81–82: מעבדות ולא שאלות מבחן; להציג את ההבדלים בין הפונקציות בנפרד בתוך אותה מעבדה. לא לפצל אוטומטית לשאלות חדשות.
6. Q87–92: סדר עדיף מבחינת בידוד יכולות הוא Q89 → Q87 → Q90 → Q88 → Q91; Q92 לאחר Q95–96 כתרגיל שילוב. Q89 משתמש ב-DATE_TRUNC לראשונה במסלול זה; אפשר להציג את הפונקציה כהמשך ישיר ל-Q27. Q87 דורשת יצירת ציר, Q88 מוסיפה מכפלה; Q90 צריכה להסתמך על ציר חד-ממדי לפני המעבר לרב-ממדי. Q92 במיקומה הנוכחי כבר דורשת ציר דו-שנתי, שתי רמות מפתח, חלון וסינון מאוחר.
7. Q79: DATE_DIFF חידוש נקודתי לצד LEAD; אין הכרח להסירו.

אין הוכחה שהרצף אופטימלי: נדרשת בדיקת מקרי קצה והרצת SQL לאחר אימות שכבת המקור. אין להסיק ש-Q58, Q62, Q70, Q81–82 שגויות; ההערות עוסקות בעומס לימודי, לא בהכרח בתקינות. לפני שינוי מספור יש לשמר מיפוי כיסוי 141 היחידות ולעדכן את מסמך המורה.