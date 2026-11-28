"""F5 query structure: executable SQLite fixtures; counterexamples assert actual behavior."""
import sqlite3
from collections import Counter

db=sqlite3.connect(':memory:')
db.executescript('''
CREATE TABLE employees(id INTEGER PRIMARY KEY, dept TEXT, salary INTEGER);
INSERT INTO employees VALUES (1,'A',10),(2,'A',20),(3,'B',30),(4,'B',50),(5,'C',NULL);
CREATE TABLE customers(id INTEGER PRIMARY KEY, country TEXT);
INSERT INTO customers VALUES (1,'IL'),(2,'IL'),(3,'US'),(4,'US');
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer INTEGER, amount INTEGER);
INSERT INTO orders VALUES (1,1,20),(2,1,40),(3,2,30),(4,3,100);
CREATE TABLE items(id INTEGER PRIMARY KEY, oid INTEGER, amount INTEGER);
INSERT INTO items VALUES (1,1,10),(2,1,10),(3,2,40),(4,3,30),(5,4,100);
CREATE TABLE payments(id INTEGER PRIMARY KEY, oid INTEGER, amount INTEGER);
INSERT INTO payments VALUES (1,1,5),(2,1,15),(3,2,40),(4,4,100);
''')
passed=0

def check(name, sql, expected):
    global passed
    result=db.execute(sql).fetchall()
    assert Counter(result)==Counter(expected), (name,result,expected)
    passed+=1
    print('PASS',name)

def error(name,sql):
    global passed
    try: db.execute(sql).fetchall()
    except sqlite3.OperationalError:
        passed+=1; print('PASS',name); return
    raise AssertionError(name)

check('01 direct aggregation','SELECT dept,SUM(salary) FROM employees GROUP BY dept',[('A',30),('B',80),('C',None)])
check('02 direct row filter','SELECT id FROM employees WHERE salary>20',[(3,),(4,)])
check('03 independent scalar','SELECT id FROM employees WHERE salary>(SELECT AVG(salary) FROM employees)',[(3,),(4,)])
check('04 independent scalar empty','SELECT (SELECT salary FROM employees WHERE id=99)',[(None,)])
check('05 correlated aggregate','SELECT e.id FROM employees e WHERE e.salary>(SELECT AVG(x.salary) FROM employees x WHERE x.dept=e.dept)',[(2,),(4,)])
check('06 correlated exists','SELECT c.id FROM customers c WHERE EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id)',[(1,),(2,),(3,)])
check('07 correlated not exists','SELECT c.id FROM customers c WHERE NOT EXISTS(SELECT 1 FROM orders o WHERE o.customer=c.id)',[(4,)])
check('08 scalar multiple rows counterexample SQLite silently picks one','SELECT (SELECT salary FROM employees WHERE dept=\'A\' ORDER BY id)',[(10,)])
check('09 scalar cardinality diagnostic','SELECT dept,COUNT(*) FROM employees GROUP BY dept HAVING COUNT(*)>1',[('A',2),('B',2)])
check('10 derived table aggregate','SELECT AVG(n) FROM (SELECT COUNT(*) n FROM orders GROUP BY customer)',[(4/3,)])
check('11 CTE equivalent','WITH counts AS (SELECT COUNT(*) n FROM orders GROUP BY customer) SELECT AVG(n) FROM counts',[(4/3,)])
error('12 nested aggregate same block invalid','SELECT AVG(COUNT(*)) FROM orders GROUP BY customer')
check('13 all customers average by country','WITH counts AS (SELECT c.id,c.country,COUNT(o.id) n FROM customers c LEFT JOIN orders o ON o.customer=c.id GROUP BY c.id,c.country) SELECT country,AVG(n) FROM counts GROUP BY country',[('IL',1.5),('US',0.5)])
check('14 omission of zero customers counterexample','WITH counts AS (SELECT c.id,c.country,COUNT(o.id) n FROM customers c JOIN orders o ON o.customer=c.id GROUP BY c.id,c.country) SELECT country,AVG(n) FROM counts GROUP BY country',[('IL',1.5),('US',1.0)])
check('15 window after aggregate same block','SELECT dept,SUM(salary),SUM(SUM(salary)) OVER() FROM employees GROUP BY dept',[('A',30,110),('B',80,110),('C',None,110)])
check('16 window filter CTE','WITH r AS (SELECT id,ROW_NUMBER() OVER(PARTITION BY dept ORDER BY salary DESC,id) rn FROM employees) SELECT id FROM r WHERE rn=1',[(2,),(4,),(5,)])
check('17 window filter derived','SELECT id FROM (SELECT id,ROW_NUMBER() OVER(PARTITION BY dept ORDER BY salary DESC,id) rn FROM employees) WHERE rn=1',[(2,),(4,),(5,)])
error('18 window in WHERE invalid','SELECT id FROM employees WHERE ROW_NUMBER() OVER(ORDER BY id)=1')
check('19 early filter changes context counterexample','SELECT id,AVG(salary) OVER(PARTITION BY dept) FROM employees WHERE id=2',[(2,20.)])
check('20 late filter preserves context','WITH x AS (SELECT id,AVG(salary) OVER(PARTITION BY dept) a FROM employees) SELECT id,a FROM x WHERE id=2',[(2,15.)])
check('21 parallel preaggregation','WITH i AS (SELECT oid,COUNT(*) n FROM items GROUP BY oid),p AS (SELECT oid,SUM(amount) paid FROM payments GROUP BY oid) SELECT o.id,COALESCE(i.n,0),COALESCE(p.paid,0) FROM orders o LEFT JOIN i ON i.oid=o.id LEFT JOIN p ON p.oid=o.id',[(1,2,20),(2,1,40),(3,1,0),(4,1,100)])
check('22 direct join fanout counterexample','SELECT COUNT(i.id),SUM(p.amount) FROM orders o JOIN items i ON i.oid=o.id JOIN payments p ON p.oid=o.id WHERE o.id=1',[(4,40)])
check('23 reusable CTE two logical consumers','WITH totals AS (SELECT customer,SUM(amount) total FROM orders GROUP BY customer) SELECT customer,total,(SELECT MAX(total) FROM totals) FROM totals',[(1,60,100),(2,30,100),(3,100,100)])
check('24 dependent CTE chain','WITH totals AS (SELECT customer,SUM(amount) total FROM orders GROUP BY customer),above AS (SELECT customer,total FROM totals WHERE total>50) SELECT COUNT(*) FROM above',[(2,)])
check('25 correlated versus join aggregate','WITH a AS (SELECT dept,AVG(salary) avg_s FROM employees GROUP BY dept) SELECT e.id FROM employees e JOIN a ON e.dept=a.dept WHERE e.salary>a.avg_s',[(2,),(4,)])
check('26 derived column reused in outer block','SELECT id,annual FROM (SELECT id,salary*12 annual FROM employees) WHERE annual>300',[(3,360),(4,600)])
check('27 filter aggregate HAVING no extra block','SELECT dept,COUNT(*) FROM employees GROUP BY dept HAVING COUNT(*)>1',[('A',2),('B',2)])
check('28 independent parallel scalar aggregates single block','SELECT (SELECT COUNT(*) FROM items),(SELECT SUM(amount) FROM payments)',[(5,160)])
check('29 bounded recursive generation (limited scope)','WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<4) SELECT n FROM seq',[(1,),(2,),(3,),(4,)])
check('30 outer filter after limit is distinct from early filter','SELECT id FROM (SELECT id,customer,amount FROM orders ORDER BY amount DESC,id LIMIT 2) WHERE customer=1',[(2,)])
check('31 early filter before limit counterexample','SELECT id FROM orders WHERE customer=1 ORDER BY amount DESC,id LIMIT 2',[(1,),(2,)])
check('32 window avoids correlation for same population','SELECT id FROM (SELECT id,salary,AVG(salary) OVER(PARTITION BY dept) a FROM employees) WHERE salary>a',[(2,),(4,)])
print(f'{passed}/32 PASS | SQLite {sqlite3.sqlite_version}')
