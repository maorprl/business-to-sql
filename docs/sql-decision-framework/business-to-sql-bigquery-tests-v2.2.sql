-- GoogleSQL | v2.2 | Cases 07, 20, 21
-- Run this complete script in the BigQuery SQL editor.
-- Only temporary tables are created. No FDB data is accessed.
-- Expected values are defined independently before actual queries.

CREATE TEMP TABLE test_companies (
  id STRING, sector STRING, employees INT64
);
INSERT INTO test_companies VALUES
  ('A','Cyber',100), ('B','Cyber',80), ('C','Cyber',80),
  ('D','Cyber',80), ('E','Fintech',40), ('F','Fintech',20);

CREATE TEMP TABLE test_funding (
  id INT64, startup STRING, dt DATE, amount INT64
);
INSERT INTO test_funding VALUES
  (1,'A',DATE '2025-01-10',10), (2,'A',DATE '2025-03-10',20),
  (3,'B',DATE '2024-12-10',30), (4,'E',DATE '2025-03-10',40),
  (5,'E',DATE '2025-03-10',50), (6,NULL,DATE '2025-03-20',7);

-- Expectations: 07, all companies in denominator.
CREATE TEMP TABLE expected_07 (sector STRING, qualified INT64, total INT64, pct FLOAT64);
INSERT INTO expected_07 VALUES ('Cyber',4,4,100.0), ('Fintech',0,2,0.0);

-- Expectations: 20, funding assigned to a sector only.
-- Cyber 60, Fintech 90, denominator 150; orphan funding excluded.
CREATE TEMP TABLE expected_20 (sector STRING, pct FLOAT64);
INSERT INTO expected_20 VALUES ('Cyber',40.0), ('Fintech',60.0);

-- Expectations: 21, all dated funding, including startup IS NULL.
-- Comparison is restricted to Jan-Mar reporting window; January has no predecessor.
-- February has known zero activity in this complete synthetic sample.
CREATE TEMP TABLE expected_21 (m DATE, total INT64, previous INT64, pct FLOAT64);
INSERT INTO expected_21 VALUES
  (DATE '2025-01-01',10,NULL,NULL),
  (DATE '2025-02-01',0,10,-100.0),
  (DATE '2025-03-01',117,0,NULL);

-- Actual 07: native COUNTIF + SAFE_DIVIDE.
CREATE TEMP TABLE actual_07 AS
SELECT sector,
       COUNTIF(employees >= 50) AS qualified,
       COUNT(*) AS total,
       100.0 * SAFE_DIVIDE(COUNTIF(employees >= 50), COUNT(*)) AS pct
FROM test_companies
GROUP BY sector;

-- Actual 20: native SAFE_DIVIDE + aggregation followed by a window.
CREATE TEMP TABLE actual_20 AS
SELECT c.sector,
       ROUND(100.0 * SAFE_DIVIDE(SUM(f.amount), SUM(SUM(f.amount)) OVER()),2) AS pct
FROM test_companies c
JOIN test_funding f ON c.id = f.startup
GROUP BY c.sector;

-- Actual 21: native DATE_TRUNC + SAFE_DIVIDE, all funding included.
CREATE TEMP TABLE actual_21 AS
WITH months AS (
  SELECT m FROM UNNEST(GENERATE_DATE_ARRAY(DATE '2025-01-01', DATE '2025-03-01', INTERVAL 1 MONTH)) AS m
), monthly AS (
  SELECT DATE_TRUNC(dt, MONTH) AS m, SUM(amount) AS total
  FROM test_funding
  WHERE dt >= DATE '2025-01-01' AND dt < DATE '2025-04-01'
  GROUP BY m
), filled AS (
  SELECT months.m, COALESCE(monthly.total, 0) AS total
  FROM months LEFT JOIN monthly USING (m)
), prev AS (
  SELECT m, total, LAG(total) OVER(ORDER BY m) AS previous
  FROM filled
)
SELECT m, total, previous,
       ROUND(100.0 * SAFE_DIVIDE(total - previous, previous), 2) AS pct
FROM prev;

-- Compare complete, ordered rows, including NULLs and duplicate counts.
-- Both sides have the same declared column names and types.
ASSERT (
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM actual_07 t) =
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM expected_07 t)
) AS '07: COUNTIF / SAFE_DIVIDE mismatch';

ASSERT (
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM actual_20 t) =
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM expected_20 t)
) AS '20: sector share mismatch';

ASSERT (
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY m)) FROM actual_21 t) =
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY m)) FROM expected_21 t)
) AS '21: calendar month / orphan funding mismatch';

-- Additional explicit edge checks.
ASSERT SAFE_DIVIDE(117,0) IS NULL AS 'SAFE_DIVIDE: zero denominator';
ASSERT DATE_TRUNC(DATE '2025-03-20', MONTH) = DATE '2025-03-01' AS 'DATE_TRUNC: month start';

-- Separate expected and actual results, returned only if all assertions pass.
SELECT '07' AS test_id, 'PASS' AS status,
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM expected_07 t) AS expected,
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM actual_07 t) AS actual
UNION ALL
SELECT '20','PASS',
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM expected_20 t),
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY sector)) FROM actual_20 t)
UNION ALL
SELECT '21','PASS',
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY m)) FROM expected_21 t),
  (SELECT TO_JSON_STRING(ARRAY_AGG(t ORDER BY m)) FROM actual_21 t)
ORDER BY test_id;
