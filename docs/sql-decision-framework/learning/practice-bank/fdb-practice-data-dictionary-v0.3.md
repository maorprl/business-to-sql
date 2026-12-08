# FDB — מילון עסקי לתרגול SQL (v0.3) וביקורת התאמה לגרסה 1.0

7.12.2026 | מקורות: [מיפוי FDB 0.6](https://github.com/maorprl/fdb/blob/main/mapping_v0.6.md), [סכמה](https://github.com/maorprl/fdb/blob/main/schema_columns.csv), [קשרים](https://github.com/maorprl/fdb/blob/main/relationships.csv), [מילון v0.1](fdb-practice-data-dictionary-v0.1.md), ותוצאות BigQuery שהמשתמש העביר בשיחה. המיפוי הישן נשמר לתיעוד; הגדרות מקור מימון כאן גוברות עליו לצורך התרגול. תוצאות המשתמש הן ספירות בפועל שהועברו, לא הרצות שבוצעו על ידי העורך.

## 1. אוכלוסיות ותחולת שדות

| type | מספר ישויות | country ידוע | sector ידוע | employees_exact ידוע | employees_overall_exact ידוע | raised ידוע |
|---|---:|---:|---:|---:|---:|---:|
| Startup | 15772 | 360 | 13161 | 15449 | 3 | 15769 |
| Investor | 6364 | 6358 | 1 | 0 | 0 | 322 |
| Multinational | 1143 | 1143 | 0 | 586 | 654 | 408 |
| Company | 1814 | 1760 | 0 | 1 | 0 | 244 |
| Foreign Startup | 709 | 180 | 379 | 511 | 3 | 564 |
| Academia | 1938 | 14 | 0 | 0 | 0 | 0 |

המספרים בעמודות השדות מבוססים על COUNT(column), כלומר לא NULL בלבד, לא הוכחת תקינות. קיימים גם Accelerator, Corporate Accelerator, Community, Entrepreneurship Program, Government, Stock Exchange, Other וסוגים נוספים. תחום שאלות הליבה הוא Startup; Foreign Startup נפרד; אין לסנן משקיע לפי type בעת מדידת השתתפות. stage מאוכלס בכל 15,772 סטארטאפים; founded_year ב-15,517. publicly_raised ו-raised מאוכלסים כל אחד ב-15,769; משמעותם ויחידותיהם לא אומתו. investment_lower_amount מאוכלס ב-637 משקיעים בלבד; investment_upper_amount ב-597 משקיעים וגם במספר ישויות אחרות. שאלה 2.3 היא בדיקת מבנה, לא פרשנות מנדט. country אינו מדד מיקום מאומת; תעסוקה אינה בהכרח בישראל או בעולם לפי שם השדה. אין להשתמש ב-employees_overall_exact כתחליף ל-employees_exact לסטארטאפים. sector הוא תווית כפי שנשמרה; אין להסיק שקילות ל-primary_sector_key או סיווגים אחרים. יתר כללי השדות שאינם גיוסים/תאריכים נשמרו ממילון v0.1.

## 2. מודל הגיוסים העדכני

| תפקיד | טבלה ושדה |
|---|---|
| אירוע גיוס | BaseEvent; event_type = 'FundingRoundEvent' |
| מזהה אירוע | BaseEvent.id |
| מקבל | BaseEvent.company_key → New_Company.id |
| סכום אירוע | BaseEvent.amount_amount |
| סוג | BaseEvent.funding_type_funding_type |
| תאריך | BaseEvent.date |
| השתתפות משקיע | BaseEvent_investors.origin_entity_id → BaseEvent.id |
| מזהה משקיע | BaseEvent_investors.investors_entity_entity_key → New_Company.id |

המשתמש הבהיר שגיוסים נמצאים ב-BaseEvent. בטבלה הישנה New_Funding_Round יש 11,716 רשומות; התאריך המאוחר ביותר שפוענח היה 2022-12-01, ללא 2024–2025. אין FK ישיר מאומת בין המודלים; אין לאחד אותם. BaseEvent כולל אירועים אחרים, לרבות GrantEvent, ולכן סינון FundingRoundEvent חובה גם במסלול המשקיעים. סוגי FundingRoundEvent כוללים חוב וסוגי מימון נוספים; אין להסיק equity בלבד או להגדיר Public/Private ללא החלטה עסקית.

במיפוי קודם תועדו 15,963 FundingRoundEvent, 37,408 אירועים מכל הסוגים, ו-32,988 השתתפויות ב-BaseEvent_investors (32,967 ב-FundingRoundEvent). התאמות ל-BaseEvent.id נמצאו בכל 32,988 ההשתתפויות. קיימות הפניות חסרות למשקיעים ומספר צמדים חוזרים עם ערכים שונים; לצורך ספירת השתתפות בלבד מגדירים צמד אירוע–משקיע ייחודי. אין למחוק רשומות מקור או לסכם סכומי אירועים לאחר fan-out. לא נבדקו מחדש ספירות הקשרים.

## 3. תקופות ותאריכים

| שנה | אירועי FundingRoundEvent לפי קידומת date | כתבות לפי קידומת news_date |
|---|---:|---:|
| 2020 | 1180 | 6705 |
| 2021 | 1479 | 5958 |
| 2022 | 1310 | 6107 |
| 2023 | 964 | 10884 |
| 2024 | 1081 | 13271 |
| 2025 | 981 | 16048 |
| 2026 | 301 | 10219 |

ספירות לפי קידומת שנה במקור, לפני סינון סטארטאפים וללא פענוח מלא. אין הוכחה לכיסוי מלא של 2026 או דיוק יומי. BaseEvent.date בדגימה: 2021-05-01, 2023-11-01, 2025-10-01 ועוד; כל עשרת הערכים היו ביום הראשון בחודש. News.news_date בדגימה: 2000-09-19T00:00:00 ועוד תשעה ערכים דומים. לטיפול בתאריך משתמשים ב-SAFE.PARSE_DATE לאחר אימות YYYY-MM-DD, ולכתבה באימות פורמט ISO ופענוח רכיב התאריך. אין להציג הפרשי ימים כמשך מדויק בין עסקאות. 18.10 משתמשת בחודשים סביב אירוע, 18.11 אינה נדרשת לשנת המשך 2026.

**פרק 3:** שדות BaseEvent.date, News.news_date, News.news_summary, News.news_description, New_Company.homepage ו-New_Company.email_domain אומתו בסכמה כ-STRING. 3.2 בודקת המרת תאריך בטוחה; 3.3 מחלצת רכיבי זמן; 3.4 מודדת מרחק בחודשי לוח שנה עד דצמבר 2025 ולא משך מדויק בימים. 3.5 משתמשת בשם מארח ASCII לפי כלל התרגיל; אין להסיק זהות חברות או תקינות DNS. לא אומתה התפלגות כתובות או טקסטים ולא זוהה שדה טקסט עם משמעות מספרית מאומתת לתרגול המרה למספר.

## 4. חדשות

CompanyNews.company_id → New_Company.id; CompanyNews.news_id → News.id; News.news_date לתאריך. News.id הוא המפתח הייחודי, לא News.news_id. New_Company_news הוא מודל מקביל ללא מזהה כתבה משותף מאומת; בשאלה 9.4 משווים צמד חברה–URL לאחר TRIM, לא זהות ודאית. כתבה נספרת פעם אחת לכל חברה לפי צמד מזהים במסלול הראשי.

## 5. בדיקות השלמה (לא הורצו במסגרת העדכון)

אין צורך להמתין להשלמת כל הבדיקות כדי להתחיל בתרגול שאלות שאינן תלויות בהן. יש לאמת לפי הצורך את תקינות התאריכים וכיסוי שנת 2025 בקרב סטארטאפים מזוהים, ויחידות/הגדרות raised, publicly_raised, employees_exact ומשמעות סקטור. אין להסיק התפלגות מתוצאות LIMIT. להלן בדיקה ממוקדת אפשרית:

```sql
WITH funding AS (
  SELECT e.id, c.type, SAFE.PARSE_DATE('%Y-%m-%d', TRIM(e.date)) AS d,
         e.amount_amount
  FROM `fdb.BaseEvent` e
  LEFT JOIN `fdb.New_Company` c ON e.company_key = c.id
  WHERE e.event_type = 'FundingRoundEvent'
)
SELECT type, COUNT(*) AS rounds,
       COUNTIF(d IS NULL) AS unparsed_dates,
       COUNTIF(EXTRACT(DAY FROM d)=1) AS first_day_dates,
       COUNTIF(EXTRACT(YEAR FROM d)=2025) AS rounds_2025,
       COUNTIF(EXTRACT(YEAR FROM d)=2025 AND amount_amount IS NOT NULL) AS known_amount_2025
FROM funding
GROUP BY type;
```

## 6. התאמה לגרסה 1.0

הביקורת הפדגוגית המלאה ומפת ההמרה של המאגר (104 שאלות לאחר עדכוני פרקים 2–3) נמצאות ב[מסמך הביקורת](fdb-business-questions-v1.0-review.md). מקור הגיוסים והקשרים לא השתנו מ-v0.9. שאלות על כיסוי ומדדי שדה נבדקות רק בתוך אוכלוסייתן; תרגיל 6.4 סופר מזהי מקבלים גולמיים כדי שלא לדרוש JOIN לפני פרק 7. שאלת החלון הקלנדרי 17.3 מבוססת חודשים ולא דיוק יומי. כל נתוני הספירה ההיסטוריים לעיל נשמרו כפי שהועברו; לא הורצו שאילתות חדשות. ראו [מילון v0.2](fdb-practice-data-dictionary-v0.2.md) לביקורת ההיסטורית לפי מספרי v0.9.
