"""Reproducible F1 SQL semantics checks; Python standard library only."""
import sqlite3
from collections import Counter
c=sqlite3.connect(':memory:')
c.executescript('''
CREATE TABLE customers(id INTEGER PRIMARY KEY, name TEXT);
INSERT INTO customers VALUES(1,'A'),(2,'B'),(3,'C');
CREATE TABLE orders(id INTEGER PRIMARY KEY, customer_id INT, amount INT);
INSERT INTO orders VALUES(10,1,100),(11,1,200),(12,2,50),(13,9,70);
CREATE TABLE payments(id INT, order_id INT, amount INT);
INSERT INTO payments VALUES(1,10,40),(2,10,60),(3,11,200);
CREATE TABLE items(id INT, order_id INT);
INSERT INTO items VALUES(1,10),(2,10),(3,11);
CREATE TABLE a(k INT, name TEXT); INSERT INTO a VALUES(1,'A'),(1,'A'),(2,'B'),(3,'C'),(NULL,'U');
CREATE TABLE b(k INT, name TEXT); INSERT INTO b VALUES(1,'A'),(1,'A'),(2,'Other'),(4,'D'),(NULL,'U');
CREATE TABLE products(id INT); INSERT INTO products VALUES(1),(2),(3);
CREATE TABLE countries(code TEXT); INSERT INTO countries VALUES('IL'),('DE');
CREATE TABLE sales(d INT, amount INT); INSERT INTO sales VALUES(1,10),(3,30);
CREATE TABLE employees(id INT, manager_id INT, salary INT); INSERT INTO employees VALUES(1,NULL,100),(2,1,120),(3,1,80);
''')
tests=[]
def check(id,description,sql,expected):
    try:
        actual=c.execute(sql).fetchall(); ok=Counter(actual)==Counter(expected); detail=repr(actual)
    except Exception as exc: ok=False; detail=str(exc)
    tests.append((id,description,'PASS' if ok else 'FAIL',detail,sql,repr(expected)))
check('T01','P01 direct access','SELECT id FROM customers',[(1,),(2,),(3,)])
check('T02','P02 inner match','SELECT c.id,o.id FROM customers c JOIN orders o ON c.id=o.customer_id',[(1,10),(1,11),(2,12)])
check('T03','P02 left preserve','SELECT c.id,o.id FROM customers c LEFT JOIN orders o ON c.id=o.customer_id',[(1,10),(1,11),(2,12),(3,None)])
check('T04','P02 right preserve','SELECT c.id,o.id FROM customers c RIGHT JOIN orders o ON c.id=o.customer_id',[(1,10),(1,11),(2,12),(None,13)])
check('T05','P02 full preserve','SELECT c.id,o.id FROM customers c FULL OUTER JOIN orders o ON c.id=o.customer_id',[(1,10),(1,11),(2,12),(3,None),(None,13)])
check('T06','P02 scalar unique lookup','SELECT o.id,(SELECT c.name FROM customers c WHERE c.id=o.customer_id) FROM orders o',[(10,'A'),(11,'A'),(12,'B'),(13,None)])
check('T07','P02 scalar multiple rows: SQLite silently returns one (unsafe)','SELECT (SELECT id FROM orders WHERE customer_id=1 ORDER BY id)',[(10,)])
check('T08','P02 fan-out counterexample','SELECT COUNT(i.id),SUM(p.amount) FROM items i JOIN payments p ON i.order_id=p.order_id WHERE i.order_id=10',[(4,200)])
check('T09','P02 preaggregate each child','WITH i AS (SELECT order_id,COUNT(*) n FROM items GROUP BY order_id),p AS (SELECT order_id,SUM(amount) s FROM payments GROUP BY order_id) SELECT i.n,p.s FROM i JOIN p ON i.order_id=p.order_id WHERE i.order_id=10',[(2,100)])
check('T10','P03 preserve occurrences','SELECT k FROM a UNION ALL SELECT k FROM b',[(1,),(1,),(2,),(3,),(None,),(1,),(1,),(2,),(4,),(None,)])
check('T11','P03 unique projected keys','SELECT k FROM a UNION SELECT k FROM b',[(1,),(2,),(3,),(4,),(None,)])
check('T12','P03 unique full rows not unique keys','SELECT k,name FROM a UNION SELECT k,name FROM b',[(1,'A'),(2,'B'),(3,'C'),(None,'U'),(2,'Other'),(4,'D')])
check('T13','P04 EXISTS preserves A occurrences','SELECT a.k FROM a WHERE EXISTS (SELECT 1 FROM b WHERE b.k=a.k)',[(1,),(1,),(2,)])
check('T14','P04 IN positive equality selection','SELECT a.k FROM a WHERE a.k IN (SELECT k FROM b)',[(1,),(1,),(2,)])
check('T15','P04 NOT EXISTS ordinary equality','SELECT a.k FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.k=a.k)',[(3,),(None,)])
check('T16','P04 NOT IN null trap','SELECT a.k FROM a WHERE a.k NOT IN (SELECT k FROM b)',[])
check('T17','P04 NOT IN safe nonnull domain','SELECT a.k FROM a WHERE a.k IS NOT NULL AND a.k NOT IN (SELECT k FROM b WHERE k IS NOT NULL)',[(3,)])
check('T18','P04 INTERSECT distinct incl NULL','SELECT k FROM a INTERSECT SELECT k FROM b',[(1,),(2,),(None,)])
check('T19','P04 EXCEPT distinct incl NULL equality','SELECT k FROM a EXCEPT SELECT k FROM b',[(3,)])
check('T20','P04 inner join multiplies occurrences','SELECT a.k FROM a JOIN b ON a.k=b.k',[(1,),(1,),(1,),(1,),(2,)])
check('T21','P04 left anti with reliable marker','SELECT a.k FROM a LEFT JOIN (SELECT k,1 AS matched FROM b) b ON a.k=b.k WHERE b.matched IS NULL',[(3,),(None,)])
check('T22','P04 null-safe matching changes membership','SELECT a.k FROM a WHERE NOT EXISTS (SELECT 1 FROM b WHERE b.k IS a.k)',[(3,)])
check('T23','P05 Cartesian','SELECT p.id,c.code FROM products p CROSS JOIN countries c',[(i,k) for i in (1,2,3) for k in ('IL','DE')])
check('T24','P05 unordered distinct pairs','SELECT p.id,q.id FROM products p JOIN products q ON p.id<q.id',[(1,2),(1,3),(2,3)])
check('T25','P05 equivalent cross and filter','SELECT p.id,q.id FROM products p CROSS JOIN products q WHERE p.id<q.id',[(1,2),(1,3),(2,3)])
check('T26','P06 explicit finite list','WITH domain(d) AS (VALUES (1),(2),(3)) SELECT d FROM domain',[(1,),(2,),(3,)])
check('T27','P06 bounded recursive generation','WITH RECURSIVE d(n) AS (SELECT 1 WHERE 1<=3 UNION ALL SELECT n+1 FROM d WHERE n+1<=3) SELECT n FROM d',[(1,),(2,),(3,)])
check('T28','P06 empty range','WITH RECURSIVE d(n) AS (SELECT 4 WHERE 4<=3 UNION ALL SELECT n+1 FROM d WHERE n+1<=3) SELECT n FROM d',[])
check('T29','P06 + P02 preserve dates','WITH d(n) AS (VALUES(1),(2),(3)) SELECT d.n,s.amount FROM d LEFT JOIN sales s ON d.n=s.d',[(1,10),(2,None),(3,30)])
check('T30','P02 self join different source roles','SELECT e.id,m.id FROM employees e JOIN employees m ON e.manager_id=m.id WHERE e.salary>m.salary',[(2,1)])
check('T31','P02 predicate ON retains all base','SELECT c.id,o.id FROM customers c LEFT JOIN orders o ON c.id=o.customer_id AND o.amount>=150',[(1,11),(2,None),(3,None)])
check('T32','P02 predicate WHERE removes unmatched base','SELECT c.id,o.id FROM customers c LEFT JOIN orders o ON c.id=o.customer_id WHERE o.amount>=150',[(1,11)])
if __name__=='__main__':
    print('SQLite',sqlite3.sqlite_version)
    for t in tests: print(f'{t[0]} {t[2]}: {t[1]} — {t[3]}')
    print(f'{sum(t[2]=="PASS" for t in tests)}/{len(tests)} PASS')
    assert all(t[2]=='PASS' for t in tests)
