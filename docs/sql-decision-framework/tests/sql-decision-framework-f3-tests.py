"""F3 SQL tests: run with python sql-decision-framework-f3-tests.py.
PASS for a counterexample means the expected undesirable result was reproduced.
"""
import sqlite3
from collections import Counter

conn = sqlite3.connect(':memory:')
conn.executescript('''
CREATE TABLE employees(id INT PRIMARY KEY, dept TEXT, salary INT, active INT);
INSERT INTO employees VALUES (1,'S',10,1),(2,'S',20,1),(3,'S',30,0),(4,'F',15,1),(5,'F',15,1),(6,'F',NULL,1),(7,'X',40,0);
CREATE TABLE customers(id INT PRIMARY KEY);
INSERT INTO customers VALUES (1),(2),(3),(4);
CREATE TABLE orders(id INT PRIMARY KEY, customer INT, yr INT, amount INT, status TEXT);
INSERT INTO orders VALUES (11,1,2025,100,'paid'),(12,1,2024,50,'paid'),(13,1,2025,20,'cancelled'),(14,2,2024,80,'paid'),(15,3,2025,NULL,'paid'),(16,NULL,2025,10,'paid');
CREATE TABLE products(id INT PRIMARY KEY);
INSERT INTO products VALUES (1),(2),(3);
CREATE TABLE purchases(customer INT, product INT);
INSERT INTO purchases VALUES (1,1),(1,2),(1,3),(1,3),(2,1),(2,2),(3,NULL);
CREATE TABLE scores(id INT PRIMARY KEY, category TEXT, score INT);
INSERT INTO scores VALUES (1,'A',100),(2,'A',90),(3,'A',90),(4,'A',80),(5,'B',50),(6,'B',50),(7,'B',40),(8,'B',NULL);
''')
checks=[]
def check(name, sql, expected, ordered=False):
    actual=conn.execute(sql).fetchall()
    assert (actual==expected if ordered else Counter(actual)==Counter(expected)), (name, actual, expected)
    checks.append(name)
    print(f'PASS {len(checks):02d}: {name}')

check('row predicate', 'SELECT id FROM employees WHERE salary>20', [(3,),(7,)])
check('NULL unknown excluded', 'SELECT id FROM employees WHERE NOT(salary>20)', [(1,),(2,),(4,),(5,)])
check('explicit NULL inclusion', 'SELECT id FROM employees WHERE salary<=20 OR salary IS NULL', [(1,),(2,),(4,),(5,),(6,)])
check('NULL equality counterexample', 'SELECT id FROM employees WHERE salary=NULL', [])
check('logical grouping', "SELECT id FROM employees WHERE active=1 AND (dept='S' OR salary=40)", [(1,),(2,)])
check('precedence counterexample', "SELECT id FROM employees WHERE active=1 AND dept='S' OR salary=40", [(1,),(2,),(7,)])
check('group predicate', 'SELECT dept,COUNT(*) FROM employees GROUP BY dept HAVING COUNT(*)>=3', [('S',3),('F',3)])
check('row before group', 'SELECT dept,COUNT(*) FROM employees WHERE active=1 GROUP BY dept HAVING COUNT(*)>=3', [('F',3)])
check('aggregate on group', 'SELECT dept FROM employees GROUP BY dept HAVING AVG(salary)>15', [('S',),('X',)])
check('derived global comparator', 'SELECT id FROM employees WHERE salary>(SELECT AVG(salary) FROM employees)', [(3,),(7,)])
check('derived correlated comparator', 'SELECT e.id FROM employees e WHERE e.salary>(SELECT AVG(x.salary) FROM employees x WHERE x.dept=e.dept)', [(3,)])
check('window result filter', 'WITH x AS (SELECT id,salary,AVG(salary) OVER(PARTITION BY dept) a FROM employees) SELECT id FROM x WHERE salary>a', [(3,)])
check('output filter after all-row benchmark', 'WITH x AS (SELECT *,AVG(salary) OVER(PARTITION BY dept) a FROM employees) SELECT id FROM x WHERE active=1 AND salary>a', [])
check('premature filter counterexample', 'WITH x AS (SELECT *,AVG(salary) OVER(PARTITION BY dept) a FROM employees WHERE active=1) SELECT id FROM x WHERE salary>a', [(2,)])
check('existence preserves base', 'SELECT c.id FROM customers c WHERE EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id)', [(1,),(2,),(3,)])
check('absence', 'SELECT c.id FROM customers c WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id)', [(4,)])
check('NOT IN NULL counterexample', 'SELECT id FROM customers WHERE id NOT IN (SELECT customer FROM orders)', [])
check('all required values', 'SELECT c.id FROM customers c WHERE NOT EXISTS(SELECT 1 FROM products p WHERE NOT EXISTS(SELECT 1 FROM purchases b WHERE b.customer=c.id AND b.product=p.id))', [(1,)])
check('duplicates cannot prove completeness', 'SELECT customer FROM purchases GROUP BY customer HAVING COUNT(*)>=3', [(1,)])
# A stronger negative case: duplicate purchases of only one of two required products.
check('all required duplicate trap', 'WITH req(p) AS (VALUES(1),(2)), b(c,p) AS (VALUES(1,1),(1,1),(2,1),(2,2)) SELECT c FROM b GROUP BY c HAVING COUNT(*)=(SELECT COUNT(*) FROM req)', [(1,),(2,)])
check('empty required set vacuous truth', 'SELECT c.id FROM customers c WHERE NOT EXISTS(SELECT 1 FROM products p WHERE p.id<0 AND NOT EXISTS(SELECT 1 FROM purchases b WHERE b.customer=c.id AND b.product=p.id))', [(1,),(2,),(3,),(4,)])
check('classification ordered branches', "SELECT id,CASE WHEN salary>=30 THEN 'high' WHEN salary>=15 THEN 'mid' WHEN salary IS NULL THEN 'unknown' ELSE 'low' END FROM employees", [(1,'low'),(2,'mid'),(3,'high'),(4,'mid'),(5,'mid'),(6,'unknown'),(7,'high')])
check('overlap wrong priority', "SELECT CASE WHEN salary>=15 THEN 'mid' WHEN salary>=30 THEN 'high' END FROM employees WHERE id=3", [('mid',)])
check('conditional counts keep base', 'SELECT c.id,COUNT(o.id),COUNT(CASE WHEN o.yr=2025 THEN o.id END) FROM customers c LEFT JOIN orders o ON c.id=o.customer GROUP BY c.id', [(1,3,2),(2,1,0),(3,1,1),(4,0,0)])
check('conditional count ELSE 0 counterexample', 'SELECT COUNT(CASE WHEN yr=2025 THEN 1 ELSE 0 END) FROM orders WHERE customer=1', [(3,)])
check('conditional sum NULL vs zero', 'SELECT SUM(CASE WHEN yr=2025 THEN amount END), SUM(CASE WHEN yr=2025 THEN amount ELSE 0 END) FROM orders WHERE customer=2', [(None,0)])
check('filter clause agrees with case count', 'SELECT COUNT(*) FILTER(WHERE yr=2025) FROM orders WHERE customer=1', [(2,)])
check('join ON preserves population', 'SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN orders o ON o.customer=c.id AND o.yr=2025 GROUP BY c.id', [(1,2),(2,0),(3,1),(4,0)])
check('join WHERE counterexample', 'SELECT c.id,COUNT(o.id) FROM customers c LEFT JOIN orders o ON o.customer=c.id WHERE o.yr=2025 GROUP BY c.id', [(1,2),(3,1)])
check('top N global total order', 'SELECT id FROM scores WHERE score IS NOT NULL ORDER BY score DESC,id LIMIT 2', [(1,),(2,)],True)
check('top N per group exact', 'WITH x AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY category ORDER BY score DESC,id) r FROM scores WHERE score IS NOT NULL) SELECT id FROM x WHERE r<=2', [(1,),(2,),(5,),(6,)])
check('top N with boundary ties', 'WITH x AS (SELECT *,RANK() OVER(PARTITION BY category ORDER BY score DESC) r FROM scores WHERE score IS NOT NULL) SELECT id FROM x WHERE r<=2', [(1,),(2,),(3,),(5,),(6,)])
check('top N distinct score levels', 'WITH x AS (SELECT *,DENSE_RANK() OVER(PARTITION BY category ORDER BY score DESC) r FROM scores WHERE score IS NOT NULL) SELECT id FROM x WHERE r<=2', [(1,),(2,),(3,),(5,),(6,),(7,)])
check('OFFSET deterministic page', 'SELECT id FROM scores WHERE score IS NOT NULL ORDER BY score DESC,id LIMIT 2 OFFSET 2', [(3,),(4,)],True)
check('NULL matching policy', 'SELECT e.id FROM employees e WHERE EXISTS(SELECT 1 FROM employees x WHERE x.id=6 AND x.salary IS e.salary)', [(6,)])
print(f'{len(checks)}/{len(checks)} PASS — SQLite {sqlite3.sqlite_version}')
