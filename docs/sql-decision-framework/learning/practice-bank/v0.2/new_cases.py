# UTF-8. Independently specified expected results on fixture.sql.
C=[]
def add(id,q,groups,task,grain,why,sql,expected,local=None):
    C.append(dict(id=id,q=q,groups=groups.split(),question=task,grain=grain,decision=why,sql=sql.strip(),expected=expected,local=local))
add('P01','Q01','A01 A02 A03 A04 A08', 'צוות פיתוח עסקי מכין רשימת סטארטאפים לפנייה: בסקטורים Health ו־Cyber, חברות שהוקמו מ־2018 עד 2024, שטרם תועדה להן שנת רכישה. סדר העדיפויות לכניסה לרשימה: לפחות 50 עובדים, או מספר עובדים חסר אך סכום גיוס ידוע של לפחות 100. נדרש שם, סקטור, שנת הקמה, עובדים וסכום גיוס; מיין לפי סקטור ושנת הקמה מהחדשה לישנה. היעדר שנת רכישה אינו הוכחה לעצמאות — הוא קריטריון ראשוני בלבד.', 'חברה','תנאי בסיס לכל האוכלוסייה, שתי חלופות זכאות; חסר אינו אפס. במדגם Beta ו־Gamma עומדות בתנאי. Epsilon חסרה בשני המדדים ולכן אינה זכאית.', '''SELECT name,sector,founded_year,employees_exact,raised
FROM `fdb.New_Company`
WHERE type='Startup' AND sector IN ('Health','Cyber')
  AND founded_year BETWEEN 2018 AND 2024 AND acquired_year IS NULL
  AND (employees_exact>=50 OR (employees_exact IS NULL AND raised>=100))
ORDER BY sector,founded_year DESC,name;''',[('Gamma','Health',2021,100,300),('Beta','Health',2020,50,200)])
add('P02','Q02','A06 A03 A14', 'מנהל הדוחות צריך להגדיר אילו חברות ואילו חודשי פעילות נכללים במעקב גיוסים לשנת 2025. החזר רשימת צירופים של מזהה חברה וחודש (YYYY-MM) שבהם תועד לפחות סבב אחד; גם סבב ללא סכום נחשב פעילות. אל תכלול מזהה חברה חסר. בשלב זה אין לבדוק התאמה לטבלת החברות.', 'חברה וחודש','נדרשת רשימת צירופים, לא ספירה ולא רשומת סבב; חזרות של אותה חברה בחודש מתאחדות. X נשאר במכוון, לא ניתן לאמת קיום חברה ממקור יחיד.', '''SELECT DISTINCT startup,SUBSTR(date,1,7) AS month
FROM `fdb.New_Funding_Round`
WHERE date LIKE '2025-%' AND startup IS NOT NULL
ORDER BY startup,month;''',[('A','2025-01'),('B','2025-01'),('C','2025-01'),('D','2025-02'),('G','2025-03'),('X','2025-03')])
add('P03','Q03','A07 A08 A12 A13','לצורך הכנת רשומות חברות לבדיקת פרסום, הצג לכל חברה מזהה, תיאור קצר נקי מרווחים (אם אין תיאור, השתמש בכתובת האתר הנקייה; אם גם היא חסרה השאר NULL) ואת הסכום שגויס אך לא פורסם, כלומר ההפרש בין סכום הגיוס הכולל לסכום הפומבי. אין להציג אפס במקום סכום חסר.', 'חברה','שני ערכים מחושבים בלתי תלויים באותה שורה; NULL אחרי ניקוי טקסט; חיסור מחזיר NULL אם קלט חסר.', '''SELECT id,COALESCE(NULLIF(TRIM(tag_line),''),NULLIF(TRIM(homepage),'')) AS display_text,
 raised-publicly_raised AS undisclosed
FROM `fdb.New_Company` ORDER BY id;''',[('A','Care',30),('B','https://beta.test',150),('C',None,0),('D','Security',0),('E',None,None),('F','Food',50),('G','Health',150),('H',None,None)])
add('P03T','Q03','A11 A14 A15','צוות הנתונים מכין תור מעקב אחר גיוסים. לכל סבב מינואר 2025 הצג את מזהה הסבב, תאריך הסבב כ־DATE, תחילת חודש הדיווח, תאריך המעקב המתוכנן 30 יום לאחר הגיוס ומספר הימים שחלפו עד היום. בבדיקת המדגם בלבד השתמש ב־1 במרץ 2025 כתחליף ליום הנוכחי. מחרוזות date במדגם הן ISO תקין.', 'סבב','יש להמיר טיפוס לפני חישובי תאריך; יום נוכחי הוא פרמטר בדיקה ולא ערך קבוע בפרודקשן.', '''SELECT id,CAST(date AS DATE) AS round_date,
 DATE_TRUNC(CAST(date AS DATE),MONTH) AS report_month,
 DATE_ADD(CAST(date AS DATE),INTERVAL 30 DAY) AS follow_up,
 DATE_DIFF(CURRENT_DATE('Asia/Jerusalem'),CAST(date AS DATE),DAY) AS age_days
FROM `fdb.New_Funding_Round`
WHERE CAST(date AS DATE) >= DATE '2025-01-01' AND CAST(date AS DATE) < DATE '2025-02-01'
ORDER BY id;''',[('r05','2025-01-15','2025-01-01','2025-02-14',45),('r06','2025-01-10','2025-01-01','2025-02-09',50),('r12','2025-01-20','2025-01-01','2025-02-19',40)],"SELECT id,date(date),date(date,'start of month'),date(date,'+30 days'),CAST(julianday('2025-03-01')-julianday(date) AS INTEGER) FROM New_Funding_Round WHERE date >= '2025-01-01' AND date < '2025-02-01' ORDER BY id")
add('P04','Q04','A10','בקרת איכות דיווחים: תן לכל סבב ב־2025 סטטוס יחיד לתור טיפול. אם מזהה החברה חסר — Missing company; אחרת אם סכום הגיוס חסר — Missing amount; אחרת אם הסכום לפחות 200 — Priority; אחרת Ready. נדרש מזהה סבב, מזהה חברה, סכום וסטטוס. אין להעלים סבבים בעייתיים. אין לבצע בשלב זה בדיקת התאמה לטבלת החברות.', 'סבב','סיווג עם קדימות בין תנאים, אינו סינון; מזהה X ידוע אף שהוא יתום.', '''SELECT id,startup,amount,
 CASE WHEN startup IS NULL THEN 'Missing company'
      WHEN amount IS NULL THEN 'Missing amount'
      WHEN amount>=200 THEN 'Priority' ELSE 'Ready' END AS review_status
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%' ORDER BY id;''',[('r05','B',None,'Missing amount'),('r06','C',50,'Ready'),('r07','D',150,'Ready'),('r08','G',300,'Priority'),('r09','G',100,'Ready'),('r10','X',80,'Ready'),('r11',None,10,'Missing company'),('r12','A',100,'Ready')])
add('P05A','Q05','B01 B02 B06','הכן סיכום בקרת גיוסים לשנת 2025 לפי חודש. לכל חודש פעיל הצג מספר סבבים, מספר סבבים שסכומם ידוע, מספר מזהי חברות שונים ידועים, סכום גיוסים ידוע וממוצע סכומי הגיוסים הידועים. מדד החברות מתייחס למזהים בטבלת הסבבים, לא לחברות מאומתות.', 'חודש','יחידות שונות באותה קבוצה; סכום חסר לא נספר כערך ידוע; מזהה חסר לא נספר כישות. אין להסיר סבבים בלי סכום.', '''SELECT SUBSTR(date,1,7) AS month,COUNT(*) AS rounds,
 COUNT(amount) AS known_amounts,COUNT(DISTINCT startup) AS company_ids,
 SUM(amount) AS total,AVG(amount) AS avg_amount
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%'
GROUP BY SUBSTR(date,1,7) ORDER BY month;''',[('2025-01',3,2,3,150,75),('2025-02',1,1,1,150,150),('2025-03',3,3,2,480,160),('2025-04',1,1,0,10,10)])
add('P05B','Q05','B03 B06','לישיבת הנהלה הצג לכל סקטור את מספר החברות שהוקמו מ־2018 ואילך, מספרן של אלה שמעסיקות לפחות 50 עובדים, כמה מתוך האחרונות מסרו סכום גיוס, וסכום הגיוסים הידועים שלהן. הצג גם סקטור שאין בו חברות שעומדות בתנאי העובדים.', 'סקטור','סינון שנת הקמה על כל הקלט; תנאי עובדים על חלק מהמדדים; COUNT של ערך לעומת ספירת רשומות; SUM של אוכלוסייה ריקה נשאר NULL.', '''SELECT sector,COUNT(*) AS companies,
 COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS large_companies,
 COUNT(CASE WHEN employees_exact>=50 THEN raised END) AS known_raised,
 SUM(CASE WHEN employees_exact>=50 THEN raised END) AS total_raised
FROM `fdb.New_Company` WHERE founded_year>=2018
GROUP BY sector ORDER BY sector;''',[('Cyber',3,1,1,0),('Food',1,0,0,None),('Health',2,2,2,500)])
add('P06','Q06','B05 B06 B03','בחר חודשים לשיחת בירור איכות מול ספק הנתונים: חודשים ב־2025 שבהם קיימים לפחות שני סבבים, ולפחות סבב אחד חסר סכום או מזהה חברה. הצג חודש, מספר סבבים, מספר סבבים חסרי סכום ומספר סבבים חסרי מזהה חברה. כל הסבבים של החודש נספרים, גם התקינים.', 'חודש','זכאות של קבוצה; שני מדדים מותנים אינם תנאי WHERE. ינואר עובר, אפריל לא בגלל גודל הקבוצה.', '''SELECT SUBSTR(date,1,7) AS month,COUNT(*) AS rounds,
 COUNT(CASE WHEN amount IS NULL THEN 1 END) AS missing_amount,
 COUNT(CASE WHEN startup IS NULL THEN 1 END) AS missing_company
FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%'
GROUP BY SUBSTR(date,1,7)
HAVING COUNT(*)>=2 AND COUNT(CASE WHEN amount IS NULL OR startup IS NULL THEN 1 END)>=1
ORDER BY month;''',[('2025-01',3,1,0)])
add('P08A','Q08','C01 C02 C03 C04 C09 B01','הכן רשימת חברות לצוות קשרי משקיעים: חברות שהוקמו מ־2018 ואילך. לכל חברה הצג שם, סקטור, מספר סבבי 2025, מספר סבבים שסכומם ידוע וסכום גיוסים ידוע. שמור גם חברות ללא סבבים; במקרה זה סכום אפס, אך אם יש פעילות וכל הסכומים חסרים — NULL.', 'חברה','מפתח c.id=f.startup; 1:N. שנת הקמה מסננת חברות, שנת גיוס רק התאמות. COUNT של מזהה סבב, לא COUNT(*).', '''SELECT c.name,c.sector,COUNT(f.id) AS rounds,COUNT(f.amount) AS known_amounts,
 CASE WHEN COUNT(f.id)=0 THEN 0 ELSE SUM(f.amount) END AS total
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f
 ON c.id=f.startup AND f.date LIKE '2025-%'
WHERE c.founded_year>=2018 GROUP BY c.id,c.name,c.sector ORDER BY c.name;''',[('Beta','Health',1,0,None),('Cedar','Cyber',1,1,50),('Delta','Cyber',1,1,150),('Epsilon','Cyber',0,0,0),('Gamma','Health',2,2,400),('Horizon','Food',0,0,0)])
add('P08B','Q08','C01 C07 C08 C09 C10 D03','הכן טבלת מחקר לכל סבב 2024 עם חברה תואמת: שם החברה, מזהה הסבב, סכום הסבב ומספר משקיעים שונים ידועים. הצג גם סבב ללא משקיע ידוע. אותו משקיע יכול להופיע יותר מפעם אחת בטבלת הגישור. סכום הסבב חייב להישמר בדיוק כפי שנרשם.', 'סבב','שלוש טבלאות; 1:N מהחברה לסבב ועוד 1:N לגישור. שימור grain של סבב; לא לסכום סכום משוכפל.', '''SELECT c.name,f.id,f.amount,COUNT(DISTINCT i.known_investors) AS investors
FROM `fdb.New_Funding_Round` f JOIN `fdb.New_Company` c ON f.startup=c.id
LEFT JOIN `fdb.New_Funding_Round_known_investors` i ON f.id=i.origin_entity_id
WHERE f.date LIKE '2024-%' GROUP BY f.id,c.name,f.amount ORDER BY f.id;''',[('Alpha','r01',100,2),('Alpha','r02',200,1),('Alpha','r03',200,1),('Beta','r04',300,2)])
add('P08C','Q08 Q13','C08 C09 C10 D03','צוות מודיעין עסקי מבקש מדדי פעילות לכל חברה: מספר סבבים שתועדו, סכום הגיוסים הידועים, ומספר כתבות ייחודיות על החברה. שמור חברות ללא פעילות; אפס סבבים משמעו סכום אפס, סבבים שכולם חסרי סכום משמעם NULL. כתבה מקושרת פעמיים נספרת פעם אחת. הסכום חייב לכלול כל סבב, גם שני סבבים בעלי אותו סכום.', 'חברה','סבבים וכתבות מקורות פירוט עצמאיים: חיבור ישיר מכפיל סכומים. סכם כל מקור בנפרד ואז חבר. SUM(DISTINCT amount) שגוי.', '''WITH rounds AS (
 SELECT startup,COUNT(*) AS n,SUM(amount) AS total FROM `fdb.New_Funding_Round` GROUP BY startup
), news AS (
 SELECT origin_entity_id,COUNT(DISTINCT news_id) AS n FROM `fdb.New_Company_news` GROUP BY origin_entity_id
)
SELECT c.name,COALESCE(r.n,0) AS rounds,
 CASE WHEN r.n IS NULL THEN 0 ELSE r.total END AS total,COALESCE(n.n,0) AS news_count
FROM `fdb.New_Company` c LEFT JOIN rounds r ON r.startup=c.id
LEFT JOIN news n ON n.origin_entity_id=c.id ORDER BY c.name;''',[('Alpha',4,600,2),('Beta',2,300,1),('Cedar',1,50,0),('Delta',1,150,0),('Epsilon',0,0,1),('Futura',1,40,0),('Gamma',2,400,0),('Horizon',0,0,0)])
add('P09','Q09','C05 D04 D05','צוות קשרי משקיעים רוצה לפנות לחברות עם פעילות גיוס קודמת שלא תועד להן סבב ב־2025. הצג שם וסקטור של חברות שקיים עבורן לפחות סבב לפני 2025 אך אין להן אף סבב ב־2025. גם סבב שסכומו חסר נחשב פעילות. כל חברה פעם אחת.', 'חברה','קיום ואי־קיום בשתי אוכלוסיות; סכום אינו רלוונטי; לא לצרף פרטי סבב. NULL במזהי סבבים אינו מבטל NOT EXISTS.', '''SELECT c.name,c.sector FROM `fdb.New_Company` c
WHERE EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date<'2025-01-01')
AND NOT EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025-%')
ORDER BY c.name;''',[('Futura','Food')])
add('P10','Q10','C03 C11','בנה טבלת מעבר בין אוכלוסיות גיוס 2024 ו־2025 לצורך השוואת פעילות: כל מזהה חברה לא חסר שהופיע באחת השנים, מספר סבבים בכל שנה וסטטוס New (רק 2025), Returning (שתיהן), Inactive (רק 2024). אל תדרוש התאמה לטבלת החברות, זהו דוח כיסוי של מקור הסבבים.', 'מזהה חברה','סיכום כל אוכלוסייה לפני FULL JOIN; אפס כשאין פעילות בשנה; סטטוס תלוי בשייכות. לא INNER JOIN שמאבד צדדים.', '''WITH a AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2024-%' AND startup IS NOT NULL GROUP BY startup),
 b AS (SELECT startup,COUNT(*) AS n FROM `fdb.New_Funding_Round` WHERE date LIKE '2025-%' AND startup IS NOT NULL GROUP BY startup)
SELECT COALESCE(a.startup,b.startup) AS company_id,COALESCE(a.n,0) AS rounds_2024,COALESCE(b.n,0) AS rounds_2025,
 CASE WHEN a.n IS NULL THEN 'New' WHEN b.n IS NULL THEN 'Inactive' ELSE 'Returning' END AS status
FROM a FULL OUTER JOIN b ON a.startup=b.startup ORDER BY company_id;''',[('A',3,1,'Returning'),('B',1,1,'Returning'),('C',0,1,'New'),('D',0,1,'New'),('G',0,2,'New'),('X',0,1,'New')])
add('P11','Q11','C06 C09','לצוות פיתוח עסקי: הצג זוגות של חברות שונות מאותו סקטור בסקטורים Health ו־Cyber, שתיהן עם מספר עובדים ידוע ולפחות 50, והן רשומות במדינות שונות. נדרש סקטור ושמות שתי החברות; כל זוג פעם אחת בלבד, לא שני כיוונים. זו רשימת מועמדות ראשונית לשיתוף פעולה, לא קשר מתועד.', 'זוג חברות','חיבור עצמי; תנאי על שני צדדים; id קטן מ־id מבטיח שאין זוג הפוך או עצמי.', '''SELECT a.sector,a.name AS company_a,b.name AS company_b
FROM `fdb.New_Company` a JOIN `fdb.New_Company` b ON a.sector=b.sector AND a.id<b.id
WHERE a.sector IN ('Health','Cyber') AND a.employees_exact>=50 AND b.employees_exact>=50
 AND a.country<>b.country ORDER BY a.sector,a.name,b.name;''',[('Health','Alpha','Gamma'),('Health','Beta','Gamma')])
add('P12A','Q12','D01 E01','צוות השקעות מבקש רשימת חברות צעירות בעלות כוח אדם חריג לסקטור שלהן. הצג חברות שהוקמו מ־2018 ואילך ומספר עובדיהן גבוה מהממוצע של כלל החברות בסקטור שלהן, בכל שנות ההקמה. הצג שם, עובדים וממוצע סקטור. אפס עובדים הוא ערך ידוע; ערך חסר לא משתתף בממוצע.', 'חברה','אוכלוסיית הפלט שונה מאוכלוסיית המדד; ממוצע מחושב לכל סקטור לפני סינון שנה. אפשר scalar מתואם או סיכום וחיבור.', '''SELECT c.name,c.employees_exact,
 (SELECT AVG(x.employees_exact) FROM `fdb.New_Company` x WHERE x.sector=c.sector) AS sector_avg
FROM `fdb.New_Company` c WHERE c.founded_year>=2018 AND c.employees_exact>
 (SELECT AVG(x.employees_exact) FROM `fdb.New_Company` x WHERE x.sector=c.sector)
ORDER BY c.name;''',[('Cedar',50,35),('Gamma',100,250/3),('Horizon',10,5)])
add('P12B','Q12','D01 D02 B05','לדיון על ריכוז הפעילות: מצא סקטורים שבהם מספר החברות גבוה מהממוצע של מספר החברות בכל הסקטורים הידועים. הצג סקטור, מספר חברות וסף ההשוואה. אין לשקלל את ממוצע הסקטורים לפי מספר החברות.', 'סקטור','ספירה לכל סקטור, ממוצע על תוצאת הספירה, סינון לאחר חישוב. הסף הוא 8/3 ולא ממוצע עובדים.', '''WITH counts AS (SELECT sector,COUNT(*) AS n FROM `fdb.New_Company` WHERE sector IS NOT NULL GROUP BY sector)
SELECT sector,n,(SELECT AVG(n) FROM counts) AS threshold
FROM counts WHERE n>(SELECT AVG(n) FROM counts) ORDER BY sector;''',[('Cyber',3,8/3),('Health',3,8/3)])
add('P13','Q13','D02 D03 C09','השווה עומק פעילות גיוס בין סקטורים: לכל סקטור, מה ממוצע מספר הסבבים לחברה בשנת 2025, וכמה חברות נכללו בחישוב? כל החברות בסקטור נכללות, כולל ללא סבב (אפס). סבבים ללא חברה תואמת אינם חלק מהמדד. סבב חסר סכום עדיין נחשב.', 'סקטור','שני grain: חברה ואז סקטור. אסור AVG על פירוט סבבים; ספירה לאחר LEFT JOIN שומרת אפס.', '''WITH company_counts AS (
 SELECT c.id,c.sector,COUNT(f.id) AS rounds FROM `fdb.New_Company` c
 LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025-%'
 GROUP BY c.id,c.sector
)
SELECT sector,COUNT(*) AS companies,AVG(rounds) AS avg_rounds
FROM company_counts GROUP BY sector ORDER BY sector;''',[('Cyber',3,2/3),('Food',2,0),('Health',3,4/3)])
add('P14A','Q14','E03 C02','לרענון כרטיסי חברה הצג לכל חברה את הסבב האחרון ב־2024–2025, כולל מזהה, תאריך וסכום. אם יש כמה סבבים באותו תאריך בחר את המזהה הגבוה יותר; גם אם בסבב האחרון הסכום חסר, אין להחליפו בסבב קודם. רק חברות עם סבב ועם רשומת חברה תקינה.', 'חברה','בחירת רשומת מקור, לא MAX של כל שדה. סינון התקופה לפני דירוג; סדר חד־משמעי.', '''WITH ranked AS (SELECT c.name,f.id,f.date,f.amount,
 ROW_NUMBER() OVER(PARTITION BY c.id ORDER BY f.date DESC,f.id DESC) AS rn
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
 WHERE f.date>='2024-01-01' AND f.date<'2026-01-01')
SELECT name,id,date,amount FROM ranked WHERE rn=1 ORDER BY name;''',[('Alpha','r12','2025-01-20',100),('Beta','r05','2025-01-15',None),('Cedar','r06','2025-01-10',50),('Delta','r07','2025-02-15',150),('Gamma','r09','2025-03-21',100)])
add('P14B','Q14','A05 B04 E03','לוח מובילות: בכל סקטור הצג את החברות בשתי רמות מספר העובדים הגבוהות ביותר, כולל כל החברות השוות באותה רמה. הצג שם, סקטור, מספר עובדים ומקום. אל תכלול מספר עובדים חסר. שתי רמות שונות, לא בדיוק שתי חברות.', 'חברה','DENSE_RANK לעומת ROW_NUMBER/RANK; שוויון לא נשבר במפתח בתוך הדירוג; סינון דירוג בשלב חיצוני.', '''WITH ranked AS (SELECT name,sector,employees_exact,
 DENSE_RANK() OVER(PARTITION BY sector ORDER BY employees_exact DESC) AS place
 FROM `fdb.New_Company` WHERE employees_exact IS NOT NULL)
SELECT name,sector,employees_exact,place FROM ranked WHERE place<=2 ORDER BY sector,place,name;''',[('Cedar','Cyber',50,1),('Delta','Cyber',20,2),('Horizon','Food',10,1),('Futura','Food',0,2),('Alpha','Health',100,1),('Gamma','Health',100,1),('Beta','Health',50,2)])
add('P15','Q15','E04','מנהל השקעות בוחן את התפתחות גודל הסבבים: לכל סבב שבו מזהה החברה אינו חסר, הצג מזהה חברה, מזהה סבב, סכום נוכחי, סכום הסבב הקודם של אותה חברה והפרש ביניהם. סדר לפי תאריך ומזהה; אם הסכום הקודם חסר או שאין קודם, ההפרש חסר. אין להשוות לסבב של חברה אחרת.', 'סבב','רשומה קודמת לפי partition וסדר; NULL אינו אפס; הפרש מוחלט, אחוזים בהמשך.', '''WITH x AS (SELECT startup,id,date,amount,LAG(amount) OVER(PARTITION BY startup ORDER BY date,id) AS previous
 FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL)
SELECT startup,id,amount,previous,amount-previous AS difference FROM x ORDER BY startup,date,id;''',[('A','r01',100,None,None),('A','r02',200,100,100),('A','r03',200,200,0),('A','r12',100,200,-100),('B','r04',300,None,None),('B','r05',None,300,None),('C','r06',50,None,None),('D','r07',150,None,None),('F','r13',40,None,None),('G','r08',300,None,None),('G','r09',100,300,-200),('X','r10',80,None,None)])
add('P16','Q16','E06','לכל סבב שבו מזהה החברה אינו חסר הצג את סכום הסבב הנוכחי לצד סכום הסבב הראשון והאחרון של אותה חברה. השתמש בסדר תאריך ומזהה; אם סכום הסבב האחרון חסר, הוא יישאר חסר גם בשורות האחרות. אין לבחור את הסכום הגדול ביותר או האחרון הידוע.', 'סבב','FIRST/LAST_VALUE עם מסגרת מלאה, לא מסגרת ברירת מחדל שמסתיימת בשורה נוכחית.', '''SELECT startup,id,amount,
 FIRST_VALUE(amount) OVER(PARTITION BY startup ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS first_amount,
 LAST_VALUE(amount) OVER(PARTITION BY startup ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_amount
FROM `fdb.New_Funding_Round` WHERE startup IS NOT NULL ORDER BY startup,date,id;''',[('A','r01',100,100,100),('A','r02',200,100,100),('A','r03',200,100,100),('A','r12',100,100,100),('B','r04',300,300,None),('B','r05',None,300,None),('C','r06',50,50,50),('D','r07',150,150,150),('F','r13',40,40,40),('G','r08',300,300,100),('G','r09',100,300,100),('X','r10',80,80,80)])
add('P17','Q17','E05','לדוח גיוסי Alpha הצג צבירה חודשית של סכומי הגיוס הידועים במהלך 2024–2025: חודש שבו תועד סבב, סכום הגיוסים בחודש וסכום מצטבר מתחילת 2024 עד סוף החודש. אין צורך להוסיף חודשים ללא פעילות.', 'חודש','סכם קודם לפי חודש, אחר כך חלון מצטבר. לא שורת סבב; גבול תקופה לפני צבירה.', '''WITH monthly AS (SELECT SUBSTR(date,1,7) AS month,SUM(amount) AS total
 FROM `fdb.New_Funding_Round` WHERE startup='A' AND date>='2024-01-01' AND date<'2026-01-01' GROUP BY SUBSTR(date,1,7))
SELECT month,total,SUM(total) OVER(ORDER BY month ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative
FROM monthly ORDER BY month;''',[('2024-01',100,100),('2024-03',400,500),('2025-01',100,600)])
add('P18','Q18','E05','לצורך הערכת קצב גיוס, לכל סבב של Alpha הצג סכום הגיוס, ממוצע שלושת הסבבים האחרונים (כולל הנוכחי), וסך סכומי הסבבים שנעשו ב־30 הימים האחרונים כולל יום הסבב. אם כמה סבבים באותו יום, כל הסבבים באותו יום נכללים במדד 30 הימים; בממוצע שלושה סבבים סדר מזהה שובר שוויון.', 'סבב','שני חלונות שונים: מספר רשומות לעומת טווח זמן; RANGE כולל שווים באותו יום. 30 ימים כולל היום = 29 ימים לאחור.', '''SELECT id,date,amount,
 AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS avg_last3,
 SUM(amount) OVER(ORDER BY UNIX_DATE(CAST(date AS DATE)) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW) AS total_30d
FROM `fdb.New_Funding_Round` WHERE startup='A' ORDER BY date,id;''',[('r01','2024-01-10',100,100,100),('r02','2024-03-05',200,150,400),('r03','2024-03-05',200,500/3,400),('r12','2025-01-20',100,500/3,100)],"SELECT id,date,amount,AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW),SUM(amount) OVER(ORDER BY julianday(date) RANGE BETWEEN 29 PRECEDING AND CURRENT ROW) FROM New_Funding_Round WHERE startup='A' ORDER BY date,id")
# Percentage workshop, explicitly postponed as one contiguous unit (Q07 and prerequisites).
add('W01','Q03 Q07 Q01','A08 A09 B08','צוות פרסום נתונים מבקש טבלת חברות עם שני סכומי גיוס ידועים וסכום כולל חיובי: שם, סכום כולל, סכום פומבי ושיעור הסכום הפומבי באחוזים. הצג גם סימון אם לפחות מחצית מהסכום פורסמה. חברות עם מכנה אפס או חסר אינן כשירות למדד.', 'חברה','מונה פומבי, מכנה כולל; חישוב יחס פעם אחת, כפל 100; הסימון אינו מסיר חברות.', '''SELECT name,raised,publicly_raised,100.0*publicly_raised/NULLIF(raised,0) AS pct,
 CASE WHEN publicly_raised*2>=raised THEN 'Yes' ELSE 'No' END AS majority_public
FROM `fdb.New_Company` WHERE raised>0 AND publicly_raised IS NOT NULL ORDER BY name;''',[('Alpha',100,70,70,'Yes'),('Beta',200,50,25,'No'),('Delta',100,100,100,'Yes'),('Futura',50,0,0,'No'),('Gamma',300,150,50,'Yes')])
add('W02','Q07 Q05 Q06','B06 B07','הנהלה רוצה לזהות סקטורים שבהם לפחות חצי מהחברות מעסיקות 50 עובדים ומעלה. הצג סקטור, מספר כלל החברות, מספר החברות העומדות בתנאי ואחוז. גם חברות שמספר עובדיהן חסר נשארות במכנה. אל תעגל לפני בדיקת הסף.', 'סקטור','אוכלוסיית מכנה רחבה ממונה; תנאי זכאות ברמת קבוצה. 100*מונה/מכנה.', '''SELECT sector,COUNT(*) AS total,COUNT(CASE WHEN employees_exact>=50 THEN 1 END) AS eligible,
 100.0*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)/NULLIF(COUNT(*),0) AS pct
FROM `fdb.New_Company` GROUP BY sector
HAVING 2*COUNT(CASE WHEN employees_exact>=50 THEN 1 END)>=COUNT(*) ORDER BY sector;''',[('Health',3,3,100)])
add('W03','Q07 Q05 Q08','C08 B06 B07','דוח גיוסים לפי סקטור ב־2025: מה אחוז החברות שביצעו סבב אחד לפחות מכלל החברות בסקטור? הצג מספר חברות כולל, חברות מגייסות ואחוז; גם חברות ללא סבב במכנה וסקטורים ללא פעילות בתוצאה. סכום חסר לא מבטל סבב.', 'סקטור','fan-out: ספירת חברות ייחודיות בשני המדדים, לא ספירת סבבים. LEFT JOIN ותחולת תקופה רק על סבבים.', '''SELECT c.sector,COUNT(DISTINCT c.id) AS companies,
 COUNT(DISTINCT CASE WHEN f.id IS NOT NULL THEN c.id END) AS funded,
 100.0*COUNT(DISTINCT CASE WHEN f.id IS NOT NULL THEN c.id END)/NULLIF(COUNT(DISTINCT c.id),0) AS pct
FROM `fdb.New_Company` c LEFT JOIN `fdb.New_Funding_Round` f ON c.id=f.startup AND f.date LIKE '2025-%'
GROUP BY c.sector ORDER BY c.sector;''',[('Cyber',3,2,200/3),('Food',2,0,0),('Health',3,3,100)])
add('W04','Q07 Q05 Q12','B07 E02','דוח ריכוז סבבים לשנת 2025: לכל סקטור עם לפחות סבב אחד שסכומו ידוע, הצג סכום הגיוסים הידועים ואת חלקו מסך סכומי הגיוסים הידועים לכל החברות התואמות במאגר. אין לכלול סבבים ללא חברה תואמת במונה או במכנה.', 'סקטור','קודם SUM לכל סקטור, אחר כך SUM של תוצאות הקבוצות בחלון. לא ממוצע אחוזים.', '''WITH s AS (SELECT c.sector,SUM(f.amount) AS total FROM `fdb.New_Funding_Round` f
 JOIN `fdb.New_Company` c ON f.startup=c.id WHERE f.date LIKE '2025-%' AND f.amount IS NOT NULL GROUP BY c.sector)
SELECT sector,total,100.0*total/NULLIF(SUM(total) OVER(),0) AS pct FROM s ORDER BY sector;''',[('Cyber',200,20000/700),('Health',500,50000/700)])
add('W05','Q15 Q07','E04 A09','בקרת מגמה: לכל חודש פעיל ב־2024–2025 הצג סכום גיוס ידוע ושיעור שינוי לעומת החודש הקלנדרי הקודם. השתמש בכל הסבבים, גם ללא חברה תואמת. אם אין חודש קודם או סכומו אפס/חסר — שיעור השינוי חסר. אין להשוות לחודש פעיל אחר במקום חודש חסר.', 'חודש','השוואה קלנדרית, לא LAG על רשומות עם חורים; בסיס קודם; שינוי יחסי (חדש-ישן)/ישן.', '''WITH m AS (SELECT DATE_TRUNC(CAST(date AS DATE),MONTH) AS month,SUM(amount) AS total
 FROM `fdb.New_Funding_Round` WHERE date>='2024-01-01' AND date<'2026-01-01' GROUP BY 1)
SELECT m.month,m.total,100.0*(m.total-p.total)/NULLIF(p.total,0) AS pct_change
FROM m LEFT JOIN m p ON p.month=DATE_SUB(m.month,INTERVAL 1 MONTH) ORDER BY m.month;''',[('2024-01-01',100,None),('2024-03-01',700,None),('2025-01-01',150,None),('2025-02-01',150,0),('2025-03-01',480,220),('2025-04-01',10,-47000/480)],"WITH m AS (SELECT date(date,'start of month') AS month,SUM(amount) AS total FROM New_Funding_Round WHERE date>='2024-01-01' AND date<'2026-01-01' GROUP BY 1) SELECT m.month,m.total,100.0*(m.total-p.total)/NULLIF(p.total,0) FROM m LEFT JOIN m p ON p.month=date(m.month,'-1 month') ORDER BY m.month")
add('W06','Q07 Q05','B08 A09','להנהלה חשוב להבחין בין שיעור הסכום הפומבי של סקטור לבין שיעור פומביות ממוצע של חברה בסקטור. חשב את שני המדדים לכל סקטור שבו קיימת חברה עם שני סכומים ידועים וסכום כולל חיובי. אותה אוכלוסייה בשני המדדים.', 'סקטור','יחס סכומים משקלל לפי סכום; ממוצע יחסים נותן משקל שווה לכל חברה.', '''SELECT sector,100.0*SUM(publicly_raised)/NULLIF(SUM(raised),0) AS weighted_pct,
 AVG(100.0*publicly_raised/NULLIF(raised,0)) AS company_avg_pct
FROM `fdb.New_Company` WHERE raised>0 AND publicly_raised IS NOT NULL GROUP BY sector ORDER BY sector;''',[('Cyber',100,100),('Food',0,0),('Health',45,145/3)])
add('X01','Q01 Q05 Q08 Q13 Q14','C08 C10 B06 E03 D03','צוות קשרי משקיעים בונה רשימת מיקוד: בכל סקטור, החברה בעלת סך הגיוסים הידועים הגבוה ביותר ב־2025 מבין חברות שהוקמו מ־2018 ואילך. הצג את כל השוות, שם, סקטור, מספר סבבים וסכום ידוע. רק חברות עם לפחות סכום סבב ידוע בשנת היעד מתחרות; סכום חסר בסבב נוסף עדיין נחשב לספירת סבבים.', 'חברה','סנן אוכלוסייה, אגד סבבים לכל חברה, דרג מדד חברה בתוך סקטור. לא לדרג סבב בודד; COUNT(amount) אינו COUNT(id).', '''WITH a AS (SELECT c.id,c.name,c.sector,COUNT(f.id) AS rounds,SUM(f.amount) AS total
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup
 WHERE c.founded_year>=2018 AND f.date LIKE '2025-%'
 GROUP BY c.id,c.name,c.sector HAVING COUNT(f.amount)>0),
 b AS (SELECT a.*,RANK() OVER(PARTITION BY sector ORDER BY total DESC) AS r FROM a)
SELECT name,sector,rounds,total FROM b WHERE r=1 ORDER BY sector,name;''',[('Delta','Cyber',1,150),('Gamma','Health',2,400)])
add('X02','Q11 Q08 Q05 Q15','C06 C09 C10 E04','בנה לוח מעקב לכל סקטור ידוע ולכל אחת מהשנים 2024 ו־2025. הצג מספר סבבים עם חברה תואמת, מספר חברות שונות שגייסו והשינוי במספר החברות המגייסות מול השנה הקודמת (בשנת 2025 בלבד). אפס פעילות צריך להופיע כאפס; סבב שסכומו חסר נחשב פעילות.', 'סקטור ושנה','שלד סקטור×שנה, סיכום לפני שילוב, השלמת אפסים, חלון שינוי על שתי השנים.', '''WITH years AS (SELECT '2024' AS yr UNION ALL SELECT '2025'),
 sectors AS (SELECT DISTINCT sector FROM `fdb.New_Company` WHERE sector IS NOT NULL),
 activity AS (SELECT c.sector,SUBSTR(f.date,1,4) AS yr,COUNT(f.id) AS rounds,COUNT(DISTINCT c.id) AS companies
 FROM `fdb.New_Company` c JOIN `fdb.New_Funding_Round` f ON c.id=f.startup WHERE f.date>='2024-01-01' AND f.date<'2026-01-01'
 GROUP BY c.sector,SUBSTR(f.date,1,4)),
 complete AS (SELECT s.sector,y.yr,COALESCE(a.rounds,0) AS rounds,COALESCE(a.companies,0) AS companies
 FROM sectors s CROSS JOIN years y LEFT JOIN activity a ON s.sector=a.sector AND y.yr=a.yr)
SELECT sector,yr,rounds,companies,companies-LAG(companies) OVER(PARTITION BY sector ORDER BY yr) AS change
FROM complete ORDER BY sector,yr;''',[('Cyber','2024',0,0,None),('Cyber','2025',2,2,2),('Food','2024',0,0,None),('Food','2025',0,0,0),('Health','2024',4,2,None),('Health','2025',4,3,1)])
add('X03','Q08 Q13 Q12','C08 C10 D01 D02 D03','הנהלה רוצה לאתר חברות עם סכום גיוסים ידוע גבוה מממוצע סכומי הגיוס לחברה בסקטור שלהן. הצג שם, סקטור, סכום לחברה, ממוצע סקטור ומספר כתבות ייחודיות. כל החברות במאגר נכללות באוכלוסיית ההשוואה: ללא סבבים סכום 0; סבבים שכולם חסרי סכום — NULL שאינו נכנס לממוצע. אל תכפיל סכומים עקב כתבות.', 'חברה','סכם לפי חברה; ממוצע על אוכלוסייה מלאה; סנן לאחר חלון; כתבות מסוכמות בנפרד.', '''WITH r AS (SELECT startup,COUNT(*) AS n,SUM(amount) AS total FROM `fdb.New_Funding_Round` GROUP BY startup),
 n AS (SELECT origin_entity_id,COUNT(DISTINCT news_id) AS articles FROM `fdb.New_Company_news` GROUP BY origin_entity_id),
 c AS (SELECT c.id,c.name,c.sector,CASE WHEN r.n IS NULL THEN 0 ELSE r.total END AS total,COALESCE(n.articles,0) AS articles
 FROM `fdb.New_Company` c LEFT JOIN r ON c.id=r.startup LEFT JOIN n ON c.id=n.origin_entity_id),
 benchmark AS (SELECT c.*,AVG(total) OVER(PARTITION BY sector) AS sector_avg FROM c)
SELECT name,sector,total,sector_avg,articles FROM benchmark WHERE total>sector_avg ORDER BY name;''',[('Alpha','Health',600,1300/3,2),('Delta','Cyber',150,200/3,0),('Futura','Food',40,20,0)])
add('X04','Q09 Q10 Q05','C05 C11 D04 B06','בקרת סיקור: מבין חברות במאגר, מצא את אלה שגייסו ב־2024 ולא גייסו ב־2025 אך קושרה אליהן לפחות כתבה אחת. הצג מזהה ושם. סבב עם סכום חסר נחשב גיוס; כתבה עם מזהה חסר אינה נחשבת כתבה. כל חברה פעם אחת.', 'חברה','שלוש בדיקות קיום/אי־קיום; לא לצרף פירוט. במדגם אין זכאים, לכן דרוש מדגם נוסף עם זכאי ממשי.', '''SELECT c.id,c.name FROM `fdb.New_Company` c
WHERE EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2024-%')
AND NOT EXISTS(SELECT 1 FROM `fdb.New_Funding_Round` f WHERE f.startup=c.id AND f.date LIKE '2025-%')
AND EXISTS(SELECT 1 FROM `fdb.New_Company_news` n WHERE n.origin_entity_id=c.id AND n.news_id IS NOT NULL)
ORDER BY c.id;''',[])
add('X05','Q15 Q16 Q17 Q18','E04 E05 E06','לוח פעילות היסטורי לכל סבב של Beta: הצג מזהה ותאריך, סכום, פער מהסבב הקודם, סכום הסבב הראשון, סכום מצטבר וממוצע סכומים בשני הסבבים האחרונים. סכום חסר לא הופך לאפס. ממוצע מתעלם מחסר; פער תלוי בשני סכומים ידועים. סדר לפי תאריך ומזהה.', 'סבב','הבחנה בין חלון מלא, חלון מצטבר, חלון נע ושכן; פלט נשאר סבב.', '''SELECT id,date,amount,amount-LAG(amount) OVER(ORDER BY date,id) AS difference,
 FIRST_VALUE(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS first_amount,
 SUM(amount) OVER(ORDER BY date,id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS cumulative,
 AVG(amount) OVER(ORDER BY date,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS last2_avg
FROM `fdb.New_Funding_Round` WHERE startup='B' ORDER BY date,id;''',[('r04','2024-03-20',300,None,300,300,300),('r05','2025-01-15',None,None,300,300,300)])
add('X06','Q01 Q02 Q03 Q04','A02 A06 A07 A10 A12','צוות תוכן בונה רשימת מקטעים חסרי תיאור באתר. עבור חברות שהוקמו מ־2018 ואילך, הצג פעם אחת כל צירוף של סקטור וסטטוס תיאור: Missing כאשר גם תיאור וגם אתר ריקים או חסרים לאחר ניקוי; Website only כאשר אין תיאור אך קיים אתר; Description כאשר תיאור זמין. אל תציג מקטעי Description. אין לספור חברות.', 'סקטור וסטטוס','חישוב סטטוס ואז סינון וייחודיות על צירוף, לא DISTINCT על מזהה.', '''WITH c AS (SELECT sector,CASE WHEN NULLIF(TRIM(tag_line),'') IS NOT NULL THEN 'Description'
 WHEN NULLIF(TRIM(homepage),'') IS NOT NULL THEN 'Website only' ELSE 'Missing' END AS status
 FROM `fdb.New_Company` WHERE founded_year>=2018)
SELECT DISTINCT sector,status FROM c WHERE status<>'Description' ORDER BY sector,status;''',[('Cyber','Missing'),('Food','Missing'),('Health','Website only')])
# A time/text support task: explicit format and delimiter (gaps in v0.1), synthetic alternate record formats only.
add('S01','Q03','A11 A13 A14','הפקת שדה לדוח אינטגרציה: ספק גיוסים חיצוני מוסר date כמחרוזת DD/MM/YYYY. בתרגיל ההשלמה בלבד שני תאריכים במדגם הוחלפו במחרוזת תקינה ובמחרוזת לא תקינה בפורמט זה. הצג מזהה סבב, תאריך תקין כ־DATE וחודש דיווח בפורמט YYYY-MM; אם הפענוח נכשל השאר NULL. הצג רק סבבים r01 ו־r02.', 'סבב','פורמט מקור מוגדר, פענוח בטוח; אין CAST עיוור; הפלט נשאר סבב.', '''SELECT id,SAFE.PARSE_DATE('%d/%m/%Y',date) AS round_date,
 FORMAT_DATE('%Y-%m',SAFE.PARSE_DATE('%d/%m/%Y',date)) AS month
FROM `fdb.New_Funding_Round` WHERE id IN ('r01','r02') ORDER BY id;''',[('r01','2024-01-10','2024-01'),('r02',None,None)],"SELECT id,parse_dmy(date) AS round_date,SUBSTR(parse_dmy(date),1,7) AS month FROM New_Funding_Round WHERE id IN ('r01','r02') ORDER BY id")
add('S02','Q03','A12 A13','טיוב קישורי אתרים: הצג שם חברה ודומיין מתוך כתובת HTTPS, ללא הנתיב אחרי הלוכסן הראשון; במדגם אין פרוטוקולים אחרים או כתובות לא תקינות. שורה לכל חברה בעלת כתובת.', 'חברה','חילוץ לפי מפריד, ולא אורך קבוע; split index אחרי פרוטוקול ואז מפריד נתיב.', '''SELECT name,SPLIT(SUBSTR(homepage,9),'/')[SAFE_OFFSET(0)] AS domain
FROM `fdb.New_Company` WHERE homepage LIKE 'https://%' ORDER BY name;''',[('Alpha','alpha.test'),('Beta','beta.test'),('Delta','delta.test'),('Futura','futura.test'),('Gamma','gamma.test')],"SELECT name,split_domain(homepage) FROM New_Company WHERE homepage LIKE 'https://%' ORDER BY name")
