"""Focused SQL equivalence and counterexamples for A01/A12/A14/A17/A18/A20/A21/A22."""
import sqlite3
c = sqlite3.connect(':memory:')
c.executescript('''
CREATE TABLE customers(id INTEGER PRIMARY KEY, country TEXT NOT NULL);
INSERT INTO customers VALUES(1,'IL'),(2,'IL'),(3,'US'),(4,'US'),(5,'DE');
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer_id INT, paid INT);
INSERT INTO orders VALUES(10,1,1),(11,1,0),(12,1,1),(13,3,0),(14,NULL,1),(15,99,1);
CREATE TABLE profiles(customer_id INTEGER UNIQUE, label TEXT);
INSERT INTO profiles VALUES(1,'one'),(3,NULL);
CREATE TABLE employees(id INTEGER PRIMARY KEY, dept TEXT NOT NULL, salary INT, active INT);
INSERT INTO employees VALUES(1,'A',100,1),(2,'A',NULL,0),(3,'B',150,1),(4,'B',50,0),(5,'C',150,1),(6,'C',0,0);
CREATE TABLE months(m INTEGER PRIMARY KEY, amount INT);
INSERT INTO months VALUES(1,10),(2,20),(4,40),(5,50);
CREATE TABLE sales(region TEXT, product TEXT, amount INT);
INSERT INTO sales VALUES('N','a',5),('N','b',7),('S','a',3),(NULL,'a',2);
''')
passed = 0
def q(sql): return c.execute(sql).fetchall()
def check(name, actual, expected):
    global passed
    assert actual == expected, (name, actual, expected)
    passed += 1
    print('PASS', name)
check('A01 LEFT JOIN vs scalar', q('SELECT c.id,p.label FROM customers c LEFT JOIN profiles p ON p.customer_id=c.id ORDER BY c.id'), q('SELECT c.id,(SELECT p.label FROM profiles p WHERE p.customer_id=c.id) FROM customers c ORDER BY c.id'))
check('A01 inner loses base', q('SELECT c.id FROM customers c JOIN profiles p ON p.customer_id=c.id ORDER BY c.id'), [(1,),(3,)])
check('A12 UNION ALL fallback preserves subtotal identity', q("SELECT level,region,product,total FROM (SELECT 0 level,region,product,SUM(amount) total FROM sales GROUP BY region,product UNION ALL SELECT 1,region,NULL,SUM(amount) FROM sales GROUP BY region UNION ALL SELECT 2,NULL,NULL,SUM(amount) FROM sales) ORDER BY level,region,product"), [(0,None,'a',2),(0,'N','a',5),(0,'N','b',7),(0,'S','a',3),(1,None,None,2),(1,'N',None,12),(1,'S',None,3),(2,None,None,17)])
check('A14 ON vs prefilter', q('SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN orders o ON o.customer_id=c.id AND o.paid=1 GROUP BY c.id ORDER BY c.id'), q('SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN (SELECT * FROM orders WHERE paid=1) o ON o.customer_id=c.id GROUP BY c.id ORDER BY c.id'))
check('A14 WHERE loses base', q('SELECT c.id FROM customers c LEFT JOIN orders o ON o.customer_id=c.id WHERE o.paid=1 GROUP BY c.id'), [(1,)])
check('A17 overall scalar comparison', q('SELECT id FROM employees WHERE active=1 AND salary>(SELECT AVG(salary) FROM employees) ORDER BY id'), [(1,),(3,),(5,)])
check('A17 grouped window before output filter', q('SELECT id,avg_salary FROM (SELECT id,active,salary,AVG(salary) OVER(PARTITION BY dept) avg_salary FROM employees) WHERE active=1 AND salary>avg_salary ORDER BY id'), [(3,100.0),(5,75.0)])
check('A17 early filter alters population', q('SELECT id FROM (SELECT id,salary,AVG(salary) OVER(PARTITION BY dept) a FROM employees WHERE active=1) WHERE salary>a'), [])
check('A18 global rank includes ties', q('SELECT id FROM (SELECT id,RANK() OVER(ORDER BY salary DESC) r FROM employees WHERE salary IS NOT NULL) WHERE r<=1 ORDER BY id'), [(3,),(5,)])
check('A18 per group row_number exactly one', q('SELECT id FROM (SELECT id,ROW_NUMBER() OVER(PARTITION BY dept ORDER BY salary DESC,id) r FROM employees WHERE salary IS NOT NULL) WHERE r=1 ORDER BY id'), [(1,),(3,),(5,)])
check('A20 exact previous period uses key', q('SELECT a.m,b.amount FROM months a LEFT JOIN months b ON b.m=a.m-1 ORDER BY a.m'), [(1,None),(2,10),(4,None),(5,40)])
check('A20 LAG is not exact previous period with gaps', q('SELECT m,LAG(amount) OVER(ORDER BY m) FROM months ORDER BY m'), [(1,None),(2,10),(4,20),(5,40)])
check('A20 RANGE time vs ROWS', q('SELECT m,SUM(amount) OVER(ORDER BY m RANGE BETWEEN 1 PRECEDING AND CURRENT ROW) FROM months ORDER BY m'), [(1,10),(2,30),(4,40),(5,90)])
check('A21 safe single-block ratio equals two levels', q('SELECT c.country,1.0*COUNT(o.id)/COUNT(DISTINCT c.id) FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.country ORDER BY c.country'), q('WITH a AS (SELECT c.id,c.country,COUNT(o.id) n FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.id,c.country) SELECT country,AVG(n) FROM a GROUP BY country ORDER BY country'))
check('A21 COUNT(*) violates zero-activity', q('SELECT c.country,1.0*COUNT(*)/COUNT(DISTINCT c.id) FROM customers c LEFT JOIN orders o ON o.customer_id=c.id GROUP BY c.country ORDER BY c.country'), [('DE',1.0),('IL',2.0),('US',1.0)])
check('A22 narrow output independent scalar equals deferred window', q("SELECT dept,1.0*SUM(salary)/NULLIF((SELECT SUM(salary) FROM employees),0) FROM employees WHERE dept='A' GROUP BY dept"), q("SELECT dept,share FROM (SELECT dept,1.0*SUM(salary)/NULLIF(SUM(SUM(salary)) OVER(),0) share FROM employees GROUP BY dept) WHERE dept='A'"))
check('A22 same-grain conditional ratio preserves denominator', q('SELECT 1.0*SUM(CASE WHEN active=1 THEN salary END)/NULLIF(SUM(salary),0) FROM employees'), [(400/450,)])
print(f'{passed}/{passed} PASS; SQLite {sqlite3.sqlite_version}')
